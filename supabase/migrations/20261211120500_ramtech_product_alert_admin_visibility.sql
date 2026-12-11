grant select on public.product_alert_notification_events to authenticated;
drop policy if exists "Manager reads product alert delivery events" on public.product_alert_notification_events;
create policy "Manager reads product alert delivery events"
on public.product_alert_notification_events
for select to authenticated
using (lower(coalesce((select auth.jwt()->>'email'),''))='raminmkaleybar1363@gmail.com');
