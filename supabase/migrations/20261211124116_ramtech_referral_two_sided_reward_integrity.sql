alter table public.loyalty_adjustments drop constraint if exists loyalty_adjustments_source_check;
alter table public.loyalty_adjustments add constraint loyalty_adjustments_source_check
  check (source = any (array['referral'::text,'referral_friend'::text,'admin_bonus'::text,'correction'::text]));
alter table public.loyalty_adjustments drop constraint if exists loyalty_adjustments_reference_id_key;
create unique index if not exists loyalty_adjustments_reference_source_key
  on public.loyalty_adjustments(reference_id,source) where reference_id is not null;