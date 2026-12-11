-- Harden guest-facing customer RPCs with atomic, keyed rate limits.
-- Raw IPs and phone numbers are never persisted; only scoped HMAC fingerprints are stored.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.ramtech_public_rpc_attempts (
  scope text not null,
  fingerprint text not null,
  attempted_at timestamptz not null default clock_timestamp()
);
create index if not exists ramtech_public_rpc_attempts_scope_fingerprint_time_idx
  on private.ramtech_public_rpc_attempts (scope, fingerprint, attempted_at desc);
create index if not exists ramtech_public_rpc_attempts_time_idx
  on private.ramtech_public_rpc_attempts (attempted_at);
alter table private.ramtech_public_rpc_attempts enable row level security;
revoke all on private.ramtech_public_rpc_attempts from public, anon, authenticated, service_role;

create or replace function private.consume_ramtech_public_rpc_attempt(
  p_scope text,
  p_identifier text,
  p_limit integer,
  p_window_seconds integer
) returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_secret text;
  v_fingerprint text;
  v_now timestamptz := clock_timestamp();
  v_count integer;
begin
  if p_scope is null or p_scope !~ '^[a-z0-9_]{2,48}$'
     or p_identifier is null or length(p_identifier) < 3 or length(p_identifier) > 256
     or p_limit < 1 or p_limit > 200
     or p_window_seconds < 10 or p_window_seconds > 86400 then
    return false;
  end if;

  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'ramtech_turnstile_secret'
  limit 1;

  if v_secret is null or length(v_secret) < 16 then
    raise exception 'RAM TECH rate-limit key is unavailable';
  end if;

  v_fingerprint := encode(
    extensions.hmac(p_scope || ':' || p_identifier, v_secret, 'sha256'),
    'hex'
  );

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('ramtech-public-rpc:' || p_scope || ':' || v_fingerprint, 0)
  );

  delete from private.ramtech_public_rpc_attempts
  where attempted_at < v_now - interval '24 hours';

  insert into private.ramtech_public_rpc_attempts(scope, fingerprint, attempted_at)
  values (p_scope, v_fingerprint, v_now);

  select count(*) into v_count
  from private.ramtech_public_rpc_attempts
  where scope = p_scope
    and fingerprint = v_fingerprint
    and attempted_at > v_now - make_interval(secs => p_window_seconds);

  return v_count <= p_limit;
end;
$function$;

revoke all on function private.consume_ramtech_public_rpc_attempt(text,text,integer,integer)
  from public, anon, authenticated, service_role;

