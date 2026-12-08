create table if not exists public.store_banners (
 id uuid primary key default gen_random_uuid(),
 title text not null check (char_length(title) between 1 and 120),
 image_url text not null check (image_url ~* '^https?://'),
 link_url text,
 alt_text text not null default '',
 sort_order integer not null default 100,
 starts_at timestamptz,
 ends_at timestamptz,
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint store_banners_valid_window check (starts_at is null or ends_at is null or starts_at < ends_at),
 constraint store_banners_valid_link check (link_url is null or link_url = '' or link_url ~* '^https?://')
);
alter table public.store_banners enable row level security;
revoke all on public.store_banners from anon, authenticated;
grant select on public.store_banners to anon, authenticated;
grant insert, update, delete on public.store_banners to authenticated;
create policy "Public can read currently active store banners" on public.store_banners for select to anon, authenticated using (is_active = true and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
create policy "Store admin can manage banners" on public.store_banners for all to authenticated using (lower(coalesce(auth.jwt() ->> 'email','')) = 'raminmkaleybar1363@gmail.com') with check (lower(coalesce(auth.jwt() ->> 'email','')) = 'raminmkaleybar1363@gmail.com');
create index if not exists store_banners_public_order_idx on public.store_banners (is_active, sort_order, created_at desc);
