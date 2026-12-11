begin;

-- This function is invoked only by the products table trigger. It is not a public RPC.
revoke all privileges on function public.enqueue_product_alert_notifications()
  from public, anon, authenticated, service_role;

comment on function public.enqueue_product_alert_notifications()
  is 'Internal trigger-only function. EXECUTE is restricted to owner; do not expose via PostgREST RPC.';

do $$
begin
  if has_function_privilege('anon', 'public.enqueue_product_alert_notifications()', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.enqueue_product_alert_notifications()', 'EXECUTE')
     or has_function_privilege('service_role', 'public.enqueue_product_alert_notifications()', 'EXECUTE') then
    raise exception 'Product alert trigger function is still directly executable by an API role';
  end if;

  if not exists (
    select 1
    from pg_trigger
    where tgfoid = 'public.enqueue_product_alert_notifications()'::regprocedure
      and not tgisinternal
      and tgenabled <> 'D'
  ) then
    raise exception 'Expected enabled product alert trigger is missing';
  end if;
end
$$;

commit;
