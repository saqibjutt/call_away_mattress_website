-- Call Away Mattress: Payments update (test / live mode, checkout methods, provider keys).
-- Run this once in the Supabase SQL editor if you already ran setup.sql before. Safe to run again.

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



-- Website checkout, now with the payment step.

create or replace function public.place_order(payload jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  c jsonb := coalesce(payload -> 'customer', '{}'::jsonb);
  sh jsonb := coalesce(payload -> 'shipping', '{}'::jsonb);
  dl jsonb := coalesce(payload -> 'delivery', '{}'::jsonb);
  pay jsonb := coalesce(payload -> 'payment', '{}'::jsonb);
  v_method text := coalesce(dl ->> 'method', 'standard');
  v_removal boolean := coalesce((dl ->> 'removal')::boolean, false) and coalesce(dl ->> 'method', 'standard') <> 'pickup';
  prov public.provinces; ship jsonb; pc public.promo_codes;
  it jsonb; ln record; t jsonb; v_qty int;
  v_lines jsonb := '[]'::jsonb;
  v_subtotal numeric := 0; v_discount numeric := 0; v_fee numeric := 0; v_taxable numeric;
  v_taxes jsonb := '[]'::jsonb; v_tax numeric := 0; v_amt numeric;
  v_customer uuid; v_order uuid; v_number text; v_token uuid; v_promo text;
begin
  if jsonb_typeof(payload -> 'items') is distinct from 'array' or jsonb_array_length(payload -> 'items') = 0 then
    raise exception 'Your cart is empty.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(payload -> 'items') > 30 then raise exception 'Too many items in one order.' using errcode = 'P0001'; end if;
  if coalesce(c ->> 'email', '') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email address.' using errcode = 'P0001'; end if;
  if coalesce(trim(c ->> 'firstName'), '') = '' or coalesce(trim(c ->> 'lastName'), '') = '' then
    raise exception 'Enter your name.' using errcode = 'P0001';
  end if;
  if v_method not in ('standard', 'white-glove', 'pickup') then raise exception 'Choose a delivery option.' using errcode = 'P0001'; end if;
  select * into prov from public.provinces where code = upper(coalesce(sh ->> 'province', ''));
  if not found then raise exception 'Choose a province.' using errcode = 'P0001'; end if;
  if v_method <> 'pickup' and (coalesce(trim(sh ->> 'address'), '') = '' or coalesce(trim(sh ->> 'city'), '') = '' or coalesce(trim(sh ->> 'postal'), '') = '') then
    raise exception 'Enter a delivery address.' using errcode = 'P0001';
  end if;
  select value into ship from public.site_settings where key = 'shipping';
  ship := coalesce(ship, '{}'::jsonb);

  for it in select value from jsonb_array_elements(payload -> 'items') loop
    v_qty := (it ->> 'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 10 then raise exception 'Quantities must be between 1 and 10.' using errcode = 'P0001'; end if;
    select * into ln from public._price_line(it ->> 'productId', it ->> 'sizeId', coalesce(it -> 'options', '{}'::jsonb));
    v_lines := v_lines || jsonb_build_object('productId', it ->> 'productId', 'sizeId', it ->> 'sizeId', 'options', coalesce(it -> 'options', '{}'::jsonb),
      'variantId', ln.variant_id, 'unit', ln.unit_price, 'qty', v_qty, 'name', ln.product_name, 'sizeLabel', ln.size_label,
      'sku', ln.sku, 'optionsText', to_jsonb(ln.options_text));
    v_subtotal := v_subtotal + ln.unit_price * v_qty;
  end loop;

  if nullif(trim(payload ->> 'promoCode'), '') is not null then
    select * into pc from public.promo_codes
    where code = upper(trim(payload ->> 'promoCode')) and active
      and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
      and (max_uses is null or used_count < max_uses)
    for update;
    if found and (pc.min_subtotal is null or v_subtotal >= pc.min_subtotal) then
      v_discount := case when pc.type = 'percent' then round(v_subtotal * pc.value / 100, 2) else least(pc.value, v_subtotal) end;
      v_promo := pc.code;
      update public.promo_codes set used_count = used_count + 1 where code = pc.code;
    end if;
  end if;

  if v_method <> 'pickup' then
    v_fee := case when v_method = 'white-glove' then coalesce((ship ->> 'whiteGlove')::numeric, 0)
                  else coalesce((ship ->> 'standardFee')::numeric, 0) end
             + prov.remote_surcharge
             + case when v_removal then coalesce((ship ->> 'removal')::numeric, 0) else 0 end;
  end if;

  v_taxable := greatest(0, v_subtotal - v_discount + v_fee);
  for t in select value from jsonb_array_elements(prov.taxes) loop
    v_amt := round(v_taxable * (t ->> 'rate')::numeric, 2);
    v_taxes := v_taxes || jsonb_build_object('label', t ->> 'label', 'amount', v_amt);
    v_tax := v_tax + v_amt;
  end loop;

  v_customer := public._upsert_customer(c, sh, 'web');
  v_number := 'CAM-' || nextval('public.order_number_seq');

  insert into public.orders (number, channel, status, payment_status, payment_method, payment_ref, customer_id, customer, shipping,
    delivery_method, delivery_window, removal, tax_province, subtotal, discount, delivery_fee, taxes, tax, total, promo_code, notes, history)
  values (v_number, 'web', 'pending', 'unpaid',
    left(coalesce(pay ->> 'method', 'card'), 30),
    nullif(right(regexp_replace(coalesce(pay ->> 'last4', ''), '\D', '', 'g'), 4), ''),
    v_customer,
    jsonb_build_object('email', lower(trim(c ->> 'email')), 'phone', left(c ->> 'phone', 30), 'firstName', left(trim(c ->> 'firstName'), 80), 'lastName', left(trim(c ->> 'lastName'), 80)),
    jsonb_build_object('address', left(sh ->> 'address', 200), 'apt', left(sh ->> 'apt', 60), 'city', left(sh ->> 'city', 80), 'province', prov.code,
                       'postal', upper(left(sh ->> 'postal', 7)), 'notes', left(sh ->> 'notes', 500), 'country', 'CA'),
    v_method, left(dl ->> 'window', 40), v_removal, prov.code,
    v_subtotal, v_discount, v_fee, v_taxes, v_tax, round(v_taxable + v_tax, 2), v_promo, left(sh ->> 'notes', 500),
    jsonb_build_array(jsonb_build_object('at', now(), 'status', 'pending', 'note', 'Order placed on the website')))
  returning id, lookup_token into v_order, v_token;

  perform public._set_stock_context('sale', v_order, v_number);
  for it in select value from jsonb_array_elements(v_lines) loop
    insert into public.order_items (order_id, product_id, variant_id, size_id, product_name, size_label, sku, options, options_text, unit_price, qty, line_total)
    values (v_order, it ->> 'productId', (it ->> 'variantId')::uuid, it ->> 'sizeId', it ->> 'name', it ->> 'sizeLabel', it ->> 'sku', it -> 'options',
            array(select jsonb_array_elements_text(it -> 'optionsText')), (it ->> 'unit')::numeric, (it ->> 'qty')::int,
            (it ->> 'unit')::numeric * (it ->> 'qty')::int);
    update public.product_variants pv set stock_qty = pv.stock_qty - (it ->> 'qty')::int
    where pv.id = (it ->> 'variantId')::uuid
      and (pv.stock_qty >= (it ->> 'qty')::int or exists (select 1 from public.products p where p.id = pv.product_id and p.allow_backorder));
    if not found then
      raise exception 'Sorry, % (%) just sold out. Please choose another size or product.', it ->> 'name', it ->> 'sizeLabel' using errcode = 'P0001';
    end if;
  end loop;
  perform public._set_stock_context(null);

  -- Payment step (test mode simulates approvals and declines; see payments section).
  perform public._web_payment(v_order, pay);

  return jsonb_build_object('number', v_number, 'token', v_token, 'order', public._order_json(v_order));
end $$;

grant execute on function public.place_order(jsonb) to anon, authenticated;
notify pgrst, 'reload schema';
