-- Harden gift-card redemption and referral reward idempotency.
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
 insert into public.loyalty_coupons(customer_id,code,threshold_points,discount_amount,minimum_order,expires_at)
 values(v_customer_id,v_code,-floor(extract(epoch from clock_timestamp()))::integer,v_request.amount,v_request.amount,v_expiry)
 returning id into v_coupon_id;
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