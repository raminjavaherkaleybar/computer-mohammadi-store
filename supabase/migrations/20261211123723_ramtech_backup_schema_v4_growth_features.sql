create or replace function public.ramtech_restore_backup_merge(p_backup jsonb)
returns jsonb language plpgsql security definer set search_path='pg_catalog','public'
as $function$
declare
 v_table text; v_row jsonb; v_count integer; v_inserted integer; v_total integer;
 v_result jsonb:='{}'::jsonb; v_new_customer_ids uuid[]:=array[]::uuid[];
 v_order text[]:=array['categories','products','product_questions','customers','ramtech_referrals','wholesale_inquiries','cart_reminder_optins','store_suppliers','store_purchases','marketing_campaigns','orders','order_items','order_returns','inventory_movements','store_purchase_items','store_supplier_payments','store_expenses','store_settings','store_cash_opening_balances','store_cash_transactions','product_analytics_events','abandoned_carts','support_tickets','marketing_campaign_redemptions','admin_audit_log','customer_loyalty','loyalty_ledger','loyalty_coupons','loyalty_adjustments','product_bundles','product_bundle_items','product_complements','product_reviews','product_restock_requests','product_alert_requests','product_alert_notification_events','product_compatibility','store_reservations','gift_card_requests'];
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'service role required'; end if;
 if jsonb_typeof(p_backup)<>'object' or p_backup->>'backup_type'<>'ramtech_store_data' or coalesce((p_backup->>'schema_version')::integer,1) not in (1,2,3,4) then raise exception 'unsupported backup format'; end if;
 if jsonb_typeof(p_backup->'tables')<>'object' then raise exception 'backup tables missing'; end if;
 if exists(select 1 from jsonb_object_keys(p_backup->'tables') k where not (k=any(v_order))) then raise exception 'unknown table in backup'; end if;
 foreach v_table in array v_order loop
  if p_backup->'tables' ? v_table then
   if jsonb_typeof(p_backup->'tables'->v_table)<>'array' then raise exception 'invalid table payload: %',v_table; end if;
   v_total:=jsonb_array_length(p_backup->'tables'->v_table); if v_total>10000 then raise exception 'too many rows in %',v_table; end if;
   v_inserted:=0;
   for v_row in select value from jsonb_array_elements(p_backup->'tables'->v_table) loop
    if jsonb_typeof(v_row)<>'object' then raise exception 'invalid row in %',v_table; end if;
    if v_table='customers' then v_row:=jsonb_set(v_row,'{rubika_active_order_id}','null'::jsonb,true); end if;
    execute format('insert into public.%I select (jsonb_populate_record(null::public.%I,$1)).* on conflict do nothing',v_table,v_table) using v_row;
    get diagnostics v_count=row_count; v_inserted:=v_inserted+v_count;
    if v_table='customers' and v_count=1 and nullif(v_row->>'id','') is not null then v_new_customer_ids:=array_append(v_new_customer_ids,(v_row->>'id')::uuid); end if;
   end loop;
   v_result:=v_result||jsonb_build_object(v_table,jsonb_build_object('source_rows',v_total,'inserted',v_inserted,'skipped',v_total-v_inserted));
  else v_result:=v_result||jsonb_build_object(v_table,jsonb_build_object('source_rows',0,'inserted',0,'skipped',0)); end if;
 end loop;
 if cardinality(v_new_customer_ids)>0 then
  update public.customers c set rubika_active_order_id=nullif(x.row_data->>'rubika_active_order_id','')::uuid
  from jsonb_array_elements(coalesce(p_backup->'tables'->'customers','[]'::jsonb)) x(row_data)
  where c.id=any(v_new_customer_ids) and c.id=nullif(x.row_data->>'id','')::uuid and nullif(x.row_data->>'rubika_active_order_id','') is not null
   and exists(select 1 from public.orders o where o.id=nullif(x.row_data->>'rubika_active_order_id','')::uuid and o.customer_id=c.id);
 end if;
 return jsonb_build_object('success',true,'mode','merge_only_no_overwrite','tables',v_result);
end;
$function$;