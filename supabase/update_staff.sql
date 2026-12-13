-- Call Away Mattress & Furniture: Staff accounts update (add and manage staff logins from the admin).
-- Run this once in the Supabase SQL editor. Safe to run again.

-- =====================================================================
--  STAFF ACCOUNTS: admins add team members, change roles, reset
--  passwords and turn access off, all from Admin > Staff & access.
--  These functions run inside the database with admin checks, so no
--  secret key is ever needed in the browser.
-- =====================================================================

alter table public.profiles add column if not exists active boolean not null default true;
alter table public.profiles add column if not exists phone text;

-- Access checks now also require the account to be active.
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('staff', 'admin') and active);
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and active);
$$;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select case when active then role else 'customer' end from public.profiles where id = auth.uid()), 'anon');
$$;

create or replace function public._require_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only an admin can manage staff accounts.' using errcode = '42501'; end if;
end $$;

-- Team list with last sign-in and status.
create or replace function public.admin_list_users() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public._require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'email', coalesce(p.email, u.email), 'fullName', p.full_name, 'phone', p.phone, 'role', p.role,
      'active', p.active, 'createdAt', p.created_at,
      'lastSignIn', (to_jsonb(u) ->> 'last_sign_in_at'))
      order by case p.role when 'admin' then 0 when 'staff' then 1 else 2 end, p.created_at)
    from public.profiles p join auth.users u on u.id = p.id), '[]'::jsonb);
end $$;

-- Create a login (or give an existing customer account a role).
create or replace function public.admin_create_user(p_email text, p_password text, p_full_name text, p_role text default 'staff', p_phone text default null)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions, auth as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_id uuid;
begin
  perform public._require_admin();
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email address.' using errcode = 'P0001'; end if;
  if coalesce(trim(p_full_name), '') = '' then raise exception 'Enter the person''s name.' using errcode = 'P0001'; end if;
  if p_role not in ('staff', 'admin') then raise exception 'Choose Staff or Admin.' using errcode = 'P0001'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'The password must be at least 8 characters.' using errcode = 'P0001'; end if;

  select id into v_id from auth.users where lower(email) = v_email limit 1;
  if v_id is not null then
    raise exception 'There is already an account for %. Change its role in the list instead.', v_email using errcode = 'P0001';
  end if;

  v_id := gen_random_uuid();
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new,
    email_change_token_current, reauthentication_token
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    crypt(p_password, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('full_name', trim(p_full_name)), now(), now(),
    '', '', '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text,
          jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
          'email', null, now(), now());

  insert into public.profiles (id, email, full_name, role, phone, active)
  values (v_id, v_email, trim(p_full_name), p_role, nullif(trim(coalesce(p_phone, '')), ''), true)
  on conflict (id) do update set email = excluded.email, full_name = excluded.full_name, role = excluded.role,
    phone = excluded.phone, active = true;

  return jsonb_build_object('id', v_id, 'email', v_email);
end $$;

-- Name, phone and role.
create or replace function public.admin_update_user(p_id uuid, p_full_name text, p_role text, p_phone text default null)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  perform public._require_admin();
  if p_role not in ('customer', 'staff', 'admin') then raise exception 'Unknown role.' using errcode = 'P0001'; end if;
  if p_id = auth.uid() and p_role <> 'admin' then raise exception 'You cannot remove your own admin access.' using errcode = 'P0001'; end if;
  update public.profiles set full_name = nullif(trim(coalesce(p_full_name, '')), ''), role = p_role,
    phone = nullif(trim(coalesce(p_phone, '')), '') where id = p_id;
  if not found then raise exception 'Account not found.' using errcode = 'P0001'; end if;
end $$;

-- New password, chosen by the admin.
create or replace function public.admin_set_password(p_id uuid, p_password text)
returns void language plpgsql volatile security definer set search_path = public, extensions, auth as $$
begin
  perform public._require_admin();
  if length(coalesce(p_password, '')) < 8 then raise exception 'The password must be at least 8 characters.' using errcode = 'P0001'; end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now(),
    email_confirmed_at = coalesce(email_confirmed_at, now())
  where id = p_id;
  if not found then raise exception 'Account not found.' using errcode = 'P0001'; end if;
end $$;

-- Turn access off (signs them out and blocks sign-in) or back on.
create or replace function public.admin_set_active(p_id uuid, p_active boolean)
returns void language plpgsql volatile security definer set search_path = public, auth as $$
begin
  perform public._require_admin();
  if p_id = auth.uid() and not p_active then raise exception 'You cannot turn off your own account.' using errcode = 'P0001'; end if;
  update public.profiles set active = p_active where id = p_id;
  if not found then raise exception 'Account not found.' using errcode = 'P0001'; end if;
  update auth.users set banned_until = case when p_active then null else 'infinity'::timestamptz end, updated_at = now() where id = p_id;
  if not p_active then
    if to_regclass('auth.refresh_tokens') is not null then execute 'delete from auth.refresh_tokens where user_id = $1::text' using p_id; end if;
    if to_regclass('auth.sessions') is not null then execute 'delete from auth.sessions where user_id = $1' using p_id; end if;
  end if;
end $$;

-- Admins may not change roles by editing profiles directly any more; use the functions above.
drop policy if exists profiles_admin_update on public.profiles;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('_require_admin', 'admin_list_users', 'admin_create_user',
             'admin_update_user', 'admin_set_password', 'admin_set_active') loop
    execute format('revoke execute on function %s from public, anon', f.sig);
  end loop;
end $$;
revoke execute on function public._require_admin() from authenticated;
grant execute on function public.admin_list_users(), public.admin_create_user(text, text, text, text, text),
  public.admin_update_user(uuid, text, text, text), public.admin_set_password(uuid, text),
  public.admin_set_active(uuid, boolean) to authenticated;
grant execute on function public.is_staff(), public.is_admin(), public.my_role() to anon, authenticated;

notify pgrst, 'reload schema';
