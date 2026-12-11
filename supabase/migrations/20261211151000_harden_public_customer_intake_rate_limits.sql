-- Add atomic HMAC throttles to public customer intake RPCs.
-- Reuses private.consume_ramtech_public_rpc_attempt from the prior migration.

create or replace function public.request_gift_card(
  p_buyer_name text,
  p_buyer_phone text,
  p_recipient_name text,
  p_recipient_phone text,
  p_amount numeric,
  p_message text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_buyer text;
  v_recipient text;
  v_id uuid;
  v_headers jsonb;
  v_ip text;
begin
  v_buyer := regexp_replace(translate(coalesce(p_buyer_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),'[^0-9]','','g');
  v_recipient := regexp_replace(translate(coalesce(p_recipient_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),'[^0-9]','','g');

  if char_length(trim(coalesce(p_buyer_name,''))) not between 2 and 100
     or char_length(trim(coalesce(p_recipient_name,''))) not between 2 and 100
     or v_buyer !~ '^09[0-9]{9}$' or v_recipient !~ '^09[0-9]{9}$'
     or p_amount is null or p_amount < 100000 or p_amount > 50000000
     or mod(p_amount,50000) <> 0 or char_length(coalesce(p_message,'')) > 300 then
    raise exception 'اطلاعات کارت هدیه معتبر نیست؛ مبلغ باید از ۱۰۰ هزار تا ۵۰ میلیون تومان و مضربی از ۵۰ هزار باشد';
  end if;

  begin
    v_headers:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb,'{}'::jsonb);
  exception when others then v_headers:='{}'::jsonb; end;
  v_ip:=coalesce(nullif(v_headers->>'cf-connecting-ip',''),nullif(v_headers->>'x-real-ip',''),
    nullif(split_part(coalesce(v_headers->>'x-forwarded-for',''),',',1),''));
  if v_ip is null then raise exception 'اطلاعات شبکه برای بررسی امنیتی در دسترس نیست'; end if;
  if not private.consume_ramtech_public_rpc_attempt('gift_card_request_ip',v_ip,10,86400)
     or not private.consume_ramtech_public_rpc_attempt('gift_card_request_phone',v_buyer,3,86400) then
    raise exception 'تعداد درخواست‌های کارت هدیه بیش از حد مجاز است؛ فردا دوباره تلاش کنید';
  end if;

  if (select count(*) from public.gift_card_requests where buyer_phone=v_buyer and created_at>now()-interval '1 day')>=3 then
    raise exception 'برای این شماره امروز بیش از حد درخواست کارت هدیه ثبت شده است';
  end if;

  insert into public.gift_card_requests(buyer_name,buyer_phone,recipient_name,recipient_phone,amount,message)
  values(trim(p_buyer_name),v_buyer,trim(p_recipient_name),v_recipient,p_amount,nullif(trim(coalesce(p_message,'')),''))
  returning id into v_id;

  return jsonb_build_object(
    'success',true,'request_id',v_id,
    'message','درخواست کارت هدیه ثبت شد. فروشگاه برای هماهنگی پرداخت و صدور کد با شما تماس می‌گیرد.'
  );
end;
$function$;

create or replace function public.request_store_reservation(
  p_product_id uuid,
  p_customer_name text,
  p_phone text,
  p_quantity integer default 1,
  p_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_phone text;
  v_product public.products%rowtype;
  v_id uuid;
  v_headers jsonb;
  v_ip text;
begin
  v_phone:=regexp_replace(translate(coalesce(p_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),'[^0-9]','','g');
  if p_product_id is null
     or char_length(trim(coalesce(p_customer_name,''))) not between 2 and 100
     or v_phone !~ '^09[0-9]{9}$'
     or coalesce(p_quantity,0) not between 1 and 5
     or char_length(coalesce(p_note,''))>300 then
    raise exception 'اطلاعات درخواست رزرو معتبر نیست';
  end if;

  begin
    v_headers:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb,'{}'::jsonb);
  exception when others then v_headers:='{}'::jsonb; end;
  v_ip:=coalesce(nullif(v_headers->>'cf-connecting-ip',''),nullif(v_headers->>'x-real-ip',''),
    nullif(split_part(coalesce(v_headers->>'x-forwarded-for',''),',',1),''));
  if v_ip is null then raise exception 'اطلاعات شبکه برای بررسی امنیتی در دسترس نیست'; end if;
  if not private.consume_ramtech_public_rpc_attempt('store_reservation_ip',v_ip,15,86400)
     or not private.consume_ramtech_public_rpc_attempt('store_reservation_phone',v_phone,5,86400) then
    raise exception 'تعداد درخواست‌های رزرو امروز به سقف مجاز رسیده است';
  end if;

  if (select count(*) from public.store_reservations
      where phone=v_phone and created_at>now()-interval '24 hours'
        and status in ('pending','approved'))>=5 then
    raise exception 'تعداد درخواست رزرو این شماره برای امروز به سقف مجاز رسیده است';
  end if;

  select * into v_product from public.products where id=p_product_id and is_active=true;
  if not found or v_product.stock_quantity<p_quantity then
    raise exception 'موجودی کافی برای درخواست این کالا وجود ندارد';
  end if;

  insert into public.store_reservations(product_id,customer_name,phone,quantity,note)
  values(p_product_id,trim(p_customer_name),v_phone,p_quantity,nullif(trim(coalesce(p_note,'')),''))
  returning id into v_id;

  return jsonb_build_object(
    'success',true,'reservation_id',v_id,'expires_at',now()+interval '24 hours',
    'message','درخواست رزرو ثبت شد؛ رزرو پس از تأیید فروشگاه قطعی می‌شود.'
  );
end;
$function$;

create or replace function public.save_cart_reminder_optin(
  p_visitor_id uuid,
  p_customer_name text,
  p_phone text,
  p_cart_snapshot jsonb,
  p_consent boolean
) returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_phone text;
  v_existing_id uuid;
  v_headers jsonb;
  v_ip text;
begin
  v_phone:=regexp_replace(translate(coalesce(p_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),'[^0-9]','','g');
  if p_consent is distinct from true or p_visitor_id is null
     or v_phone !~ '^09[0-9]{9}$'
     or char_length(coalesce(p_customer_name,'')) not between 2 and 100 then
    return false;
  end if;
  if jsonb_typeof(p_cart_snapshot) is distinct from 'array' then
    return false;
  end if;
  if jsonb_array_length(p_cart_snapshot)>30
     or octet_length(p_cart_snapshot::text)>12000 then
    return false;
  end if;

  begin
    v_headers:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb,'{}'::jsonb);
  exception when others then v_headers:='{}'::jsonb; end;
  v_ip:=coalesce(nullif(v_headers->>'cf-connecting-ip',''),nullif(v_headers->>'x-real-ip',''),
    nullif(split_part(coalesce(v_headers->>'x-forwarded-for',''),',',1),''));
  if v_ip is null then return false; end if;
  if not private.consume_ramtech_public_rpc_attempt('cart_reminder_optin_ip',v_ip,10,86400)
     or not private.consume_ramtech_public_rpc_attempt('cart_reminder_optin_phone',v_phone,3,86400) then
    return false;
  end if;

  select id into v_existing_id
  from public.cart_reminder_optins
  where visitor_id=p_visitor_id and status='pending'
  limit 1;

  if v_existing_id is null and (
    select count(*) from public.cart_reminder_optins
    where phone=v_phone and created_at>now()-interval '1 day'
  )>=3 then
    return false;
  end if;

  insert into public.cart_reminder_optins(visitor_id,customer_name,phone,consent,cart_snapshot,status)
  values(p_visitor_id,left(trim(p_customer_name),100),v_phone,true,p_cart_snapshot,'pending')
  on conflict (visitor_id) where status='pending'
  do update set customer_name=excluded.customer_name,phone=excluded.phone,
    cart_snapshot=excluded.cart_snapshot,consent=true;
  return true;
end;
$function$;
