-- Correctly short-circuit cart snapshot validation before array-only functions.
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
