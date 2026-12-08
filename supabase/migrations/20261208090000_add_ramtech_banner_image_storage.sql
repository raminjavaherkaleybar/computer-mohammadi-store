-- Public delivery for campaign banner images; upload and management restricted to the store admin.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ramtech-promo-banners', 'ramtech-promo-banners', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif','image/avif'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view RAMTECH promo banner images" on storage.objects;
create policy "Public can view RAMTECH promo banner images"
on storage.objects for select to public
using (bucket_id = 'ramtech-promo-banners');

drop policy if exists "RAMTECH admin can upload promo banner images" on storage.objects;
create policy "RAMTECH admin can upload promo banner images"
on storage.objects for insert to authenticated
with check (bucket_id = 'ramtech-promo-banners' and (auth.jwt() ->> 'email') = 'raminmkaleybar1363@gmail.com');

drop policy if exists "RAMTECH admin can update promo banner images" on storage.objects;
create policy "RAMTECH admin can update promo banner images"
on storage.objects for update to authenticated
using (bucket_id = 'ramtech-promo-banners' and (auth.jwt() ->> 'email') = 'raminmkaleybar1363@gmail.com')
with check (bucket_id = 'ramtech-promo-banners' and (auth.jwt() ->> 'email') = 'raminmkaleybar1363@gmail.com');

drop policy if exists "RAMTECH admin can delete promo banner images" on storage.objects;
create policy "RAMTECH admin can delete promo banner images"
on storage.objects for delete to authenticated
using (bucket_id = 'ramtech-promo-banners' and (auth.jwt() ->> 'email') = 'raminmkaleybar1363@gmail.com');