-- Customer order lookup: fail closed if trusted proxy IP metadata is absent.
create or replace function public.track_store_order(p_order_number bigint, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order jsonb;
  v_phone text;
  v_headers jsonb;
  v_ip text;
begin
  v_phone := regexp_replace(
    translate(coalesce(p_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),
    '[^0-9]', '', 'g'
  );
  if p_order_number is null or p_order_number < 1
     or length(v_phone) < 10 or length(v_phone) > 15 then
    return null;
  end if;

  begin
    v_headers := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  exception when others then
    v_headers := '{}'::jsonb;
  end;
  v_ip := coalesce(
    nullif(v_headers->>'cf-connecting-ip',''),
    nullif(v_headers->>'x-real-ip',''),
    nullif(split_part(coalesce(v_headers->>'x-forwarded-for',''), ',', 1), '')
  );
  if v_ip is null then return null; end if;
  if not private.consume_ramtech_public_rpc_attempt('order_track', v_ip, 20, 900) then
    return null;
  end if;

  select jsonb_build_object(
    'order_number', o.order_number,
    'created_at', o.created_at,
    'status', o.status,
    'payment_status', o.payment_status,
    'subtotal', o.subtotal,
    'shipping_fee', o.shipping_fee,
    'discount', o.discount,
    'total', o.total,
    'shipping_method', o.shipping_method,
    'shipping_tracking_code', o.shipping_tracking_code,
    'shipped_at', o.shipped_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'product_name', oi.product_name,
        'quantity', oi.quantity,
        'unit_price', oi.unit_price,
        'line_total', oi.line_total
      ) order by oi.id)
      from public.order_items oi where oi.order_id = o.id
    ), '[]'::jsonb)
  )
  into v_order
  from public.orders o
  where o.order_number = p_order_number
    and regexp_replace(
      translate(coalesce(o.customer_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),
      '[^0-9]', '', 'g'
    ) = v_phone
  limit 1;
  return v_order;
end;
$function$;

create or replace function public.get_customer_loyalty(p_order_number bigint, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.orders%rowtype;
  v_points integer := 0;
  v_lifetime integer := 0;
  v_phone text;
  v_headers jsonb;
  v_ip text;
begin
  v_phone := regexp_replace(
    translate(coalesce(p_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),
    '[^0-9]','','g'
  );
  if p_order_number is null or p_order_number < 1
     or length(v_phone) < 10 or length(v_phone) > 15 then
    return null;
  end if;

  begin
    v_headers := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  exception when others then
    v_headers := '{}'::jsonb;
  end;
  v_ip := coalesce(
    nullif(v_headers->>'cf-connecting-ip',''),
    nullif(v_headers->>'x-real-ip',''),
    nullif(split_part(coalesce(v_headers->>'x-forwarded-for',''), ',', 1), '')
  );
  if v_ip is null then return null; end if;
  if not private.consume_ramtech_public_rpc_attempt('loyalty_read', v_ip, 20, 900) then
    return null;
  end if;

  select * into v_order
  from public.orders
  where order_number = p_order_number
    and right(regexp_replace(customer_phone,'[^0-9]','','g'),10) = right(v_phone,10)
  limit 1;
  if not found then return null; end if;

  select points_balance,lifetime_points into v_points,v_lifetime
  from public.customer_loyalty where customer_id = v_order.customer_id;

  return jsonb_build_object(
    'points',coalesce(v_points,0),
    'lifetime_points',coalesce(v_lifetime,0),
    'tier',case when coalesce(v_lifetime,0)>=1500 then 'طلایی'
                when coalesce(v_lifetime,0)>=500 then 'نقره‌ای'
                else 'عضو رام‌تک' end,
    'coupons',coalesce((
      select jsonb_agg(jsonb_build_object(
        'code',code,'discount_amount',discount_amount,
        'minimum_order',minimum_order,'expires_at',expires_at
      ) order by created_at desc)
      from public.loyalty_coupons
      where customer_id = v_order.customer_id
        and redeemed_order_id is null and expires_at > now()
    ),'[]'::jsonb)
  );
end;
$function$;

create or replace function public.track_support_ticket(p_ticket_number bigint, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_phone text;
  v_headers jsonb;
  v_ip text;
  v_ticket jsonb;
begin
  v_phone := regexp_replace(
    translate(coalesce(p_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),
    '[^0-9]','','g'
  );
  if p_ticket_number is null or p_ticket_number < 1
     or length(v_phone) < 10 or length(v_phone) > 15 then return null; end if;
  begin
    v_headers := coalesce(nullif(current_setting('request.headers',true),'')::jsonb,'{}'::jsonb);
  exception when others then v_headers := '{}'::jsonb; end;
  v_ip := coalesce(nullif(v_headers->>'cf-connecting-ip',''),nullif(v_headers->>'x-real-ip',''),
    nullif(split_part(coalesce(v_headers->>'x-forwarded-for',''),',',1),''));
  if v_ip is null then return null; end if;
  if not private.consume_ramtech_public_rpc_attempt('support_ticket_read',v_ip,20,900) then return null; end if;

  select jsonb_build_object(
    'ticket_number',ticket_number,'status',status,'subject',subject,
    'customer_reply',customer_reply,'created_at',created_at,
    'updated_at',updated_at,'responded_at',responded_at
  ) into v_ticket
  from public.support_tickets
  where ticket_number=p_ticket_number
    and regexp_replace(translate(coalesce(customer_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),'[^0-9]','','g')=v_phone
  limit 1;
  return v_ticket;
end;
$function$;

create or replace function public.get_support_chat_messages(p_ticket_number bigint, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_phone text;
  v_ticket uuid;
  v_rows jsonb;
  v_initial jsonb;
  v_headers jsonb;
  v_ip text;
begin
  v_phone:=regexp_replace(translate(coalesce(p_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),'[^0-9]','','g');
  if p_ticket_number is null or p_ticket_number<1 or length(v_phone)<10 or length(v_phone)>15 then return '[]'::jsonb; end if;
  begin
    v_headers:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb,'{}'::jsonb);
  exception when others then v_headers:='{}'::jsonb; end;
  v_ip:=coalesce(nullif(v_headers->>'cf-connecting-ip',''),nullif(v_headers->>'x-real-ip',''),
    nullif(split_part(coalesce(v_headers->>'x-forwarded-for',''),',',1),''));
  if v_ip is null then return '[]'::jsonb; end if;
  if not private.consume_ramtech_public_rpc_attempt('support_chat_read',v_ip,30,900) then return '[]'::jsonb; end if;

  select id,jsonb_build_object('sender','customer','message',message,'created_at',created_at)
  into v_ticket,v_initial
  from public.support_tickets
  where ticket_number=p_ticket_number
    and right(regexp_replace(customer_phone,'[^0-9]','','g'),10)=right(v_phone,10)
  limit 1;
  if v_ticket is null then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(jsonb_build_object('sender',sender,'message',message,'created_at',created_at) order by created_at),'[]'::jsonb)
  into v_rows from public.support_ticket_messages where ticket_id=v_ticket;
  return jsonb_build_array(v_initial) || v_rows;
end;
$function$;

create or replace function public.send_support_chat_message(p_ticket_number bigint, p_phone text, p_message text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_phone text;
  v_ticket uuid;
  v_headers jsonb;
  v_ip text;
begin
  v_phone:=regexp_replace(translate(coalesce(p_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),'[^0-9]','','g');
  if p_ticket_number is null or p_ticket_number<1 or length(v_phone)<10 or length(v_phone)>15
     or char_length(btrim(coalesce(p_message,'')))<1 or char_length(p_message)>3000 then
    raise exception 'اطلاعات پیام معتبر نیست';
  end if;
  begin
    v_headers:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb,'{}'::jsonb);
  exception when others then v_headers:='{}'::jsonb; end;
  v_ip:=coalesce(nullif(v_headers->>'cf-connecting-ip',''),nullif(v_headers->>'x-real-ip',''),
    nullif(split_part(coalesce(v_headers->>'x-forwarded-for',''),',',1),''));
  if v_ip is null then raise exception 'اطلاعات شبکه برای بررسی امنیتی در دسترس نیست'; end if;
  if not private.consume_ramtech_public_rpc_attempt('support_chat_send_ip',v_ip,20,900)
     or not private.consume_ramtech_public_rpc_attempt('support_chat_send_phone',right(v_phone,10),20,900) then
    raise exception 'تعداد پیام‌ها زیاد است؛ کمی بعد دوباره تلاش کنید';
  end if;

  select id into v_ticket from public.support_tickets
  where ticket_number=p_ticket_number
    and right(regexp_replace(customer_phone,'[^0-9]','','g'),10)=right(v_phone,10)
    and status<>'closed'
  limit 1;
  if v_ticket is null then raise exception 'تیکت پیدا نشد یا بسته شده است'; end if;
  insert into public.support_ticket_messages(ticket_id,sender,message)
  values(v_ticket,'customer',btrim(p_message));
  update public.support_tickets set status='new',updated_at=now()
  where id=v_ticket and status='waiting_customer';
  return jsonb_build_object('success',true);
end;
$function$;

create or replace function public.verify_warranty(p_warranty_code text, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_phone text;
  v_row jsonb;
  v_headers jsonb;
  v_ip text;
begin
  v_phone:=regexp_replace(translate(coalesce(p_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),'[^0-9]','','g');
  if char_length(coalesce(p_warranty_code,''))<6 or length(v_phone)<10 or length(v_phone)>15 then return null; end if;
  begin
    v_headers:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb,'{}'::jsonb);
  exception when others then v_headers:='{}'::jsonb; end;
  v_ip:=coalesce(nullif(v_headers->>'cf-connecting-ip',''),nullif(v_headers->>'x-real-ip',''),
    nullif(split_part(coalesce(v_headers->>'x-forwarded-for',''),',',1),''));
  if v_ip is null then return null; end if;
  if not private.consume_ramtech_public_rpc_attempt('warranty_verify',v_ip,30,900) then return null; end if;

  select jsonb_build_object(
    'warranty_code',w.warranty_code,'customer_name',w.customer_name,
    'product_name',w.product_name,'serial_number',w.serial_number,
    'purchased_at',w.purchased_at,'expires_at',w.expires_at,
    'status',case when w.status='active' and w.expires_at is not null and w.expires_at<current_date
                  then 'expired' else w.status end
  ) into v_row
  from public.warranty_registrations w
  where upper(w.warranty_code)=upper(btrim(p_warranty_code))
    and right(regexp_replace(w.customer_phone,'[^0-9]','','g'),10)=right(v_phone,10)
  limit 1;
  return v_row;
end;
$function$;

create or replace function public.submit_product_review(
  p_order_number bigint, p_phone text, p_product_id uuid, p_rating integer, p_comment text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.orders%rowtype;
  v_comment text := trim(coalesce(p_comment,''));
  v_phone text;
  v_headers jsonb;
  v_ip text;
begin
  v_phone:=regexp_replace(translate(coalesce(p_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),'[^0-9]','','g');
  if p_order_number is null or p_order_number<1 or p_product_id is null
     or p_rating is null or p_rating not between 1 and 5
     or length(v_phone)<10 or length(v_phone)>15
     or length(v_comment)<3 or length(v_comment)>1200 then
    raise exception 'اطلاعات نظر معتبر نیست';
  end if;
  begin
    v_headers:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb,'{}'::jsonb);
  exception when others then v_headers:='{}'::jsonb; end;
  v_ip:=coalesce(nullif(v_headers->>'cf-connecting-ip',''),nullif(v_headers->>'x-real-ip',''),
    nullif(split_part(coalesce(v_headers->>'x-forwarded-for',''),',',1),''));
  if v_ip is null then raise exception 'اطلاعات شبکه برای بررسی امنیتی در دسترس نیست'; end if;
  if not private.consume_ramtech_public_rpc_attempt('review_submit',v_ip,20,900)
     or not private.consume_ramtech_public_rpc_attempt('review_submit_phone',right(v_phone,10),5,86400) then
    raise exception 'تعداد درخواست‌ها بیش از حد مجاز است؛ بعداً دوباره تلاش کنید';
  end if;

  select * into v_order from public.orders
  where order_number=p_order_number
    and right(regexp_replace(customer_phone,'[^0-9]','','g'),10)=right(v_phone,10)
    and payment_status='paid' and status='delivered'
  limit 1;
  if not found then
    raise exception 'برای ثبت نظر، سفارش تحویل‌شده و پرداخت‌شده با همین شماره موبایل لازم است';
  end if;
  if not exists(select 1 from public.order_items where order_id=v_order.id and product_id=p_product_id) then
    raise exception 'این محصول در سفارش واردشده وجود ندارد';
  end if;

  insert into public.product_reviews(product_id,order_id,customer_name,rating,comment)
  values(p_product_id,v_order.id,v_order.customer_name,p_rating,v_comment)
  on conflict(order_id,product_id) do update
    set rating=excluded.rating,comment=excluded.comment,is_approved=false,created_at=now();
  return jsonb_build_object('success',true,'message','نظر شما ثبت شد و پس از بررسی نمایش داده می‌شود.');
end;
$function$;

create or replace function public.cancel_cart_reminder_optin(p_visitor_id uuid, p_phone text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_phone text;
  v_headers jsonb;
  v_ip text;
begin
  v_phone:=regexp_replace(translate(coalesce(p_phone,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'),'[^0-9]','','g');
  if p_visitor_id is null or v_phone !~ '^09[0-9]{9}$' then return false; end if;
  begin
    v_headers:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb,'{}'::jsonb);
  exception when others then v_headers:='{}'::jsonb; end;
  v_ip:=coalesce(nullif(v_headers->>'cf-connecting-ip',''),nullif(v_headers->>'x-real-ip',''),
    nullif(split_part(coalesce(v_headers->>'x-forwarded-for',''),',',1),''));
  if v_ip is null then return false; end if;
  if not private.consume_ramtech_public_rpc_attempt('cart_reminder_cancel',v_ip,20,900)
     or not private.consume_ramtech_public_rpc_attempt('cart_reminder_cancel_phone',right(v_phone,10),5,86400) then
    return false;
  end if;
  update public.cart_reminder_optins
  set status='cancelled'
  where visitor_id=p_visitor_id and phone=v_phone and status='pending';
  return found;
end;
$function$;
