create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.ramtech_order_ip_attempts (
  ip_hash text not null,
  attempted_at timestamptz not null default clock_timestamp()
);
create index if not exists ramtech_order_ip_attempts_ip_time_idx
  on private.ramtech_order_ip_attempts (ip_hash, attempted_at desc);
create index if not exists ramtech_order_ip_attempts_time_idx
  on private.ramtech_order_ip_attempts (attempted_at);

alter table private.ramtech_order_ip_attempts enable row level security;
revoke all on private.ramtech_order_ip_attempts from public, anon, authenticated, service_role;

create or replace function public.consume_ramtech_order_ip_attempt(p_ip_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := clock_timestamp();
  v_count integer;
  v_first_attempt timestamptz;
  v_retry_after integer := 0;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise insufficient_privilege using message = 'service role required';
  end if;

  if p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise invalid_parameter_value using message = 'invalid IP fingerprint';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('ramtech-order-ip:' || p_ip_hash, 0));

  delete from private.ramtech_order_ip_attempts
  where attempted_at < v_now - interval '24 hours';

  insert into private.ramtech_order_ip_attempts(ip_hash, attempted_at)
  values (p_ip_hash, v_now);

  select count(*), min(attempted_at)
    into v_count, v_first_attempt
  from private.ramtech_order_ip_attempts
  where ip_hash = p_ip_hash
    and attempted_at > v_now - interval '10 minutes';

  if v_count > 12 then
    v_retry_after := greatest(1, ceil(extract(epoch from (v_first_attempt + interval '10 minutes' - v_now)))::integer);
    return jsonb_build_object('allowed', false, 'attempts', v_count, 'retry_after_seconds', v_retry_after);
  end if;

  return jsonb_build_object('allowed', true, 'attempts', v_count, 'retry_after_seconds', 0);
end;
$function$;

revoke all on function public.consume_ramtech_order_ip_attempt(text) from public, anon, authenticated;
grant execute on function public.consume_ramtech_order_ip_attempt(text) to service_role;
