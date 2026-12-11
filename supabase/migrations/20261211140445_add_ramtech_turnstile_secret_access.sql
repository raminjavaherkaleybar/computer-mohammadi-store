create or replace function public.get_ramtech_turnstile_secret()
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, auth, vault, pg_temp
as $$
declare
  v_role text := coalesce(auth.jwt()->>'role', '');
  v_secret text;
begin
  if v_role <> 'service_role' then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select decrypted_secret
    into v_secret
    from vault.decrypted_secrets
   where name = 'ramtech_turnstile_secret'
   limit 1;

  if v_secret is null or length(v_secret) < 20 then
    raise exception 'turnstile secret is not configured' using errcode = '55000';
  end if;

  return v_secret;
end;
$$;

revoke all on function public.get_ramtech_turnstile_secret() from public, anon, authenticated;
grant execute on function public.get_ramtech_turnstile_secret() to service_role;
comment on function public.get_ramtech_turnstile_secret()
  is 'Internal RAM TECH checkout verification secret accessor; service_role only.';
