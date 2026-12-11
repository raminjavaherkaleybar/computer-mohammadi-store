-- RAM TECH growth feature completion
-- Additive schema only: preserves orders, manual payment, inventory and existing customer tools.

alter table public.ramtech_referrals
  add column if not exists friend_reward_customer_id uuid references public.customers(id) on delete set null,
  add column if not exists friend_reward_points integer not null default 0,
  add column if not exists friend_rewarded_at timestamptz;

create table if not exists public.product_compatibility (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  device_type text not null default 'phone' check (device_type in ('phone','tablet','laptop','desktop','universal')),
  brand text not null check (char_length(btrim(brand)) between 1 and 80),
  model_name text not null check (char_length(btrim(model_name)) between 1 and 120),
  connection_type text,
  compatibility_note text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists product_compatibility_lookup_idx on public.product_compatibility (is_active, lower(brand), lower(model_name));
create index if not exists product_compatibility_product_idx on public.product_compatibility (product_id);

create table if not exists public.store_reservations (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  customer_name text not null check (char_length(btrim(customer_name)) between 2 and 100),
  phone text not null check (phone ~ '^09[0-9]{9}$'),
  quantity integer not null default 1 check (quantity between 1 and 5),
  note text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','expired','fulfilled','cancelled')),
  pickup_location text not null default 'فروشگاه کامپیوتر محمدی، کلیبر',
  expires_at timestamptz not null default (now() + interval '24 hours'),
  manager_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists store_reservations_admin_idx on public.store_reservations(status, created_at desc);

create table if not exists public.gift_card_requests (
  id uuid primary key default gen_random_uuid(),
  buyer_name text not null check (char_length(btrim(buyer_name)) between 2 and 100),
  buyer_phone text not null check (buyer_phone ~ '^09[0-9]{9}$'),
  recipient_name text not null check (char_length(btrim(recipient_name)) between 2 and 100),
  recipient_phone text not null check (recipient_phone ~ '^09[0-9]{9}$'),
  amount numeric(14,2) not null check (amount between 100000 and 50000000),
  message text,
  status text not null default 'pending' check (status in ('pending','paid','issued','rejected','cancelled')),
  gift_code text unique,
  coupon_id uuid references public.loyalty_coupons(id) on delete set null,
  expires_at timestamptz,
  manager_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists gift_card_requests_admin_idx on public.gift_card_requests(status, created_at desc);

alter table public.product_compatibility enable row level security;
alter table public.store_reservations enable row level security;
alter table public.gift_card_requests enable row level security;

revoke all on public.product_compatibility, public.store_reservations, public.gift_card_requests from anon, authenticated;
grant select on public.product_compatibility to anon, authenticated;
grant select,insert,update,delete on public.product_compatibility to authenticated;
grant select,update on public.store_reservations to authenticated;
grant select,update on public.gift_card_requests to authenticated;

drop policy if exists "Public reads active product compatibility" on public.product_compatibility;
create policy "Public reads active product compatibility" on public.product_compatibility for select to anon using (is_active=true);
drop policy if exists "Manager reads all product compatibility" on public.product_compatibility;
create policy "Manager reads all product compatibility" on public.product_compatibility for select to authenticated using (lower(coalesce((select auth.jwt()->>'email'),''))='raminmkaleybar1363@gmail.com');
drop policy if exists "Manager inserts product compatibility" on public.product_compatibility;
create policy "Manager inserts product compatibility" on public.product_compatibility for insert to authenticated with check (lower(coalesce((select auth.jwt()->>'email'),''))='raminmkaleybar1363@gmail.com');
drop policy if exists "Manager updates product compatibility" on public.product_compatibility;
create policy "Manager updates product compatibility" on public.product_compatibility for update to authenticated using (lower(coalesce((select auth.jwt()->>'email'),''))='raminmkaleybar1363@gmail.com') with check (lower(coalesce((select auth.jwt()->>'email'),''))='raminmkaleybar1363@gmail.com');
drop policy if exists "Manager deletes product compatibility" on public.product_compatibility;
create policy "Manager deletes product compatibility" on public.product_compatibility for delete to authenticated using (lower(coalesce((select auth.jwt()->>'email'),''))='raminmkaleybar1363@gmail.com');

drop policy if exists "Manager reads store reservations" on public.store_reservations;
create policy "Manager reads store reservations" on public.store_reservations for select to authenticated using (lower(coalesce((select auth.jwt()->>'email'),''))='raminmkaleybar1363@gmail.com');
drop policy if exists "Manager updates store reservations" on public.store_reservations;
create policy "Manager updates store reservations" on public.store_reservations for update to authenticated using (lower(coalesce((select auth.jwt()->>'email'),''))='raminmkaleybar1363@gmail.com') with check (lower(coalesce((select auth.jwt()->>'email'),''))='raminmkaleybar1363@gmail.com');

drop policy if exists "Manager reads gift card requests" on public.gift_card_requests;
create policy "Manager reads gift card requests" on public.gift_card_requests for select to authenticated using (lower(coalesce((select auth.jwt()->>'email'),''))='raminmkaleybar1363@gmail.com');
drop policy if exists "Manager updates gift card requests" on public.gift_card_requests;
create policy "Manager updates gift card requests" on public.gift_card_requests for update to authenticated using (lower(coalesce((select auth.jwt()->>'email'),''))='raminmkaleybar1363@gmail.com') with check (lower(coalesce((select auth.jwt()->>'email'),''))='raminmkaleybar1363@gmail.com');

create or replace function public.request_store_reservation(p_product_id uuid,p_customer_name text,p_phone text,p_quantity integer default 1,p_note text default null)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_phone text; v_product public.products%rowtype; v_id uuid;
begin
 v_phone:=regexp_replace(translate(coalesce(p_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),'[^0-9]','','g');
 if p_product_id is null or char_length(trim(coalesce(p_customer_name,''))) not between 2 and 100 or v_phone !~ '^09[0-9]{9}$' or coalesce(p_quantity,0) not between 1 and 5 or char_length(coalesce(p_note,''))>300 then raise exception 'اطلاعات درخواست رزرو معتبر نیست'; end if;
 if (select count(*) from public.store_reservations where phone=v_phone and created_at>now()-interval '24 hours' and status in ('pending','approved'))>=5 then raise exception 'تعداد درخواست رزرو این شماره برای امروز به سقف مجاز رسیده است'; end if;
 select * into v_product from public.products where id=p_product_id and is_active=true;
 if not found or v_product.stock_quantity<p_quantity then raise exception 'موجودی کافی برای درخواست این کالا وجود ندارد'; end if;
 insert into public.store_reservations(product_id,customer_name,phone,quantity,note) values(p_product_id,trim(p_customer_name),v_phone,p_quantity,nullif(trim(coalesce(p_note,'')),'')) returning id into v_id;
 return jsonb_build_object('success',true,'reservation_id',v_id,'expires_at',now()+interval '24 hours','message','درخواست رزرو ثبت شد؛ رزرو پس از تأیید فروشگاه قطعی می‌شود.');
end;
$$;
revoke all on function public.request_store_reservation(uuid,text,text,integer,text) from public;
grant execute on function public.request_store_reservation(uuid,text,text,integer,text) to anon,authenticated;

create or replace function public.request_gift_card(p_buyer_name text,p_buyer_phone text,p_recipient_name text,p_recipient_phone text,p_amount numeric,p_message text default null)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_buyer text; v_recipient text; v_id uuid;
begin
 v_buyer:=regexp_replace(translate(coalesce(p_buyer_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),'[^0-9]','','g');
 v_recipient:=regexp_replace(translate(coalesce(p_recipient_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),'[^0-9]','','g');
 if char_length(trim(coalesce(p_buyer_name,''))) not between 2 and 100 or char_length(trim(coalesce(p_recipient_name,''))) not between 2 and 100 or v_buyer !~ '^09[0-9]{9}$' or v_recipient !~ '^09[0-9]{9}$' or p_amount is null or p_amount<100000 or p_amount>50000000 or mod(p_amount,50000)<>0 or char_length(coalesce(p_message,''))>300 then raise exception 'اطلاعات کارت هدیه معتبر نیست؛ مبلغ باید از ۱۰۰ هزار تا ۵۰ میلیون تومان و مضربی از ۵۰ هزار باشد'; end if;
 if (select count(*) from public.gift_card_requests where buyer_phone=v_buyer and created_at>now()-interval '1 day')>=3 then raise exception 'برای این شماره امروز بیش از حد درخواست کارت هدیه ثبت شده است'; end if;
 insert into public.gift_card_requests(buyer_name,buyer_phone,recipient_name,recipient_phone,amount,message) values(trim(p_buyer_name),v_buyer,trim(p_recipient_name),v_recipient,p_amount,nullif(trim(coalesce(p_message,'')),'')) returning id into v_id;
 return jsonb_build_object('success',true,'request_id',v_id,'message','درخواست کارت هدیه ثبت شد. فروشگاه برای هماهنگی پرداخت و صدور کد با شما تماس می‌گیرد.');
end;
$$;
revoke all on function public.request_gift_card(text,text,text,text,numeric,text) from public;
grant execute on function public.request_gift_card(text,text,text,text,numeric,text) to anon,authenticated;

create or replace function public.admin_issue_gift_card(p_request_id uuid,p_expires_days integer default 180)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_request public.gift_card_requests%rowtype; v_customer_id uuid; v_coupon_id uuid; v_code text; v_expiry timestamptz;
begin
 if auth.uid() is null or lower(coalesce(auth.jwt()->>'email',''))<>'raminmkaleybar1363@gmail.com' then raise exception 'دسترسی مدیر مجاز نیست'; end if;
 if p_request_id is null or coalesce(p_expires_days,0) not between 1 and 730 then raise exception 'درخواست یا مدت اعتبار کارت هدیه معتبر نیست'; end if;
 select * into v_request from public.gift_card_requests where id=p_request_id for update;
 if not found then raise exception 'درخواست کارت هدیه پیدا نشد'; end if;
 if v_request.status<>'paid' then raise exception 'ابتدا دریافت وجه کارت هدیه را در پنل تأیید کنید'; end if;
 if v_request.gift_code is not null then raise exception 'برای این درخواست قبلاً کد صادر شده است'; end if;
 select id into v_customer_id from public.customers where right(regexp_replace(phone,'[^0-9]','','g'),10)=right(v_request.recipient_phone,10) order by created_at desc limit 1;
 if v_customer_id is null then insert into public.customers(full_name,phone) values(v_request.recipient_name,v_request.recipient_phone) returning id into v_customer_id; end if;
 v_code:='GIFT'||upper(substr(encode(extensions.gen_random_bytes(8),'hex'),1,12));
 v_expiry:=now()+make_interval(days=>p_expires_days);
 insert into public.loyalty_coupons(customer_id,code,threshold_points,discount_amount,minimum_order,expires_at) values(v_customer_id,v_code,-floor(extract(epoch from clock_timestamp()))::integer,v_request.amount,v_request.amount,v_expiry) returning id into v_coupon_id;
 update public.gift_card_requests set status='issued',gift_code=v_code,coupon_id=v_coupon_id,expires_at=v_expiry,updated_at=now() where id=p_request_id;
 return jsonb_build_object('success',true,'gift_code',v_code,'recipient_phone',v_request.recipient_phone,'amount',v_request.amount,'expires_at',v_expiry);
end;
$$;
revoke all on function public.admin_issue_gift_card(uuid,integer) from public,anon;
grant execute on function public.admin_issue_gift_card(uuid,integer) to authenticated;

create or replace function public.admin_reward_referral(p_referral_id uuid,p_points integer)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_ref public.ramtech_referrals%rowtype; v_referrer_id uuid; v_friend_id uuid; v_user uuid;
begin
 if auth.uid() is null or lower(coalesce(auth.jwt()->>'email',''))<>'raminmkaleybar1363@gmail.com' then raise exception 'دسترسی مدیر مجاز نیست'; end if;
 if p_referral_id is null or p_points is null or p_points<1 or p_points>10000 then raise exception 'مقدار پاداش معتبر نیست'; end if;
 select * into v_ref from public.ramtech_referrals where id=p_referral_id for update;
 if not found then raise exception 'معرفی موردنظر پیدا نشد'; end if;
 if v_ref.status<>'converted' then raise exception 'ابتدا وضعیت معرفی را به تبدیل‌شده تغییر دهید'; end if;
 if v_ref.rewarded_at is not null or v_ref.friend_rewarded_at is not null then raise exception 'برای این معرفی قبلاً پاداش ثبت شده است'; end if;
 if exists(select 1 from public.ramtech_referrals other where other.id<>v_ref.id and right(other.friend_phone,10)=right(v_ref.friend_phone,10) and other.friend_rewarded_at is not null) then raise exception 'برای این شماره قبلاً پاداش معرفی ثبت شده است'; end if;
 select id into v_referrer_id from public.customers where right(regexp_replace(phone,'[^0-9]','','g'),10)=right(v_ref.referrer_phone,10) order by created_at desc limit 1;
 if v_referrer_id is null then insert into public.customers(full_name,phone) values(v_ref.referrer_name,v_ref.referrer_phone) returning id into v_referrer_id; end if;
 select id into v_friend_id from public.customers where right(regexp_replace(phone,'[^0-9]','','g'),10)=right(v_ref.friend_phone,10) order by created_at desc limit 1;
 if v_friend_id is null then insert into public.customers(full_name,phone) values('دوست معرفی‌شده',v_ref.friend_phone) returning id into v_friend_id; end if;
 v_user:=auth.uid();
 insert into public.loyalty_adjustments(customer_id,points,source,reference_id,reason,created_by)
 values(v_referrer_id,p_points,'referral',v_ref.id,'پاداش معرفی دوست با کد '||v_ref.referral_code,v_user),(v_friend_id,p_points,'referral_friend',v_ref.id,'هدیه خوش‌آمدگویی با معرفی دوست در رام‌تک',v_user);
 insert into public.customer_loyalty(customer_id,points_balance,lifetime_points,updated_at) values(v_referrer_id,p_points,p_points,now()),(v_friend_id,p_points,p_points,now())
 on conflict(customer_id) do update set points_balance=public.customer_loyalty.points_balance+excluded.points_balance,lifetime_points=public.customer_loyalty.lifetime_points+excluded.lifetime_points,updated_at=now();
 update public.ramtech_referrals set reward_points=p_points,rewarded_at=now(),reward_customer_id=v_referrer_id,friend_reward_points=p_points,friend_rewarded_at=now(),friend_reward_customer_id=v_friend_id where id=p_referral_id;
 return jsonb_build_object('success',true,'referrer_points',p_points,'friend_points',p_points);
end;
$$;
revoke all on function public.admin_reward_referral(uuid,integer) from public,anon;
grant execute on function public.admin_reward_referral(uuid,integer) to authenticated;
