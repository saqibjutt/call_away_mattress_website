-- =====================================================================
--  PAYMENTS SETUP: test / live mode, checkout methods, provider keys
--  No real payment provider is connected yet. In TEST mode the website
--  simulates card and PayPal payments so the whole flow can be tried.
-- =====================================================================

alter table public.orders add column if not exists is_test boolean not null default false;

-- Public part: what the checkout shows. Secret keys are NOT stored here.
insert into public.site_settings (key, value, is_public, description) values
  ('payments', '{
     "mode": "test",
     "provider": "none",
     "connected": false,
     "publishableKeyTest": "",
     "publishableKeyLive": "",
     "methods": {
       "card":      {"enabled": true,  "label": "Credit or debit card", "note": "Visa, Mastercard, American Express."},
       "paypal":    {"enabled": true,  "label": "PayPal", "note": "Pay with your PayPal account."},
       "interac":   {"enabled": true,  "label": "Interac e-Transfer", "note": "We email you payment instructions after you order.", "email": "", "instructions": ""},
       "financing": {"enabled": true,  "label": "Monthly financing", "note": "0% for 12 months on approved credit. We contact you to apply."},
       "pay_later": {"enabled": false, "label": "Pay in store or on delivery", "note": "Pay by debit, credit or cash when you pick up or when we deliver."}
     }
   }'::jsonb, true, 'Checkout payment methods and test/live mode')
on conflict (key) do nothing;

-- Secret keys (Stripe secret key, webhook secret, Moneris API token, ...). Admins only.
create table if not exists public.payment_secrets (
  name        text primary key check (name ~ '^[a-z0-9_]{2,60}$'),
  value       text not null,
  updated_at  timestamptz not null default now()
);
alter table public.payment_secrets enable row level security;
drop policy if exists payment_secrets_admin on public.payment_secrets;
create policy payment_secrets_admin on public.payment_secrets for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.payment_secrets from anon;
grant select, insert, update, delete on public.payment_secrets to authenticated;

-- Called by place_order after the order is saved. Raising here cancels the whole order (stock included).
create or replace function public._web_payment(p_order uuid, pay jsonb) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  cfg jsonb := coalesce((select value from public.site_settings where key = 'payments'), '{"mode":"test"}'::jsonb);
  v_mode text := coalesce(cfg ->> 'mode', 'test');
  v_method text := coalesce(pay ->> 'method', 'card');
  v_last4 text := right(regexp_replace(coalesce(pay ->> 'last4', ''), '\D', '', 'g'), 4);
  v_total numeric;
begin
  if cfg ? 'methods' and coalesce((cfg -> 'methods' -> v_method ->> 'enabled')::boolean, false) = false then
    raise exception 'That payment method is not available. Please choose another.' using errcode = 'P0001';
  end if;
  if v_mode = 'live' and v_method in ('card', 'paypal') and not coalesce((cfg ->> 'connected')::boolean, false) then
    raise exception 'Online payment is not available right now. Please choose another payment method.' using errcode = 'P0001';
  end if;

  select total into v_total from public.orders where id = p_order;

  if v_mode = 'test' then
    update public.orders set is_test = true where id = p_order;
    if v_method = 'card' then
      if v_last4 = '0002' then
        raise exception 'Your card was declined. (Test mode: use 4242 4242 4242 4242 for an approved payment.)' using errcode = 'P0001';
      elsif v_last4 = '9995' then
        raise exception 'Your card has insufficient funds. (Test mode)' using errcode = 'P0001';
      end if;
      insert into public.payments (order_id, method, amount, reference) values (p_order, 'card', v_total, 'TEST card ending ' || coalesce(nullif(v_last4, ''), '????'));
    elsif v_method = 'paypal' then
      insert into public.payments (order_id, method, amount, reference) values (p_order, 'paypal', v_total, 'TEST PayPal');
    end if;
    if v_method in ('card', 'paypal') then
      update public.orders set status = 'confirmed',
        history = history || jsonb_build_array(jsonb_build_object('at', now(), 'status', 'confirmed', 'note', 'Test payment approved (no real money)'))
      where id = p_order;
    end if;
  end if;
end $$;

-- Remove every test order before going live. Stock taken by test orders is put back.
create or replace function public.delete_test_orders() returns int
language plpgsql volatile security definer set search_path = public as $$
declare o record; it record; n int := 0;
begin
  if not public.is_admin() then raise exception 'Admin access required.' using errcode = '42501'; end if;
  for o in select * from public.orders where is_test loop
    if not o.stock_restored then
      perform public._set_stock_context('cancel', null, 'Test order ' || o.number || ' deleted');
      for it in select * from public.order_items where order_id = o.id and variant_id is not null loop
        update public.product_variants set stock_qty = stock_qty + it.qty where id = it.variant_id;
      end loop;
      perform public._set_stock_context(null);
    end if;
    delete from public.orders where id = o.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Order JSON with the test flag and payment instructions.
create or replace function public._order_json(p_order uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', o.id, 'number', o.number, 'createdAt', o.created_at, 'status', o.status, 'channel', o.channel,
    'paymentStatus', o.payment_status, 'amountPaid', o.amount_paid, 'isTest', o.is_test,
    'customer', o.customer, 'shipping', o.shipping,
    'delivery', jsonb_build_object('method', o.delivery_method, 'removal', o.removal, 'window', o.delivery_window,
                                   'date', o.delivery_date, 'slot', o.delivery_slot, 'driver', o.driver),
    'payment', jsonb_build_object('method', o.payment_method, 'last4', o.payment_ref),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'productId', i.product_id, 'variantId', i.variant_id, 'name', i.product_name, 'sizeId', i.size_id,
        'sizeLabel', i.size_label, 'sku', i.sku, 'options', i.options, 'optionsText', to_jsonb(i.options_text),
        'qty', i.qty, 'unit', i.unit_price, 'discount', i.discount, 'total', i.line_total) order by i.product_name)
      from public.order_items i where i.order_id = o.id), '[]'::jsonb),
    'totals', jsonb_build_object('subtotal', o.subtotal, 'discount', o.discount, 'delivery', o.delivery_fee,
      'taxes', o.taxes, 'tax', o.tax, 'total', o.total, 'paid', o.amount_paid, 'balance', o.total - o.amount_paid),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('method', p.method, 'amount', p.amount, 'reference', p.reference, 'at', p.created_at) order by p.created_at)
      from public.payments p where p.order_id = o.id), '[]'::jsonb),
    'promoCode', o.promo_code, 'notes', o.notes)
  from public.orders o where o.id = p_order;
$$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('_web_payment', 'delete_test_orders', '_order_json', 'place_order') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
grant execute on function public.place_order(jsonb) to anon, authenticated;
grant execute on function public.delete_test_orders() to authenticated;

notify pgrst, 'reload schema';
