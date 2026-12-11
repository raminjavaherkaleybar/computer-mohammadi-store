import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
const cors={ "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods":"POST, OPTIONS", "Content-Type":"application/json; charset=utf-8" };
const ADMIN="raminmkaleybar1363@gmail.com";
const TABLES=["categories","products","product_questions","customers","ramtech_referrals","wholesale_inquiries","cart_reminder_optins","store_suppliers","store_purchases","marketing_campaigns","orders","order_items","order_returns","inventory_movements","store_purchase_items","store_supplier_payments","store_expenses","store_settings","store_cash_opening_balances","store_cash_transactions","product_analytics_events","abandoned_carts","support_tickets","marketing_campaign_redemptions","admin_audit_log","customer_loyalty","loyalty_ledger","loyalty_coupons","loyalty_adjustments","product_bundles","product_bundle_items","product_complements","product_reviews","product_restock_requests","product_alert_requests","product_alert_notification_events","product_compatibility","store_reservations","gift_card_requests"];
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return new Response(JSON.stringify({success:false,message:"Method not allowed"}),{status:405,headers:cors});
 try{
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")||Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const auth=req.headers.get("authorization")||"";
  if(!auth.toLowerCase().startsWith("bearer "))return new Response(JSON.stringify({success:false,message:"ورود مدیر لازم است."}),{status:401,headers:cors});
  const token=auth.slice(7).trim();
  const authClient=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:userData,error:userError}=await authClient.auth.getUser(token);
  if(userError||userData.user?.email?.toLowerCase()!==ADMIN)return new Response(JSON.stringify({success:false,message:"دسترسی مدیر تأیید نشد."}),{status:403,headers:cors});
  const raw=await req.text();
  if(raw.length>20*1024*1024)return new Response(JSON.stringify({success:false,message:"حجم درخواست بیشتر از ۲۰ مگابایت است."}),{status:413,headers:cors});
  const body=JSON.parse(raw);
  if(!body||body.backup_type!=="ramtech_store_data"||!body.tables||typeof body.tables!=="object"||Array.isArray(body.tables))throw new Error("ساختار فایل پشتیبان معتبر نیست.");
  const newTables = ["product_questions","ramtech_referrals","wholesale_inquiries","cart_reminder_optins"];
  if ([1,2,3].includes(body.schema_version)) {
    for (const table of newTables) {
      if (!Object.prototype.hasOwnProperty.call(body.tables, table)) body.tables[table] = [];
      if (body.row_counts && body.row_counts[table] === undefined) body.row_counts[table] = 0;
    }
    body.schema_version = 4;
  }
  const names=Object.keys(body.tables);
  if(names.length!==TABLES.length||TABLES.some(t=>!Object.prototype.hasOwnProperty.call(body.tables,t))||names.some(t=>!TABLES.includes(t)))throw new Error("همه جدول‌های لازم باید در فایل موجود باشند و جدول ناشناخته پذیرفته نیست.");
  if(body.schema_version!==undefined&&![1,2,3,4].includes(body.schema_version))throw new Error("نسخه پشتیبان پشتیبانی نمی‌شود.");
  let total=0;
  for(const t of TABLES){
   const rows=body.tables[t];
   if(!Array.isArray(rows)||rows.length>10000)throw new Error("ساختار یا تعداد ردیف‌های "+t+" معتبر نیست.");
   total+=rows.length;if(total>30000)throw new Error("تعداد کل ردیف‌ها از حد مجاز بیشتر است.");
   if(body.row_counts&&body.row_counts[t]!==undefined&&Number(body.row_counts[t])!==rows.length)throw new Error("شمارش ردیف‌های "+t+" با فایل مطابقت ندارد.");
  }
  const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await db.rpc("ramtech_restore_backup_merge",{p_backup:body});
  if(error)throw error;
  return new Response(JSON.stringify({success:true,result:data,mode:"merge_only_no_overwrite",message:"بازیابی ادغامی انجام شد؛ ردیف‌های موجود بازنویسی نشدند."}),{status:200,headers:cors});
 }catch(e){console.error("RAMTECH_BACKUP_RESTORE_ERROR",e instanceof Error?e.message:String(e));return new Response(JSON.stringify({success:false,message:e instanceof Error?e.message:"خطای ناشناخته در بازیابی"}),{status:400,headers:cors});}
});