alter table public.product_alert_requests
  add column if not exists notify_via_rubika boolean not null default false;

create table if not exists public.product_alert_notification_events (
  id uuid primary key default gen_random_uuid(),
  alert_request_id uuid not null references public.product_alert_requests(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  event_type text not null check (event_type in ('restock','price_drop')),
  product_name text not null,
  product_price numeric(14,2) not null,
  stock_quantity integer not null,
  status text not null default 'queued' check (status in ('queued','waiting_link','sent','failed')),
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists product_alert_notification_events_pending_idx
  on public.product_alert_notification_events(status,created_at)
  where status in ('queued','waiting_link');

alter table public.product_alert_notification_events enable row level security;
revoke all on public.product_alert_notification_events from anon, authenticated;
grant select,insert,update,delete on public.product_alert_notification_events to service_role;

create or replace function public.enqueue_product_alert_notifications()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.stock_quantity > 0 and old.stock_quantity <= 0 then
    insert into public.product_alert_notification_events
      (alert_request_id,product_id,event_type,product_name,product_price,stock_quantity)
    select r.id,new.id,'restock',new.name,new.price,new.stock_quantity
    from public.product_alert_requests r
    where r.product_id=new.id
      and r.is_active=true
      and r.notify_via_rubika=true
      and r.alert_type='restock';
  end if;

  if new.price < old.price then
    insert into public.product_alert_notification_events
      (alert_request_id,product_id,event_type,product_name,product_price,stock_quantity)
    select r.id,new.id,'price_drop',new.name,new.price,new.stock_quantity
    from public.product_alert_requests r
    where r.product_id=new.id
      and r.is_active=true
      and r.notify_via_rubika=true
      and r.alert_type='price_drop'
      and r.target_price is not null
      and new.price <= r.target_price;
  end if;
  return new;
end;
$$;

drop trigger if exists product_alert_notifications_on_change on public.products;
create trigger product_alert_notifications_on_change
after update of price,stock_quantity on public.products
for each row
when (old.price is distinct from new.price or old.stock_quantity is distinct from new.stock_quantity)
execute function public.enqueue_product_alert_notifications();

create or replace function public.verify_ramtech_product_alert_worker_secret(p_secret text)
returns boolean
language sql
security definer
set search_path = pg_catalog, vault
as $$
  select coalesce(
    p_secret <> '' and p_secret = (
      select decrypted_secret from vault.decrypted_secrets
      where name='ramtech_product_alert_worker_secret'
      limit 1
    ),
    false
  );
$$;
revoke all on function public.verify_ramtech_product_alert_worker_secret(text) from public,anon,authenticated;
grant execute on function public.verify_ramtech_product_alert_worker_secret(text) to service_role;

do $$
begin
  if not exists(select 1 from vault.decrypted_secrets where name='ramtech_product_alert_worker_secret') then
    perform vault.create_secret(encode(gen_random_bytes(32),'hex'),'ramtech_product_alert_worker_secret','RAM TECH product alert worker authentication',null);
  end if;
end $$;

do $$
declare v_job_id bigint;
begin
  select jobid into v_job_id from cron.job where jobname='ramtech-product-alert-dispatch';
  if v_job_id is not null then perform cron.unschedule(v_job_id); end if;
  perform cron.schedule(
    'ramtech-product-alert-dispatch',
    '*/5 * * * *',
    $job$
      select net.http_post(
        url := 'https://fgfeiilkzoajguabzuex.supabase.co/functions/v1/dispatch-product-alerts',
        headers := jsonb_build_object(
          'Content-Type','application/json',
          'x-ramtech-product-alert-secret',
          (select decrypted_secret from vault.decrypted_secrets where name='ramtech_product_alert_worker_secret' limit 1)
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 20000
      );
    $job$
  );
end $$;
