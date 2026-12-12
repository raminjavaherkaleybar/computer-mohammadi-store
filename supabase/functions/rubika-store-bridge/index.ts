import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.86.0";
import pdfmake from "npm:pdfmake-rtl@2.1.2";
import Cairo from "npm:pdfmake-rtl@2.1.2/fonts/Cairo.js";

const allowedOrigins = new Set(["https://ramtak.ir", "https://www.ramtak.ir", "https://raminjavaherkaleybar.github.io"]);
const headers = {
 "Content-Type":"application/json; charset=utf-8",
 "Access-Control-Allow-Origin":"https://ramtak.ir",
 "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info",
 "Access-Control-Allow-Methods":"POST, OPTIONS",
 "Vary":"Origin",
 "Cache-Control":"no-store"
};
let BOT_TOKEN = Deno.env.get("RAMTECH_RUBIKA_BOT_TOKEN") || "";
async function rubika(method:string, body:Record<string,unknown>, options:{timeoutMs?:number;maxAttempts?:number}={}){
 if(!BOT_TOKEN) throw new Error("Rubika token missing");
 const timeoutMs=Math.max(1000,Math.min(30000,Number(options.timeoutMs||20000)));
 const maxAttempts=Math.max(1,Math.min(4,Number(options.maxAttempts||4)));
 let r:Response;
 let responseText="";
 let j:any={};
 for(let attempt=0;attempt<maxAttempts;attempt++){
  try{
   const proxySecret=Deno.env.get("RAMTECH_RUBIKA_PROXY_SECRET")||"";
   if(proxySecret){
    r=await fetch("https://ramtech-supabase-gateway.onrender.com/rubika-proxy/"+encodeURIComponent(method),{method:"POST",headers:{"Content-Type":"application/json","x-ramtech-rubika-proxy-secret":proxySecret},body:JSON.stringify({token:BOT_TOKEN,payload:body}),signal:AbortSignal.timeout(timeoutMs)});
   }else{
    r=await fetch(`https://botapi.rubika.ir/v3/${BOT_TOKEN}/${method}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(timeoutMs)});
   }
  }catch(e){throw new Error("Rubika "+method+" request timed out or failed after "+timeoutMs+"ms: "+(e instanceof Error?e.message:String(e)).slice(0,220));}
  responseText=await r.text();j={};try{j=JSON.parse(responseText)}catch{j={raw:responseText.slice(0,300)}}
  if(r.ok&&j.status==="OK")return j;
  if(j.status!=="TOO_REQUESTS"||attempt===maxAttempts-1)throw new Error("Rubika "+method+" failed: HTTP "+r.status+" "+JSON.stringify(j).slice(0,500));
  await new Promise(resolve=>setTimeout(resolve,[1500,3000,6000,12000][attempt]));
 }
 throw new Error("Rubika "+method+" rate limit retry exhausted");
}
async function sendText(chatId:string,text:string){await rubika("sendMessage",{chat_id:chatId,text});}
async function askCustomerPhone(chatId:string){
 const welcome="سلام! 👋 به فروشگاه رام‌تک خوش آمدید.\n\nبرای شروع یکی از گزینه‌های زیر را انتخاب کنید یا همان عبارت را بنویسید:\n🛍️ محصولات — نمایش همه کالاهای موجود\n🔎 ارسال کد کالا — دریافت قیمت و مشخصات یک کالا\n📖 راهنمای خرید — آموزش ثبت سفارش\n📱 اتصال سفارش — ارسال شماره موبایل برای پیدا کردن سفارش و اطلاعات پرداخت\n🔔 اعلان سفارش روشن — دریافت پیام تغییر وضعیت سفارش (پس از اتصال سفارش)\n🔕 اعلان سفارش خاموش — لغو پیام‌های وضعیت سفارش\n📢 پیام تخفیف روشن — دریافت پیشنهادها و تخفیف‌های رام‌تک با رضایت شما\n🔕 پیام تخفیف خاموش — لغو پیام‌های تبلیغاتی";
 try{await rubika("sendMessage",{chat_id:chatId,text:welcome,chat_keypad_type:"New",chat_keypad:{rows:[{buttons:[{id:"ramtech_products",type:"Text",button_text:"🛍️ محصولات"},{id:"ramtech_sku",type:"Text",button_text:"🔎 ارسال کد کالا"}]},{buttons:[{id:"ramtech_help",type:"Text",button_text:"📖 راهنمای خرید"},{id:"ramtech_phone",type:"Text",button_text:"📱 ارسال شماره من"}]},{buttons:[{id:"ramtech_notice_on",type:"Text",button_text:"🔔 اعلان سفارش روشن"},{id:"ramtech_notice_off",type:"Text",button_text:"🔕 اعلان سفارش خاموش"}]},{buttons:[{id:"ramtech_marketing_on",type:"Text",button_text:"📢 پیام تخفیف روشن"},{id:"ramtech_marketing_off",type:"Text",button_text:"🔕 پیام تخفیف خاموش"}]}],resize_keyboard:true}});}catch(keypadError){const errorText=keypadError instanceof Error?keypadError.message:String(keypadError);console.error("RAMTECH_KEYPAD_SEND_FAILED",errorText);if(errorText.includes("TOO_REQUESTS"))throw keypadError;await sendText(chatId,welcome+"\n\nبرای اتصال سفارش، شماره موبایلی را که هنگام ثبت سفارش در سایت وارد کرده‌اید، همین‌جا به صورت پیام متنی بفرستید.");}
}

async function sendFirstLinkGuide(chatId:string){
 const guide=[
  "🎉 خوش آمدید به خانواده رام‌تک!",
  "",
  "شماره موبایل شما با موفقیت تأیید شد و از این پس می‌توانید سفارش‌هایتان را همین‌جا پیگیری کنید.",
  "",
  "📌 راهنمای سریع:",
  "۱) برای دیدن کالاها، «محصولات» را انتخاب کنید.",
  "۲) برای پیدا کردن کالای مشخص، «ارسال کد کالا» را بزنید و کد محصول را بفرستید.",
  "۳) برای خرید، لینک محصول را باز کنید، کالا را به سبد خرید اضافه کنید و سفارش را در سایت ثبت کنید.",
  "۴) پس از ثبت سفارش، گزینه «📱 ارسال شماره من» را بزنید و شماره ثبت‌شده در سایت را ارسال کنید.",
  "۵) اطلاعات سفارش و پرداخت در همین گفت‌وگو برایتان ارسال می‌شود.",
  "۶) پس از واریز، تصویر یا فایل رسید را همین‌جا بفرستید.",
  "۷) پس از بررسی و تأیید پرداخت، فاکتور PDF برایتان ارسال می‌شود.",
  "",
  "💬 هر زمان راهنما خواستید، گزینه «راهنمای خرید» را بزنید.",
  "🌐 فروشگاه رام‌تک: https://ramtak.ir/"
 ].join("\n");
 try{
  await rubika("sendMessage",{chat_id:chatId,text:guide,chat_keypad_type:"New",chat_keypad:{rows:[
   {buttons:[{id:"ramtech_products",type:"Text",button_text:"🛍️ محصولات"},{id:"ramtech_sku",type:"Text",button_text:"🔎 ارسال کد کالا"}]},
   {buttons:[{id:"ramtech_help",type:"Text",button_text:"📖 راهنمای خرید"},{id:"ramtech_phone",type:"Text",button_text:"📱 ارسال شماره من"}]}
  ],resize_keyboard:true}});
 }catch(e){console.error("RAMTECH_FIRST_LINK_GUIDE_FAILED",e instanceof Error?e.message:String(e));await sendText(chatId,guide);}
}
async function sendUploaded(chatId:string,bytes:Uint8Array,name:string,caption:string){
 const rq=await rubika("requestSendFile",{type:"File"});const up=rq?.data?.upload_url??rq?.upload_url;if(!up)throw new Error("upload URL missing");
 const form=new FormData();form.append("file",new Blob([bytes],{type:"application/pdf"}),name);
 const rr=await fetch(up,{method:"POST",body:form});const j=await rr.json();const fid=j?.data?.file_id??j?.file_id;
 if(!rr.ok||!fid)throw new Error("upload failed");await rubika("sendFile",{chat_id:chatId,file_id:fid,type:"File",text:caption});
}
async function forwardReceipt(db:any,orderId:string,chatId:string,fileId:string,type:string,name:string,caption:string):Promise<string|null>{
 const sourceResult=await rubika("getFile",{file_id:fileId});
 const downloadUrl=sourceResult?.data?.download_url??sourceResult?.download_url;
 if(!downloadUrl)throw new Error("Rubika receipt download URL missing");
 const downloadResponse=await fetch(downloadUrl);
 if(!downloadResponse.ok)throw new Error("Rubika receipt download failed: "+downloadResponse.status);
 const receiptBlob=await downloadResponse.blob();
 if(!receiptBlob.size)throw new Error("Rubika receipt file is empty");
 let storedPath:string|null=null;
 try {
  const mime=receiptBlob.type||(/\.pdf$/i.test(name)?"application/pdf":/\.png$/i.test(name)?"image/png":/\.webp$/i.test(name)?"image/webp":"image/jpeg");
  const safeName=(name||"receipt").replace(/[^a-zA-Z0-9._-]/g,"_").slice(0,100);
  const path=orderId+"/"+crypto.randomUUID()+"-"+safeName;
  const {error:storageError}=await db.storage.from("payment-receipts").upload(path,receiptBlob,{contentType:mime,upsert:false});
  if(storageError)throw storageError;
  storedPath=path;
 } catch(storageError) {
  console.error("RAM TECH receipt storage upload failed",storageError instanceof Error?storageError.message:"unknown");
 }
 const uploadRequest=await rubika("requestSendFile",{type});
 const uploadUrl=uploadRequest?.data?.upload_url??uploadRequest?.upload_url;
 if(!uploadUrl)throw new Error("Rubika receipt upload URL missing");
 const form=new FormData();
 form.append("file",receiptBlob,name||"payment-receipt");
 const uploadResponse=await fetch(uploadUrl,{method:"POST",body:form});
 const responseText=await uploadResponse.text();
 let uploadResult:any={};
 try{uploadResult=JSON.parse(responseText)}catch{}
 const uploadedFileId=uploadResult?.data?.file_id??uploadResult?.file_id;
 if(!uploadResponse.ok||!uploadedFileId)throw new Error("Rubika receipt re-upload failed: HTTP "+uploadResponse.status+" "+responseText.slice(0,300));
 await rubika("sendFile",{chat_id:chatId,file_id:uploadedFileId,type,text:caption.slice(0,900)});
 return storedPath;
}

async function addProductImages(db:any,items:any[]){
 const rows=items||[];
 const ids=[...new Set(rows.map((x:any)=>x.product_id).filter(Boolean))];
 const skus=[...new Set(rows.map((x:any)=>String(x.sku||"").trim()).filter(Boolean))];
 const byId=new Map<string,string>();
 const bySku=new Map<string,string>();
 if(ids.length){
  const {data,error}=await db.from("products").select("id,sku,image_url").in("id",ids);
  if(error)throw error;
  for(const p of data||[]){if(p.image_url){byId.set(String(p.id),String(p.image_url));if(p.sku)bySku.set(String(p.sku),String(p.image_url));}}
 }
 const missingSkus=skus.filter((sku:string)=>!bySku.has(sku));
 if(missingSkus.length){
  const {data,error}=await db.from("products").select("id,sku,image_url").in("sku",missingSkus);
  if(error)throw error;
  for(const p of data||[]){if(p.image_url&&p.sku)bySku.set(String(p.sku),String(p.image_url));}
 }
 return rows.map((x:any)=>({...x,image_url:byId.get(String(x.product_id||""))||bySku.get(String(x.sku||""))||null}));
}
async function sendProductImages(chatId:string,items:any[],captionPrefix:string){
 for(const item of (items||[])){
  const sourceUrl=String(item.image_url||"").trim();
  if(!(sourceUrl.startsWith("https://")||sourceUrl.startsWith("http://")))continue;
  try{
   // Rubika's Image upload endpoint rejects SVG; convert every source to a real JPEG first.
   const convertUrl="https://images.weserv.nl/?url="+encodeURIComponent(sourceUrl)+"&output=jpg&w=720&h=540&fit=contain&bg=ffffff";
   const response=await fetch(convertUrl,{headers:{"Accept":"image/jpeg"}});
   const contentType=(response.headers.get("content-type")||"").toLowerCase();
   if(!response.ok)throw new Error("image conversion HTTP "+response.status);
   if(!contentType.includes("image/jpeg")&&!contentType.includes("image/jpg"))throw new Error("image converter returned "+contentType);
   const bytes=new Uint8Array(await response.arrayBuffer());
   if(!bytes.length||bytes.length>8000000)throw new Error("converted image size invalid: "+bytes.length);
   const req=await rubika("requestSendFile",{type:"Image"});
   const uploadUrl=req?.data?.upload_url??req?.upload_url;
   if(!uploadUrl)throw new Error("Rubika image upload URL missing: "+JSON.stringify(req).slice(0,350));
   const form=new FormData();
   const safeSku=String(item.sku||"product").replace(/[^a-zA-Z0-9_-]/g,"_");
   form.append("file",new Blob([bytes],{type:"image/jpeg"}),safeSku+".jpg");
   const up=await fetch(uploadUrl,{method:"POST",body:form});
   const raw=await up.text();
   let result:any={};try{result=JSON.parse(raw)}catch{}
   const fileId=result?.data?.file_id??result?.file_id??result?.data?.id??result?.id;
   if(!up.ok||!fileId)throw new Error("Rubika image upload HTTP "+up.status+": "+raw.slice(0,500));
   const productUrl=item.id?"https://ramtak.ir/?product="+encodeURIComponent(String(item.id)):"";
   const imageCaption=[captionPrefix,item.product_name||item.name||"کالا",item.sku?"کد کالا: "+item.sku:"",productUrl?"🛒 برای سفارش و افزودن به سبد خرید، روی لینک زیر بزنید:": "",productUrl].filter(Boolean).join("\n");
   await rubika("sendFile",{chat_id:chatId,file_id:fileId,type:"Image",text:imageCaption.slice(0,900)});
   console.log("RAMTECH_PRODUCT_IMAGE_SENT",JSON.stringify({sku:item.sku,bytes:bytes.length,mime:contentType}));
  }catch(e){console.error("RAMTECH_PRODUCT_IMAGE_SEND_FAILED",JSON.stringify({sku:item.sku,error:e instanceof Error?e.message:String(e)}).slice(0,700));}
 }
}
async function imageDataForPdf(url:string){
 try{if(!(url.startsWith("https://")||url.startsWith("http://")))return null;const r=await fetch(url);if(!r.ok)return null;const b=new Uint8Array(await r.arrayBuffer());if(!b.length||b.length>5000000)return null;let binary="";for(let i=0;i<b.length;i+=0x8000)binary+=String.fromCharCode(...b.subarray(i,Math.min(i+0x8000,b.length)));const mime=r.headers.get("content-type")||"image/jpeg";return "data:"+mime+";base64,"+btoa(binary);}catch(e){console.error("RAMTECH_PDF_IMAGE_FETCH_FAILED",String(e).slice(0,200));return null;}
}

async function invoicePdf(order:any,customer:any,items:any[],copy:string,testMode=false){
 pdfmake.addFonts(Cairo);
 const fmt=(v:any)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:0}).format(Number(v||0));
 const money=(v:any)=>fmt(v)+" تومان";
 const rows=await Promise.all(items.map(async(x:any,i:number)=>{
  const image=x.image_url?await imageDataForPdf(String(x.image_url)):null;
  return [{text:String(i+1),alignment:"center"},image?{image,width:48,height:48,alignment:"center"}:{text:"—",alignment:"center"},{text:x.product_name||"کالا",alignment:"right"},{text:fmt(x.quantity),alignment:"center"},{text:money(x.unit_price),alignment:"center"},{text:money(Number(x.unit_price)*Number(x.quantity)),alignment:"center"}];
 }));
 const def:any={pageSize:"A4",pageMargins:[34,36,34,40],defaultStyle:{font:"Cairo",fontSize:10},
  content:[
   {table:{widths:["*",110],body:[[
    {text:[{text:"فروشگاه رام‌تک",fontSize:22,bold:true,color:"#ffffff"},{text:"\nکامپیوتر محمدی | فروش لوازم جانبی موبایل و کامپیوتر",fontSize:9,color:"#dbe7f5"}],fillColor:"#14263d",margin:12},
    {text:"INVOICE\n"+(copy==="customer"?"نسخه مشتری":"نسخه فروشگاه"),alignment:"center",bold:true,color:"#ffffff",fillColor:"#536b85",margin:12}
   ]]},layout:"noBorders"},
   {text:"فاکتور فروش",fontSize:18,bold:true,margin:[0,16,0,8],alignment:"right"},
   {columns:[{text:"شماره سفارش: "+fmt(order.order_number),bold:true},{text:"تاریخ: "+new Date(order.created_at).toLocaleDateString("fa-IR"),alignment:"left"}]},
   {text:"مشخصات خریدار",bold:true,color:"#536b85",margin:[0,16,0,6]},
   {text:"نام: "+(customer.full_name||order.customer_name||"—")+"\nموبایل: "+(customer.phone||order.customer_phone||"—")+"\nنشانی: "+[customer.province,customer.city,customer.address||order.shipping_address].filter(Boolean).join("، "),alignment:"right"},
   {text:"اقلام سفارش",bold:true,color:"#536b85",margin:[0,16,0,6]},
   {table:{headerRows:1,widths:[22,54,"*",38,76,84],body:[
    [{text:"ردیف",bold:true},{text:"تصویر",bold:true},{text:"شرح کالا",bold:true},{text:"تعداد",bold:true},{text:"قیمت واحد",bold:true},{text:"جمع",bold:true}],...rows
   ]},layout:"lightHorizontalLines"},
   {text:"خلاصه مالی",bold:true,color:"#536b85",margin:[0,16,0,6]},
   {table:{widths:["*",130],body:[
    ["جمع کالاها",money(order.subtotal)],
    ["تخفیف",money(order.discount)],
    ["هزینه ارسال",money(order.shipping_fee)],
    [{text:"مبلغ نهایی",bold:true},{text:money(order.total),bold:true}]
   ]},layout:"lightHorizontalLines"},
   {text:testMode?"وضعیت: پیش‌فاکتور آزمایشی | پرداخت تأیید نشده":"وضعیت پرداخت: تأیید شده",bold:true,color:testMode?"#b7791f":"#217346",margin:[0,16,0,6]},
   {text:"از خرید شما سپاسگزاریم | کامپیوتر محمدی - رام‌تک",alignment:"center",color:"#536b85",margin:[0,18,0,0]}
  ]};
 const b=await pdfmake.createPdf(def).getBuffer();return new Uint8Array(b);
}
async function handleRamtechWebhook(db:any,body:any){
 // Rubika sends ReceiveUpdate in more than one documented envelope shape.
 const root=body?.data??body;
 const u=root?.update??root;
 const m=u?.new_message??u?.message??u?.inline_message??u?.updated_message
   ??root?.inline_message??root?.new_message??root?.message??body?.inline_message??body?.new_message??null;
 const started=u?.started_bot??root?.started_bot??body?.started_bot??null;
 const chat=String(u?.chat_id??m?.chat_id??started?.chat_id??root?.chat_id??body?.chat_id??"");
 if(!chat)return false;
 // A StartedBot event is sent when the user first presses Start; answer it too.
 if(!m && started){
  const startCandidates=[started?.start_param,started?.start_payload,started?.payload,started?.start_id,started?.start_data,u?.start_param,u?.start_payload,u?.start_id,root?.start_param,root?.start_payload,root?.start_id,body?.start_param,body?.start_payload,body?.start_id];
   const startCode=String(startCandidates.find((v:any)=>/^[a-f0-9]{64}$/i.test(String(v||"").trim()))||"").trim();
  if(/^[a-f0-9]{64}$/i.test(startCode)){
    const baseUrl=Deno.env.get("SUPABASE_URL");
    if(!baseUrl)throw new Error("Supabase URL missing");
    const linkResponse=await fetch(baseUrl+"/functions/v1/rubika-store-bridge",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({code:startCode,chat_id:chat})
    });
    const linkResult=await linkResponse.json().catch(()=>({}));
    if(!linkResponse.ok||!linkResult?.success){
      await sendText(chat,String(linkResult?.message||"اتصال سفارش انجام نشد. لطفاً از لینک تازه‌ای که سایت صادر می‌کند استفاده کنید."));
      return true;
    }
    await sendText(chat,String(linkResult.message||"سفارش شما با موفقیت به روبیکا متصل شد."));
    return true;
  }
  if(await sendLatestPendingOrderForChat(db,chat))return true;
  await askCustomerPhone(chat);return true;
}
 if(!m)return false;
 const rawText=String(m?.aux_data?.button_id??m?.button_id??m?.text??m?.data??m?.button_text??m?.callback_data??"").trim();
 const buttonCommands:Record<string,string>={ramtech_products:"محصولات",ramtech_sku:"ارسال کد کالا",ramtech_help:"راهنمای خرید",ramtech_phone:"ارسال شماره من",ramtech_notice_on:"اعلان سفارش روشن",ramtech_notice_off:"اعلان سفارش خاموش",ramtech_marketing_on:"پیام تخفیف روشن",ramtech_marketing_off:"پیام تخفیف خاموش"};
 const txt=(buttonCommands[rawText]||rawText).replace(/^[📱🔎📖🛍️\\s]+/u,"").trim();
 const startMatch=txt.trim().match(/^\/start(?:@[A-Za-z0-9_]+)?\s+([a-f0-9]{64})\s*$/i);
 const startCode=startMatch?.[1]||"";
 if(startCode){
  const baseUrl=Deno.env.get("SUPABASE_URL");
  if(!baseUrl)throw new Error("Supabase URL missing");
  const linkResponse=await fetch(baseUrl+"/functions/v1/rubika-store-bridge",{
   method:"POST",headers:{"Content-Type":"application/json"},
   body:JSON.stringify({code:startCode,chat_id:chat})
  });
  const linkResult=await linkResponse.json().catch(()=>({}));
  await sendText(chat,String(linkResult?.message||(linkResult?.success?"سفارش شما به روبیکا متصل شد.":"اتصال سفارش انجام نشد؛ لطفاً از لینک تازه سایت استفاده کنید.")));
  return true;
 }
 console.log("RAMTECH_INBOUND_CHAT",JSON.stringify({chat,text:txt.slice(0,40)}));
 // Customer-controlled opt-in/out for order status updates (must be linked first).
 const orderNoticeEnable=/^(?:اعلان سفارش روشن|فعال(?:سازی)? اعلان سفارش|فعال کردن اعلان سفارش|اطلاع‌رسانی سفارش روشن)$/iu.test(txt);
 const orderNoticeDisable=/^(?:اعلان سفارش خاموش|غیرفعال(?:سازی)? اعلان سفارش|خاموش کردن اعلان سفارش|اطلاع‌رسانی سفارش خاموش)$/iu.test(txt);
 if(orderNoticeEnable||orderNoticeDisable){
  const {data:linkedCustomer,error:linkCheckError}=await db.from("customers").select("id,rubika_order_notifications_enabled").eq("rubika_chat_id",chat).maybeSingle();
  if(linkCheckError)throw linkCheckError;
  if(!linkedCustomer){
   await sendText(chat,"برای تنظیم اعلان وضعیت سفارش، ابتدا سفارش خود را از طریق لینک اختصاصی سایت به روبیکا متصل کنید. سپس «اعلان سفارش روشن» یا «اعلان سفارش خاموش» را بفرستید.");
   return true;
  }
  const enabled=orderNoticeEnable;
  const {error:preferenceError}=await db.from("customers").update({rubika_order_notifications_enabled:enabled}).eq("id",linkedCustomer.id);
  if(preferenceError)throw preferenceError;
  await sendText(chat,enabled?"🔔 اعلان وضعیت سفارش فعال شد. از این پس تغییر وضعیت سفارش‌های شما در روبیکا اطلاع داده می‌شود. برای لغو هر زمان «اعلان سفارش خاموش» را بفرستید.":"🔕 اعلان وضعیت سفارش غیرفعال شد. دیگر پیام تغییر وضعیت سفارش برای شما ارسال نمی‌شود. هر زمان خواستید با «اعلان سفارش روشن» دوباره فعال کنید.");
  return true;
 }


 // Separate, explicit opt-in for promotional messages; order-status consent does not imply marketing consent.
 const marketingEnable=/^(?:پیام تخفیف روشن|تبلیغات روشن|دریافت تخفیف روشن|فعال‌سازی پیام تبلیغاتی)$/iu.test(txt);
 const marketingDisable=/^(?:پیام تخفیف خاموش|تبلیغات خاموش|لغو پیام تبلیغاتی|عدم دریافت تخفیف)$/iu.test(txt);
 if(marketingEnable||marketingDisable){
  const {data:linkedCustomer,error:marketingLinkError}=await db.from("customers").select("id,rubika_marketing_consent").eq("rubika_chat_id",chat).maybeSingle();
  if(marketingLinkError)throw marketingLinkError;
  if(!linkedCustomer){
   await sendText(chat,"برای ثبت رضایت پیام‌های تخفیف، ابتدا سفارش خود را از طریق لینک اختصاصی سایت به روبیکا متصل کنید. سپس «پیام تخفیف روشن» را بفرستید.");
   return true;
  }
  const enabled=marketingEnable;
  const {error:marketingPreferenceError}=await db.from("customers").update({rubika_marketing_consent:enabled,rubika_marketing_consent_at:enabled?new Date().toISOString():null}).eq("id",linkedCustomer.id);
  if(marketingPreferenceError)throw marketingPreferenceError;
  await sendText(chat,enabled?"📢 رضایت شما برای دریافت پیام‌های تخفیف رام‌تک ثبت شد. هر زمان بخواهید می‌توانید با ارسال «پیام تخفیف خاموش» لغو کنید.":"🔕 رضایت پیام‌های تبلیغاتی لغو شد؛ از این پس پیام تخفیف برای شما ارسال نمی‌شود.");
  return true;
 }

 // Public product catalog: read only real, active, in-stock products from the same database as the website.
 const productsCommand=txt.match(/^(?:(?:رام‌تک)\s+)?(?:محصولات|لیست محصولات|کالاها)(?:\s+([0-9۰-۹٠-٩]+))?$/u);
 if(productsCommand){
  const rawPage=String(productsCommand[1]||"1")
   .replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
   .replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const page=Math.max(1,Math.min(50,Number(rawPage)||1));
  const pageSize=10, from=(page-1)*pageSize;
  const {data:products,error:productsError,count:productCount}=await db.from("products")
   .select("id,name,sku,price,stock_quantity,category_id,image_url",{count:"exact"})
   .eq("is_active",true).gt("stock_quantity",0)
   .not("name","ilike","%(محصول آزمایشی)%")
   .order("is_featured",{ascending:false}).order("name",{ascending:true})
   .range(from,from+pageSize-1);
  if(productsError)throw productsError;
  if(!productCount){
   await sendText(chat,"🛍️ فهرست محصولات رام‌تک\nدر حال حاضر کالای واقعیِ فعال و موجودی برای نمایش در ربات ثبت نشده است.\nبه‌محض اینکه محصولات واقعی را در سایت رام‌تک ثبت و فعال کنی، همین‌جا همراه قیمت و موجودی نمایش داده می‌شوند.\n\n🌐 مشاهده فروشگاه: https://ramtak.ir/");
   return true;
  }
  const {data:categories,error:categoriesError}=await db.from("categories").select("id,name").eq("is_active",true);
  if(categoriesError)throw categoriesError;
  const categoryNames=new Map((categories||[]).map((c:any)=>[c.id,c.name]));
  const lines=(products||[]).map((p:any,i:number)=>
   (from+i+1)+". "+p.name+
   (p.sku?" | کد: "+p.sku:"")+
   "\nدسته: "+(categoryNames.get(p.category_id)||"عمومی")+
   " | قیمت: "+money(p.price)+
   " | موجودی: "+digits(Number(p.stock_quantity))
  );
  const pages=Math.max(1,Math.ceil(Number(productCount)/pageSize));
  const footer=["","صفحه "+digits(page)+" از "+digits(pages),
   "برای صفحه بعد بنویس: محصولات "+digits(Math.min(page+1,pages)),
   "🌐 خرید و ثبت سفارش: https://ramtak.ir/"].join("\n");
  await sendText(chat,["🛍️ محصولات موجود فروشگاه رام‌تک","",...lines,footer].join("\n\n"));
  await sendProductImages(chat,(products||[]).map((p:any)=>({...p,product_name:p.name})), "🛍️ تصویر محصول");
  return true;
 }
 // Welcome menu actions and product-code prompt. Available before phone linking.
 if(/^(?:ارسال شماره من|اتصال سفارش)$/iu.test(txt)){await sendText(chat,"📱 لطفاً شماره موبایلی را که هنگام ثبت سفارش در سایت وارد کرده‌اید، به‌صورت ۱۱ رقم و با ۰۹ شروع می‌شود، همین‌جا بفرستید.\\nمثال: 09123456789\\nاگر امکان اشتراک‌گذاری مخاطب را دارید، می‌توانید از آن هم استفاده کنید.");return true;}
 if(/^(?:🔎\s*)?(?:ارسال کد کالا|کد کالا|جستجوی کد کالا)$/iu.test(txt)){await sendText(chat,"🔎 لطفاً کد کالای موردنظر را همین‌جا ارسال کنید.\nمثال: RT-CABLE-001\nپس از دریافت کد، نام کالا، قیمت، موجودی و لینک خرید همان محصول برایتان ارسال می‌شود.");return true;}
 if(/^(?:📖\s*)?(?:راهنما|راهنمای خرید|نحوه خرید)$/iu.test(txt)){await sendText(chat,"📖 راهنمای خرید از رام‌تک\n۱) برای دیدن کالاهای موجود، «محصولات» را بفرستید.\n۲) برای پیدا کردن یک کالا، «ارسال کد کالا» را بزنید و کد آن را بفرستید؛ مثال: RT-CABLE-001\n۳) لینک محصول را باز کنید و کالا را به سبد خرید اضافه کنید.\n۴) فرم سفارش را در سایت تکمیل کنید.\n۵) پس از ثبت سفارش، «اتصال به روبیکا» را بزنید تا اطلاعات سفارش و پرداخت برایتان ارسال شود.\n۶) پس از واریز، «اطلاعات پرداخت» را بفرستید و رسید را در همین گفتگو ارسال کنید.\n🌐 فروشگاه: https://ramtak.ir/");return true;}
 if(/^(?:🛍️\s*)?(?:مشاهده محصولات|همه محصولات)$/iu.test(txt)){await sendText(chat,"برای نمایش فهرست کامل کالاهای موجود، عبارت «محصولات» را بفرستید.");return true;}
 // Product selection in Rubika: confirm the item and send its direct store page.
 const directSku=txt.match(/^([A-Za-z]{2,}[A-Za-z0-9]*-[A-Za-z0-9-]+)$/iu);
 const orderBySku=txt.match(/^(?:سفارش|خرید|انتخاب)\s+([A-Za-z0-9-]+)$/iu)|| (directSku?directSku:null);
 if(orderBySku){
  const sku=orderBySku[1].toUpperCase();
  const {data:product,error:productError}=await db.from("products")
   .select("id,name,sku,price,stock_quantity,category_id,image_url")
   .eq("sku",sku).eq("is_active",true).gt("stock_quantity",0).maybeSingle();
  if(productError)throw productError;
  if(!product){
   await sendText(chat,"❌ این کد کالا پیدا نشد یا موجودی آن به پایان رسیده است. برای دیدن فهرست به‌روز، بنویسید: محصولات");
   return true;
  }
  const productUrl="https://ramtak.ir/?product="+encodeURIComponent(product.id);
  await sendText(chat,[
   "✅ محصول انتخابی شما در رام‌تک:",
   product.name,
   "کد کالا: "+product.sku,
   "قیمت: "+money(product.price),
   "موجودی ثبت‌شده: "+digits(Number(product.stock_quantity)),
   "",
   "برای ثبت سفارش:",
   "۱) صفحه محصول را از لینک زیر باز کنید و آن را به سبد خرید اضافه کنید.",
   "۲) سبد خرید را باز کنید و «ادامه و ثبت سفارش» را بزنید.",
   "۳) نام، شماره موبایل، شهر، نشانی و روش ارسال را وارد کنید.",
   "۴) پس از ثبت درخواست، دکمه اتصال به ربات روبیکا را بزنید تا اطلاعات سفارش و پرداخت برایتان ارسال شود.",
   "",
   "🔗 صفحه همین محصول:",
   productUrl,
   "",
   "🌐 فروشگاه رام‌تک: https://ramtak.ir/"
  ].join("\n"));
  await sendProductImages(chat,[{...product,product_name:product.name}], "🛍️ تصویر کالای انتخابی");
  return true;
 }
 if(/^(?:سفارش|خرید|راهنمای خرید)$/iu.test(txt)){
  await sendText(chat,"🛍️ راهنمای سفارش رام‌تک\nبرای انتخاب کالا، ابتدا «محصولات» را بفرستید. سپس کد کالا را به این شکل ارسال کنید:\nسفارش RT-CABLE-001\n\nربات صفحه همان کالا را می‌فرستد. کالا را به سبد خرید اضافه کنید و فرم ثبت سفارش سایت را کامل کنید. پس از ثبت سفارش، لینک اتصال روبیکا را بزنید تا مشخصات سفارش و اطلاعات پرداخت برایتان ارسال شود.\n\nقیمت‌ها مطابق قیمت فعلی سایت هستند و هنگام ثبت سفارش دوباره بررسی می‌شوند.\n🌐 https://ramtak.ir/");
  return true;
 }
 // Handle RAM TECH one-time order links sent by the shared Rubika bot.
 const startCommandParts=txt.trim().split(" ");
 const startCommand=startCommandParts[0]||"";
 if(startCommand==="/start"||startCommand.startsWith("/start@")){
  const startCode=startCommandParts[1]||"";
  if(!startCode){if(await sendLatestPendingOrderForChat(db,chat))return true;await askCustomerPhone(chat);return true;}
  if(!/^[a-f0-9]{64}$/i.test(startCode)){await sendText(chat,"این لینک اتصال معتبر نیست. لطفاً از داخل سفارش سایت، لینک اختصاصی جدید دریافت کنید.");return true;}
  const base=Deno.env.get("SUPABASE_URL");
  if(!base)throw new Error("Supabase URL missing");
  const linkResponse=await fetch(base.replace(/\/$/,"")+"/functions/v1/rubika-store-bridge",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:startCode,chat_id:chat})});
  const linkData=await linkResponse.json();
  if(!linkResponse.ok||!linkData?.success||!linkData?.message){await sendText(chat,linkData?.message||"اتصال سفارش انجام نشد. لطفاً لینک را از سایت دوباره دریافت کنید.");return true;}
  await sendText(chat,linkData.message);
  if(linkData.order_number){const {data:linkedOrder}=await db.from("orders").select("id").eq("order_number",linkData.order_number).maybeSingle();if(linkedOrder){const {data:linkedItems}=await db.from("order_items").select("product_id,product_name,sku,unit_price,quantity,line_total").eq("order_id",linkedOrder.id);const linkedWithImages=await addProductImages(db,linkedItems||[]);await sendProductImages(chat,linkedWithImages,"📦 تصویر کالای سفارش");}}
  return true;
 }
 // Accept both Rubika native contact sharing and a phone number typed as plain text.
 const nativePhone=normalizePhone(m?.contact_message?.phone_number??m?.contact_message?.phone??m?.contact?.phone_number??m?.phone_number??m?.contact_message?.phoneNumber);
 const typedPhone=normalizePhone(txt);
 const isTypedPhone=/^09\d{9}$/.test(typedPhone);
 const sharedPhone=nativePhone || (isTypedPhone ? typedPhone : "");
 const buttonId=String(m?.aux_data?.button_id??"");
 if(sharedPhone && (isTypedPhone || buttonId==="ramtech_share_phone" || m?.contact_message || m?.contact)){
  console.log("RAMTECH_PHONE_INPUT",JSON.stringify({source:isTypedPhone?"text":"contact",length:sharedPhone.length}));
  const variants=[sharedPhone];
  if(sharedPhone.startsWith("0")&&sharedPhone.length===11){variants.push("98"+sharedPhone.slice(1),"+98"+sharedPhone.slice(1),"0098"+sharedPhone.slice(1));}
  const {data:matchedCustomers,error:matchError}=await db.from("customers").select("id,full_name,phone,province,city,address,rubika_chat_id").in("phone",variants).limit(50);
  if(matchError)throw matchError;
  const matchingCustomers=(matchedCustomers||[]).filter((c:any)=>normalizePhone(c.phone)===sharedPhone);
  if(!matchingCustomers.length){await sendText(chat,"❌ با این شماره موبایل، حساب مشتری در فروشگاه رام‌تک پیدا نشد. لطفاً با همان شماره‌ای که هنگام ثبت سفارش در سایت وارد کرده‌اید، دوباره تلاش کنید.");return true;}
  // A customer may have duplicate rows for the same normalized phone. Search all
  // matching customer IDs together so an older duplicate cannot hide a newer order.
  const customerIds=matchingCustomers.map((c:any)=>c.id);
  // Match orders both through customer IDs and their own stored phone field.
  // Legacy checkout rows may contain a normalized phone while duplicate customer
  // profiles contain a different country-code format.
  const {data:ordersByCustomer,error:customerOrdersError}=await db.from("orders").select("*").in("customer_id",customerIds).eq("status","pending").eq("payment_status","unpaid").order("created_at",{ascending:false}).limit(20);
  if(customerOrdersError)throw customerOrdersError;
  const {data:ordersByPhone,error:phoneOrdersError}=await db.from("orders").select("*").in("customer_phone",variants).eq("status","pending").eq("payment_status","unpaid").order("created_at",{ascending:false}).limit(20);
  if(phoneOrdersError)throw phoneOrdersError;
  const orderCandidates=[...(ordersByCustomer||[]),...(ordersByPhone||[])];
  const uniqueOrders=new Map(orderCandidates.map((o:any)=>[o.id,o]));
  const order=[...uniqueOrders.values()].sort((a:any,b:any)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime())[0]||null;
  const customerMatch=order?matchingCustomers.find((c:any)=>c.id===order.customer_id)||matchingCustomers[0]:matchingCustomers[0];
  const firstRubikaLink=!customerMatch.rubika_chat_id||customerMatch.rubika_chat_id!==chat;
  if(!order){await sendText(chat,"برای این شماره، سفارش پرداخت‌نشده‌ای پیدا نشد. اگر تازه سفارش ثبت کرده‌اید، چند لحظه بعد دوباره شماره را ارسال کنید.");return true;}
  const {error:releaseError}=await db.from("customers").update({rubika_chat_id:null}).eq("rubika_chat_id",chat).neq("id",customerMatch.id);if(releaseError)throw releaseError;
  const {error:linkError}=await db.from("customers").update({rubika_chat_id:chat,rubika_active_order_id:order.id}).eq("id",customerMatch.id);if(linkError)throw linkError;
  const {error:sessionError}=await db.from("rubika_receipt_sessions").upsert({chat_id:chat,order_id:order.id,expires_at:new Date(Date.now()+24*60*60*1000).toISOString(),created_at:new Date().toISOString()},{onConflict:"chat_id"});if(sessionError)throw sessionError;
  const [{data:items,error:itemsError},{data:pay,error:payError}]=await Promise.all([
   db.from("order_items").select("product_id,product_name,sku,unit_price,quantity,line_total").eq("order_id",order.id),
   db.from("store_payment_settings").select("bank_name,card_owner,card_number,payment_instructions").eq("singleton",true).maybeSingle()
  ]);
  if(itemsError)throw itemsError;if(payError)throw payError;
  const itemsWithImages=await addProductImages(db,items||[]);
  const lines=(itemsWithImages||[]).map((it:any,i:number)=>(i+1)+") "+it.product_name+(it.sku?" ("+it.sku+")":"")+"\nتعداد: "+digits(Number(it.quantity))+" | قیمت واحد: "+money(it.unit_price)+" | جمع: "+money(it.line_total)).join("\n\n");
  const ship=order.shipping_method==="tipax"?"تیپاکس":"پست";
  await sendText(chat,["🛒 فروشگاه رام‌تک | کامپیوتر محمدی","✅ شماره موبایل شما تأیید و سفارش پیدا شد.","شماره سفارش: "+digits(Number(order.order_number)),"نام مشتری: "+(customerMatch.full_name||order.customer_name||"ثبت نشده"),"","📦 اقلام سفارش:",lines||"جزئیات کالا ثبت نشده است.","","جمع کالاها: "+money(order.subtotal),"تخفیف: "+money(order.discount),"هزینه ارسال ("+ship+"): "+money(order.shipping_fee),"مبلغ نهایی: "+money(order.total),"","💳 اطلاعات واریز:","بانک: "+(pay?.bank_name||"ثبت نشده"),"صاحب کارت: "+(pay?.card_owner||"ثبت نشده"),"شماره کارت: "+(pay?.card_number||"ثبت نشده"),"",""+(pay?.payment_instructions||"لطفاً مبلغ نهایی را واریز کنید و تصویر یا فایل رسید را همین‌جا ارسال کنید."),"","📸 پس از واریز، عکس یا فایل رسید را در همین گفتگو بفرستید. پس از بررسی فروشگاه، پرداخت تأیید و فاکتور PDF ارسال می‌شود."].join("\n"));
  await sendProductImages(chat,itemsWithImages,"📦 تصویر کالای سفارش");
  if(firstRubikaLink)await sendFirstLinkGuide(chat);
  return true;
 }
 const {data:settings}=await db.from("store_payment_settings").select("seller_rubika_chat_id").eq("singleton",true).maybeSingle();
 const seller=String(settings?.seller_rubika_chat_id??"");
 const isSeller=!!seller&&chat===seller;
 if(isSeller){
  const retryMatch=txt.match(/^ارسال\s+رسید\s+([0-9۰-۹٠-٩]+)$/u);
  if(retryMatch){
   const n=Number(retryMatch[1].replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
   const {data:order,error:orderErr}=await db.from("orders").select("id,order_number,total,payment_status").eq("order_number",n).maybeSingle();
   if(orderErr)throw orderErr;
   if(!order){await sendText(chat,"سفارش پیدا نشد.");return true;}
   const {data:receipt,error:receiptErr}=await db.from("rubika_payment_receipts").select("file_id,file_name,media_type,status").eq("order_id",order.id).limit(1).maybeSingle();
   if(receiptErr)throw receiptErr;
   if(!receipt?.file_id){await sendText(chat,"فایل رسید ذخیره‌شده برای این سفارش پیدا نشد.");return true;}
   const cap="🧾 رسید پرداخت رام‌تک\nشماره سفارش: "+digits(Number(order.order_number))+"\nمبلغ سفارش: "+money(order.total)+"\nوضعیت پرداخت: "+(order.payment_status==="paid"?"تأییدشده":"در انتظار بررسی");
   const isImage=String(receipt.media_type||"").toLowerCase().includes("image")||/\.(jpe?g|png|webp)$/i.test(String(receipt.file_name||""));
   const storedPath=await forwardReceipt(db,order.id,chat,String(receipt.file_id),isImage?"Image":"File",String(receipt.file_name||"payment-receipt"),cap);
   if(storedPath){const {error:pathErr}=await db.from("rubika_payment_receipts").update({storage_path:storedPath}).eq("order_id",order.id).eq("file_id",receipt.file_id);if(pathErr)console.error("RAMTECH_RETRY_PATH_SAVE_FAILED",pathErr.message);}
   await sendText(chat,"✅ ارسال مجدد فایل رسید سفارش "+digits(n)+" انجام شد. وضعیت پرداخت همچنان "+(order.payment_status==="paid"?"تأییدشده":"در انتظار بررسی")+" است.");
   return true;
  }
 }
 const {data:customer}=await db.from("customers").select("id,full_name,phone,rubika_chat_id,rubika_active_order_id,province,city,address").eq("rubika_chat_id",chat).maybeSingle();
 const testInvoiceMatch=txt.match(/^(?:پیش‌فاکتور|پیش فاکتور)\s*[:#-]?\s*([0-9۰-۹٠-٩]+)$/u);
 if(isSeller&&testInvoiceMatch){
  const n=Number(testInvoiceMatch[1].replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
  const {data:order,error:orderError}=await db.from("orders").select("*").eq("order_number",n).maybeSingle();
  if(orderError)throw orderError;
  if(!order){await sendText(chat,"سفارش پیدا نشد.");return true;}
  if(order.payment_status==="paid"){await sendText(chat,"این سفارش پرداخت‌شده است؛ برای ارسال نسخه عادی از پنل مدیریت استفاده کنید.");return true;}
  if(order.payment_status!=="unpaid"||order.status!=="pending"){await sendText(chat,"این سفارش در وضعیت مناسب برای پیش‌فاکتور آزمایشی نیست.");return true;}
  const [{data:customer,error:customerError},{data:items,error:itemsError},{data:receipt,error:receiptError}]=await Promise.all([
   db.from("customers").select("*").eq("id",order.customer_id).maybeSingle(),
   db.from("order_items").select("product_id,product_name,sku,unit_price,quantity,line_total").eq("order_id",order.id),
   db.from("rubika_payment_receipts").select("customer_chat_id").eq("order_id",order.id).order("received_at",{ascending:false}).limit(1).maybeSingle()
  ]);
  if(customerError)throw customerError;if(itemsError)throw itemsError;if(receiptError)throw receiptError;
  if(!customer||!items?.length)throw new Error("test invoice data missing");
  const itemsWithImages=await addProductImages(db,items);
  const customerChat=String(customer.rubika_chat_id||receipt?.customer_chat_id||"");
  if(!customerChat){await sendText(chat,"گفت‌وگوی روبیکای مشتری برای این سفارش پیدا نشد؛ فاکتور برای مشتری ارسال نشد.");return true;}
  const customerPdf=await invoicePdf(order,customer,itemsWithImages,"customer",true);
  await sendUploaded(customerChat,customerPdf,"ramtech-proforma-"+n+"-customer.pdf","🧾 پیش‌فاکتور آزمایشی رام‌تک | سفارش "+n+" | پرداخت تأیید نشده");
  const sellerPdf=await invoicePdf(order,customer,itemsWithImages,"seller",true);
  await sendUploaded(chat,sellerPdf,"ramtech-proforma-"+n+"-store.pdf","🧾 نسخه فروشگاه | پیش‌فاکتور آزمایشی سفارش "+n);
  await sendProductImages(customerChat,itemsWithImages,"📦 تصویر کالای پیش‌فاکتور");
  await sendProductImages(chat,itemsWithImages,"📦 تصویر کالای پیش‌فاکتور");
  await sendText(chat,"✅ پیش‌فاکتور آزمایشی سفارش "+n+" برای مشتری و فروشگاه ارسال شد. وضعیت سفارش همچنان پرداخت‌نشده است.");
  await sendText(customerChat,"📄 پیش‌فاکتور آزمایشی سفارش شما ارسال شد. این سند تأیید پرداخت یا فاکتور نهایی نیست.");
  console.log("RAMTECH_TEST_PROFORMA_SENT",JSON.stringify({order_number:n,customer_sent:true,seller_sent:true,payment_status:order.payment_status}));
  return true;
 }
 const cmd=txt.match(/^(?:(?:رام‌تک)\s+)?(?:تایید(?: پرداخت)?|تأیید(?: پرداخت)?|پرداخت تایید|پرداخت تأیید|پرداخت|فاکتور)\s*[:#-]?\s*([0-9۰-۹٠-٩]+)$/u);
 if(isSeller&&cmd){
  await sendText(chat,"برای امنیت پرداخت، تأیید پرداخت و ارسال مجدد فاکتور فعلاً فقط از پنل مدیریت سایت انجام می‌شود. لطفاً از پنل مدیریت استفاده کنید.");
  return true;
  const n=Number(txt.match(/[0-9۰-۹٠-٩]+/)?.[0]?.replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
  const {data:order,error}=await db.from("orders").select("*").eq("order_number",n).maybeSingle();
  if(error)throw error;
  if(!order)return false;
  const resend=/(?:^|\s)فاکتور\s*[0-9۰-۹٠-٩]+$/u.test(txt);
  if(!resend){
   const {error:upErr}=await db.from("orders").update({payment_status:"paid",status:"confirmed",payment_confirmed_at:new Date().toISOString(),payment_confirmed_by:"rubika_seller",updated_at:new Date().toISOString()}).eq("id",order.id);
   if(upErr)throw upErr;
   await db.from("rubika_payment_receipts").update({status:"approved",reviewed_at:new Date().toISOString(),reviewed_by:"rubika_seller"}).eq("order_id",order.id).eq("status","received");
  } else if(order.payment_status!=="paid"){await sendText(chat,"این سفارش هنوز پرداخت تأییدشده ندارد؛ ابتدا بنویسید: تأیید پرداخت "+n);return true;}
  const [{data:c},{data:items}]=await Promise.all([
   db.from("customers").select("*").eq("id",order.customer_id).maybeSingle(),
   db.from("order_items").select("*").eq("order_id",order.id)
  ]);
  if(!c||!items)throw new Error("invoice data missing");
  const itemsWithImages=await addProductImages(db,items);
  const customerChat=String(c.rubika_chat_id||"");
  let customerSent=false;
  if(customerChat&&(!order.invoice_customer_sent_at||resend)){
   const pdf=await invoicePdf(order,c,itemsWithImages,"customer");
   await sendUploaded(customerChat,pdf,`ramtech-invoice-${n}-customer.pdf`,`🧾 فاکتور خرید رام‌تک | سفارش شماره ${n}`);
   await sendProductImages(customerChat,itemsWithImages,"📦 تصویر کالای فاکتور");
   await db.from("orders").update({invoice_customer_sent_at:new Date().toISOString()}).eq("id",order.id);customerSent=true;
  }
  if(!order.invoice_seller_sent_at||resend){
   const pdf=await invoicePdf(order,c,itemsWithImages,"seller");
   await sendUploaded(chat,pdf,`ramtech-invoice-${n}-store.pdf`,`🧾 نسخه فروشگاه رام‌تک | سفارش شماره ${n}`);
   await sendProductImages(chat,itemsWithImages,"📦 تصویر کالای فاکتور");
   await db.from("orders").update({invoice_seller_sent_at:new Date().toISOString()}).eq("id",order.id);
  }
  await sendText(chat,"✅ پرداخت سفارش "+n+" تأیید شد.\nفاکتور مشتری: "+(customerSent?"ارسال شد":customerChat?"قبلاً ارسال شده":"حساب روبیکای مشتری متصل نیست")+"\nنسخه فروشگاه ارسال شد.");
  if(customerChat)await sendText(customerChat,"✅ پرداخت سفارش شما تأیید شد. فاکتور خرید در پیام بعدی ارسال شده است. 🌹");
  return true;
 }
 if(!customer){await askCustomerPhone(chat);return true;}
 if(customer){
  const file=m?.file??m?.document??m?.photo??m?.attachment??null;
  if(file?.file_id){
   const {data:session}=await db.from("rubika_receipt_sessions").select("order_id").eq("chat_id",chat).gt("expires_at",new Date().toISOString()).maybeSingle();
   if(!session)return false;
   const {data:order}=await db.from("orders").select("id,order_number,total,payment_status").eq("id",session.order_id).eq("customer_id",customer.id).eq("status","pending").eq("payment_status","unpaid").maybeSingle();
   if(!order){await sendText(chat,"سفارش فعال و پرداخت‌نشده‌ای برای ثبت رسید پیدا نشد. اگر چند سفارش دارید، لینک اختصاصی همان سفارش را دوباره باز کنید.");return true;}
   const fileId=String(file.file_id),fileName=String(file.file_name??file.name??"رسید پرداخت");
   const media=String(file.type??m.type??"file");
   const {error}=await db.from("rubika_payment_receipts").upsert({order_id:order.id,customer_chat_id:chat,file_id:fileId,file_name:fileName,media_type:media,message_id:String(m.message_id??"")||null},{onConflict:"customer_chat_id,message_id",ignoreDuplicates:true});
   if(error)throw error;
   const receiptCaption="🧾 رسید پرداخت رام‌تک\nشماره سفارش: "+digits(Number(order.order_number))+"\nنام مشتری: "+(customer.full_name||"ثبت نشده")+"\nمبلغ: "+money(order.total)+"\n\nلطفاً گردش حساب را بررسی کنید. برای تأیید و ارسال فاکتور بنویسید: پرداخت "+digits(Number(order.order_number));
   if(!seller)throw new Error("seller chat not configured");
   await sendText(seller,receiptCaption);
   const {data:receiptItems}=await db.from("order_items").select("product_id,product_name,sku,unit_price,quantity,line_total").eq("order_id",order.id);
   const receiptItemsWithImages=await addProductImages(db,receiptItems||[]);
   await sendProductImages(seller,receiptItemsWithImages,"📦 تصویر کالای سفارش رسیدشده");
   const isImage=media.toLowerCase().includes("image")||/\.(jpe?g|png|webp)$/i.test(fileName);
   try {
     const storedPath=await forwardReceipt(db,order.id,seller,fileId,isImage?"Image":"File",fileName,receiptCaption);
     if(storedPath){
       const {error:savePathError}=await db.from("rubika_payment_receipts").update({storage_path:storedPath}).eq("order_id",order.id).eq("file_id",fileId);
       if(savePathError)console.error("RAM TECH receipt path update failed",savePathError.message);
     }
   } catch (forwardError) {
     console.error("RAM TECH receipt file forwarding failed",forwardError instanceof Error?forwardError.message:"unknown");
     await sendText(seller,"⚠️ اطلاعات رسید سفارش "+digits(Number(order.order_number))+" دریافت شد، اما فایل پیوست منتقل نشد. لطفاً از مشتری بخواهید رسید را دوباره ارسال کند.");
   }
   await sendText(chat,"✅ رسید شما برای سفارش شماره "+digits(Number(order.order_number))+" دریافت و برای فروشگاه رام‌تک ثبت شد. پس از بررسی و تأیید واریز، فاکتور PDF همین سفارش در همین گفتگو ارسال می‌شود.");
   await sendProductImages(chat,receiptItemsWithImages,"📦 تصویر کالای سفارش شما");
   return true;
  }
  if(txt==="پرداخت"||txt==="اطلاعات پرداخت"){
   const {data:order}=await db.from("orders").select("id,order_number,total,subtotal,shipping_fee,payment_status").eq("customer_id",customer.id).eq("status","pending").eq("payment_status","unpaid").order("created_at",{ascending:false}).limit(1).maybeSingle();
    if(order){await db.from("rubika_receipt_sessions").upsert({chat_id:chat,order_id:order.id,expires_at:new Date(Date.now()+24*60*60*1000).toISOString(),created_at:new Date().toISOString()},{onConflict:"chat_id"});await sendText(chat,"🛒 رام‌تک | سفارش "+digits(Number(order.order_number))+"\nمبلغ کالاها: "+money(order.subtotal)+"\nهزینه ارسال: "+money(order.shipping_fee)+"\nمبلغ نهایی: "+money(order.total)+"\n\nپس از واریز، عکس یا فایل رسید را همین‌جا ارسال کنید.");}
   else await sendText(chat,"سفارش پرداخت‌نشده‌ای پیدا نشد.");
   return true;
  }
 }
 await sendText(chat,"سلام! 👋 به فروشگاه رام‌تک خوش آمدید.\nبرای دیدن کالاها بنویسید: محصولات\nبرای سفارش یک کالا بنویسید: سفارش RT-CABLE-001\nبرای راهنمای خرید بنویسید: سفارش\nبرای پیگیری پرداخت، کلمه «پرداخت» را بفرستید. برای ارسال رسید هم عکس یا فایل آن را همین‌جا ارسال کنید.");
 return true;
}

const digits = (n: number) => new Intl.NumberFormat("fa-IR").format(n);
const money = (n: unknown) => digits(Number(n || 0)) + " تومان";
async function sendLatestPendingOrderForChat(db:any,chatId:string):Promise<boolean>{
  const {data:linkedCustomer,error:customerError}=await db.from("customers")
    .select("id,full_name,phone,rubika_chat_id").eq("rubika_chat_id",chatId).maybeSingle();
  if(customerError)throw customerError;
  if(!linkedCustomer)return false;
  let order:any=null;
  const {data:byCustomer,error:orderError}=await db.from("orders").select("*")
    .eq("customer_id",linkedCustomer.id).eq("status","pending").eq("payment_status","unpaid")
    .order("created_at",{ascending:false}).limit(1).maybeSingle();
  if(orderError)throw orderError;
  order=byCustomer;
  if(!order&&linkedCustomer.phone){
    const phone=normalizePhone(linkedCustomer.phone);
    const variants=[phone,phone.startsWith("0")?"98"+phone.slice(1):phone];
    const {data:byPhone,error:phoneError}=await db.from("orders").select("*")
      .in("customer_phone",variants).eq("status","pending").eq("payment_status","unpaid")
      .order("created_at",{ascending:false}).limit(1).maybeSingle();
    if(phoneError)throw phoneError;
    order=byPhone;
  }
  if(!order)return false;
  const {error:sessionError}=await db.from("rubika_receipt_sessions").upsert({
    chat_id:chatId,order_id:order.id,
    expires_at:new Date(Date.now()+24*60*60*1000).toISOString(),
    created_at:new Date().toISOString()
  },{onConflict:"chat_id"});
  if(sessionError)throw sessionError;
  const [{data:items,error:itemsError},{data:pay,error:payError}]=await Promise.all([
    db.from("order_items").select("product_id,product_name,sku,unit_price,quantity,line_total").eq("order_id",order.id),
    db.from("store_payment_settings").select("bank_name,card_owner,card_number,payment_instructions").eq("singleton",true).maybeSingle()
  ]);
  if(itemsError)throw itemsError;if(payError)throw payError;
  const rows=await addProductImages(db,items||[]);
  const productLines=rows.map((it:any,i:number)=>(i+1)+") "+it.product_name+(it.sku?" ("+it.sku+")":"")+
    "\nتعداد: "+digits(Number(it.quantity))+" | قیمت واحد: "+money(it.unit_price)+" | جمع: "+money(it.line_total)).join("\n\n");
  const method=order.shipping_method==="tipax"?"تیپاکس":"پست";
  const message=[
    "🛒 فروشگاه رام‌تک | کامپیوتر محمدی",
    "✅ سفارش پرداخت‌نشده شما پیدا شد.",
    "شماره سفارش: "+digits(Number(order.order_number)),
    "نام مشتری: "+(linkedCustomer.full_name||order.customer_name||"ثبت نشده"),
    "",
    "📦 اقلام سفارش:",
    productLines||"جزئیات کالا ثبت نشده است.",
    "",
    "جمع کالاها: "+money(order.subtotal),
    "تخفیف: "+money(order.discount),
    "هزینه ارسال ("+method+"): "+money(order.shipping_fee),
    "مبلغ نهایی: "+money(order.total),
    "",
    "💳 اطلاعات واریز:",
    "بانک: "+(pay?.bank_name||"ثبت نشده"),
    "صاحب کارت: "+(pay?.card_owner||"ثبت نشده"),
    "شماره کارت: "+(pay?.card_number||"ثبت نشده"),
    "",
    pay?.payment_instructions||"لطفاً مبلغ نهایی را واریز کنید و تصویر یا فایل رسید را همین‌جا ارسال کنید.",
    "",
    "📸 پس از پرداخت، تصویر رسید را همین‌جا بفرستید. پس از بررسی و تأیید مدیر فروشگاه، فاکتور PDF برای شما ارسال می‌شود."
  ].join("\n");
  await sendText(chatId,message);
  await sendProductImages(chatId,rows,"📦 تصویر کالای سفارش");
  console.log("RAMTECH_PENDING_ORDER_AUTO_SENT",JSON.stringify({order_number:order.order_number,chat_id_suffix:chatId.slice(-6)}));
  return true;
}
function normalizePhone(value: unknown) {
  let n = String(value ?? "").replace(/[^0-9۰-۹٠-٩]/g, "")
    .replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  if (n.startsWith("0098")) n = "0" + n.slice(4);
  else if (n.startsWith("98") && n.length === 12) n = "0" + n.slice(2);
  return n;
}
async function hashCode(code: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}
async function registerSecureRubikaWebhook(db:any){
 const url=Deno.env.get("SUPABASE_URL");
 if(!url)throw new Error("Supabase URL missing");
 const bytes=crypto.getRandomValues(new Uint8Array(32));
 const secret=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
 const secretHash=await hashCode(secret);
 const baseUrl=url.endsWith("/")?url.slice(0,-1):url;
 const endpointUrl=baseUrl+"/functions/v1/rubika-store-bridge?hook="+encodeURIComponent(secret);
 const endpointTypes=["ReceiveUpdate","ReceiveInlineMessage"];
 const endpointResults=await Promise.all(endpointTypes.map(async endpointType=>{
  const result=await rubika("updateBotEndpoints",{url:endpointUrl,type:endpointType},{timeoutMs:12000,maxAttempts:1});
  return {type:endpointType,status:result?.status??"OK"};
 }));
 if(!endpointResults.every(x=>x.status==="OK"))throw new Error("Rubika webhook registration incomplete");
 const {error}=await db.from("rubika_webhook_auth").upsert({id:1,secret_hash:secretHash,updated_at:new Date().toISOString()},{onConflict:"id"});
 if(error)throw error;
 return {success:true,endpoints:endpointResults.map(x=>x.type)};
}
async function verifySecureRubikaWebhook(db:any,requestUrl:URL){
 const supplied=requestUrl.searchParams.get("hook")||"";
 if(!/^[a-f0-9]{64}$/i.test(supplied))return false;
 const {data,error}=await db.from("rubika_webhook_auth").select("secret_hash").eq("id",1).maybeSingle();
 if(error||!data?.secret_hash)return false;
 const candidate=await hashCode(supplied);
 if(candidate.length!==data.secret_hash.length)return false;
 let diff=0;
 for(let i=0;i<candidate.length;i++)diff|=candidate.charCodeAt(i)^data.secret_hash.charCodeAt(i);
 return diff===0;
}
Deno.serve(async (req: Request) => {
  console.log("RAMTECH_HTTP_IN", JSON.stringify({method:req.method,path:new URL(req.url).pathname}));
  try {
    const requestUrl = new URL(req.url);
    const requestOrigin=req.headers.get("origin");
    if(requestOrigin&&!allowedOrigins.has(requestOrigin))return new Response(JSON.stringify({success:false,message:"مبدأ درخواست مجاز نیست."}),{status:403,headers});
    if(req.method==="OPTIONS")return new Response("ok",{status:200,headers});
    if (req.method === "HEAD") return new Response(null,{status:200,headers});
    if (req.method !== "POST") return new Response(JSON.stringify({ success:false, message:"درخواست معتبر نیست." }), { status:405, headers });

    if (req.method === "POST" && new URL(req.url).searchParams.get("worker") === "1") {
      const supplied = req.headers.get("x-ramtech-worker-secret") || "";
      const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (!url || !key) throw new Error("Server configuration missing");
      const db = createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
      const {data:authRow,error:authError} = await db.from("rubika_worker_auth").select("secret_hash").eq("id",1).maybeSingle();
      if (authError) throw authError;
      const suppliedHash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(supplied));
      const hashHex = Array.from(new Uint8Array(suppliedHash), b => b.toString(16).padStart(2,"0")).join("");
      if (!authRow?.secret_hash || hashHex !== authRow.secret_hash) return new Response(JSON.stringify({success:false}), {status:401,headers});
      const controlBody = await req.json().catch(()=>({}));
      if (controlBody?.action === "register_rubika_webhook") {
        const result=await registerSecureRubikaWebhook(db);
        console.log("RAMTECH_SECURE_WEBHOOK_REGISTERED",JSON.stringify(result));
        return new Response(JSON.stringify(result),{status:200,headers});
      }
      const {data:state,error:stateError} = await db.from("rubika_poll_state").select("next_offset_id").eq("id",1).maybeSingle();
      if (stateError) throw stateError;
      const requestBody:any = {limit:20};
      if (state?.next_offset_id) requestBody.offset_id = state.next_offset_id;
      const result = await rubika("getUpdates", requestBody);
      const updates = result?.data?.updates ?? result?.updates ?? [];
      let handledCount = 0;
      for (const update of updates) {
         try {
           await handleRamtechWebhook(db, update);
           handledCount++;
         } catch (updateError) {
           const root = update?.data ?? update;
           const u = root?.update ?? root;
           const msg = u?.new_message ?? u?.message ?? u?.inline_message ?? u?.updated_message ?? root?.new_message ?? root?.message ?? null;
           const rawChat = u?.chat_id ?? msg?.chat_id ?? root?.chat_id ?? "";
           const chatId = typeof rawChat === "string" ? rawChat : "";
           const errorText = updateError instanceof Error ? updateError.message : String(updateError);
           console.error("RAMTECH_UPDATE_FAILED", JSON.stringify({
             type: u?.type ?? root?.type ?? "unknown",
             hasMessage: !!msg,
             messageId: String(msg?.message_id ?? "").slice(0, 40),
             chatIdValidShape: /^b0[A-Za-z0-9]{20,}$/.test(chatId),
             chatIdLength: chatId.length,
             error: errorText.slice(0, 500)
           }));
           // An invalid destination cannot be delivered by Rubika. Quarantine this update
           // by advancing the poll cursor, while keeping all transient errors retryable.
           if (!errorText.includes('INVALID_INPUT') && !errorText.includes('TOO_REQUESTS')) throw updateError;
         }
       }
      const nextOffset = result?.data?.next_offset_id ?? result?.next_offset_id ?? null;
      if (nextOffset) {
        const {error:saveError} = await db.from("rubika_poll_state").upsert({id:1,next_offset_id:String(nextOffset),updated_at:new Date().toISOString()});
        if (saveError) throw saveError;
      }

      // Deliver queued stock/restock alerts to the configured store owner chat.
      const [{data:notifySettings,error:notifySettingsError},{data:pendingNotices,error:pendingNoticesError}] = await Promise.all([
        db.from("store_payment_settings").select("seller_rubika_chat_id").eq("singleton",true).maybeSingle(),
        db.from("ramtech_admin_notification_queue")
          .select("id,event_type,product_id,restock_request_id,attempts,products(name,sku),product_restock_requests(customer_phone)")
          .is("sent_at",null).lt("attempts",5).order("created_at",{ascending:true}).limit(10)
      ]);
      if(notifySettingsError) throw notifySettingsError;
      if(pendingNoticesError) throw pendingNoticesError;
      const sellerChat=String(notifySettings?.seller_rubika_chat_id||"");
      let noticesSent=0;
      if(sellerChat){
        for(const notice of (pendingNotices||[])){
          try{
            const productName=String(notice.products?.name||"کالای فروشگاه");
            const sku=String(notice.products?.sku||"");
            const phone=String(notice.product_restock_requests?.customer_phone||"");
            const adminUrl="https://ramtak.ir/admin.html";
            const message=notice.event_type==="restock_requested"
              ? ["🔔 درخواست جدید اطلاع از موجودی رام‌تک","کالا: "+productName,sku?"کد کالا: "+sku:"",phone?"شماره مشتری: "+phone:"","درخواست در پنل مدیریت قابل پیگیری است:",adminUrl].filter(Boolean).join("\\n")
              : ["📦 موجودی کالا در رام‌تک افزایش یافت","کالا: "+productName,sku?"کد کالا: "+sku:"",phone?"مشتری منتظر: "+phone:"","لطفاً موجودی و درخواست‌های ثبت‌شده را بررسی کنید:",adminUrl].filter(Boolean).join("\\n");
            await sendText(sellerChat,message);
            const {error:markError}=await db.from("ramtech_admin_notification_queue").update({sent_at:new Date().toISOString(),last_error:null}).eq("id",notice.id).is("sent_at",null);
            if(markError) throw markError;
            noticesSent++;
          }catch(noticeError){
            const attempts=Number(notice.attempts||0)+1;
            const errorText=(noticeError instanceof Error?noticeError.message:String(noticeError)).slice(0,500);
            const {error:saveNoticeError}=await db.from("ramtech_admin_notification_queue").update({attempts,last_error:errorText}).eq("id",notice.id).is("sent_at",null);
            if(saveNoticeError) console.error("RAMTECH_NOTICE_RETRY_SAVE_FAILED",saveNoticeError.message);
            console.error("RAMTECH_ADMIN_NOTICE_FAILED",JSON.stringify({id:notice.id,attempts,error:errorText}));
          }
        }
      }
      const {data:customerNotices,error:customerNoticeError}=await db.from("ramtech_customer_order_notice_queue").select("id,order_id,customer_id,new_status,attempts,orders(order_number,shipping_tracking_code)").is("sent_at",null).lt("attempts",5).order("created_at",{ascending:true}).limit(10);
      if(customerNoticeError) throw customerNoticeError;
      let customerNoticesSent=0;
      for(const notice of (customerNotices||[])){
        try{
          const {data:customer,error:customerError}=await db.from("customers").select("rubika_chat_id,rubika_order_notifications_enabled").eq("id",notice.customer_id).maybeSingle();
          if(customerError) throw customerError;
          if(!customer?.rubika_chat_id||customer.rubika_order_notifications_enabled!==true){
            await db.from("ramtech_customer_order_notice_queue").update({sent_at:new Date().toISOString(),last_error:"Skipped: customer notification preference disabled or Rubika not linked"}).eq("id",notice.id).is("sent_at",null);
            continue;
          }
          const statusNames={"registered":"ثبت سفارش","confirmed":"تأیید سفارش","ready_to_ship":"آماده ارسال","shipped":"ارسال شده","delivered":"تحویل شده","cancelled":"لغو شده"};
          const statusText=statusNames[notice.new_status]||notice.new_status;
          const orderNumber=String(notice.orders?.order_number||"");
          const tracking=String(notice.orders?.shipping_tracking_code||"");
          const trackUrl="https://ramtak.ir/track-order.html";
          const message=["📦 به‌روزرسانی سفارش رام‌تک","شماره سفارش: "+orderNumber,"وضعیت جدید: "+statusText,tracking?"کد رهگیری: "+tracking:"","برای مشاهده جزئیات: "+trackUrl].filter(Boolean).join("\\n");
          await sendText(String(customer.rubika_chat_id),message);
          const {error:markError}=await db.from("ramtech_customer_order_notice_queue").update({sent_at:new Date().toISOString(),last_error:null}).eq("id",notice.id).is("sent_at",null);
          if(markError) throw markError;
          customerNoticesSent++;
        }catch(customerNoticeError){
          const attempts=Number(notice.attempts||0)+1;
          const errorText=(customerNoticeError instanceof Error?customerNoticeError.message:String(customerNoticeError)).slice(0,500);
          const {error:saveError}=await db.from("ramtech_customer_order_notice_queue").update({attempts,last_error:errorText}).eq("id",notice.id).is("sent_at",null);
          if(saveError) console.error("RAMTECH_CUSTOMER_NOTICE_RETRY_SAVE_FAILED",saveError.message);
          console.error("RAMTECH_CUSTOMER_NOTICE_FAILED",JSON.stringify({id:notice.id,attempts,error:errorText}));
        }
      }
      console.log("RAMTECH_POLL_OK", JSON.stringify({received:updates.length,handled:handledCount,hasNextOffset:!!nextOffset,noticesSent,customerNoticesSent}));
      return new Response(JSON.stringify({success:true,received:updates.length,handled:handledCount}), {status:200,headers});
    }
    const body = await req.json();
    if(body?.action==="send_marketing_campaign"){
      const authHeader=req.headers.get("authorization")||"";
      const accessToken=authHeader.replace(/^Bearer\s+/i,"").trim();
      const url=Deno.env.get("SUPABASE_URL");
      const anonKey=Deno.env.get("SUPABASE_ANON_KEY")||Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
      const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if(!url||!anonKey||!serviceKey||!accessToken)return new Response(JSON.stringify({success:false,message:"ورود مدیر برای ارسال کمپین الزامی است."}),{status:401,headers});
      const authClient=createClient(url,anonKey,{auth:{autoRefreshToken:false,persistSession:false}});
      const {data:userData,error:userError}=await authClient.auth.getUser(accessToken);
      if(userError||userData?.user?.email?.toLowerCase()!=="raminmkaleybar1363@gmail.com")return new Response(JSON.stringify({success:false,message:"دسترسی مدیر تأیید نشد."}),{status:403,headers});
      const db=createClient(url,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
      const campaignId=String(body?.campaign_id||"");
      if(!/^[0-9a-f-]{36}$/i.test(campaignId))return new Response(JSON.stringify({success:false,message:"شناسه کمپین معتبر نیست."}),{status:400,headers});
      const {data:campaign,error:campaignError}=await db.from("marketing_campaigns").select("*").eq("id",campaignId).maybeSingle();
      if(campaignError)throw campaignError;
      if(!campaign)return new Response(JSON.stringify({success:false,message:"کمپین پیدا نشد."}),{status:404,headers});
      if(campaign.channel!=="rubika")return new Response(JSON.stringify({success:false,message:"ارسال مستقیم فعلاً فقط برای کانال روبیکا فعال است."}),{status:409,headers});
      if(!["draft","scheduled"].includes(campaign.status))return new Response(JSON.stringify({success:false,message:"این کمپین قبلاً ارسال شده یا لغو شده است."}),{status:409,headers});
      const now=new Date();
      if(campaign.scheduled_at&&new Date(campaign.scheduled_at)>now)return new Response(JSON.stringify({success:false,message:"زمان پیشنهادی ارسال کمپین هنوز نرسیده است."}),{status:409,headers});
      if(campaign.starts_at&&new Date(campaign.starts_at)>now)return new Response(JSON.stringify({success:false,message:"شروع اعتبار کد تخفیف هنوز نرسیده است."}),{status:409,headers});
      if(campaign.ends_at&&new Date(campaign.ends_at)<now)return new Response(JSON.stringify({success:false,message:"اعتبار این کمپین پایان یافته است."}),{status:409,headers});
      const {data:consenting,error:consentError}=await db.from("customers").select("id,full_name,rubika_chat_id,created_at").eq("rubika_marketing_consent",true).not("rubika_chat_id","is",null).limit(1000);
      if(consentError)throw consentError;
      let recipients=consenting||[];
      if(campaign.audience==="new")recipients=recipients.filter((x:any)=>new Date(x.created_at)>=new Date(Date.now()-30*86400000));
      else if(campaign.audience==="loyal"){
        const {data:loyal,error:loyalError}=await db.from("customer_loyalty").select("customer_id").gte("lifetime_points",500);
        if(loyalError)throw loyalError;
        const ids=new Set((loyal||[]).map((x:any)=>String(x.customer_id)));
        recipients=recipients.filter((x:any)=>ids.has(String(x.id)));
      }else if(campaign.audience==="inactive"){
        const {data:recent,error:recentError}=await db.from("orders").select("customer_id").gte("created_at",new Date(Date.now()-90*86400000).toISOString()).not("customer_id","is",null).limit(5000);
        if(recentError)throw recentError;
        const activeIds=new Set((recent||[]).map((x:any)=>String(x.customer_id)));
        recipients=recipients.filter((x:any)=>!activeIds.has(String(x.id)));
      }
      if(!recipients.length)return new Response(JSON.stringify({success:false,message:"هیچ مشتریِ متصل به روبیکا با رضایت فعال برای این گروه مخاطب وجود ندارد. ارسال انجام نشد."}),{status:409,headers});
      if(recipients.length>100)return new Response(JSON.stringify({success:false,message:"تعداد مخاطبان بیش از سقف امن ۱۰۰ نفر در هر ارسال است؛ گروه مخاطب را محدود کنید."}),{status:413,headers});
      const coupon=String(campaign.coupon_code||"").trim();
      const message=[String(campaign.message||"").trim(),coupon?"\n\n🎟️ کد تخفیف شما: "+coupon:"","\n\nبرای لغو پیام‌های تبلیغاتی، در ربات «پیام تخفیف خاموش» را بفرستید."].filter(Boolean).join("");
      if(message.length>3500)return new Response(JSON.stringify({success:false,message:"متن کمپین بیش از حد طولانی است."}),{status:400,headers});
      let sent=0,failed=0;
      for(const customer of recipients){
        try{await sendText(String(customer.rubika_chat_id),message);sent++;}
        catch(sendError){failed++;console.error("RAMTECH_MARKETING_SEND_FAILED",JSON.stringify({campaign_id:campaignId,customer_id:customer.id,error:sendError instanceof Error?sendError.message:String(sendError)}).slice(0,500));}
        await new Promise(resolve=>setTimeout(resolve,250));
      }
      const newStatus=sent>0?"sent":campaign.status;
      const {error:updateError}=await db.from("marketing_campaigns").update({status:newStatus,sent_at:sent>0?new Date().toISOString():null,sent_recipient_count:sent,failed_recipient_count:failed,updated_at:new Date().toISOString()}).eq("id",campaignId);
      if(updateError)throw updateError;
      return new Response(JSON.stringify({success:sent>0,sent,failed,total:recipients.length,message:sent>0?"ارسال کمپین برای مخاطبان دارای رضایت انجام شد.":"ارسال به هیچ مخاطبی موفق نشد."}),{status:sent>0?200:502,headers});
    }
    if(body?.action==="send_paid_invoice"){
      const authHeader=req.headers.get("authorization")||"";
      const accessToken=authHeader.replace(/^Bearer\s+/i,"").trim();
      const url=Deno.env.get("SUPABASE_URL");
      const anonKey=Deno.env.get("SUPABASE_ANON_KEY")||Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
      const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if(!url||!anonKey||!serviceKey||!accessToken)return new Response(JSON.stringify({success:false,message:"ورود مدیر برای ارسال فاکتور الزامی است."}),{status:401,headers});
      const authClient=createClient(url,anonKey,{auth:{autoRefreshToken:false,persistSession:false}});
      const {data:userData,error:userError}=await authClient.auth.getUser(accessToken);
      if(userError||userData?.user?.email?.toLowerCase()!=="raminmkaleybar1363@gmail.com")return new Response(JSON.stringify({success:false,message:"دسترسی مدیر تأیید نشد."}),{status:403,headers});
      const db=createClient(url,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
      const orderId=String(body?.order_id||"");
      if(!/^[0-9a-f-]{36}$/i.test(orderId))return new Response(JSON.stringify({success:false,message:"شناسه سفارش معتبر نیست."}),{status:400,headers});
      const {data:order,error:orderError}=await db.from("orders").select("*").eq("id",orderId).maybeSingle();
      if(orderError)throw orderError;
      if(!order||order.payment_status!=="paid"||order.status!=="confirmed")return new Response(JSON.stringify({success:false,message:"فقط سفارش پرداخت‌شده و تأییدشده فاکتور نهایی می‌گیرد."}),{status:409,headers});
      const [{data:customer,error:customerError},{data:items,error:itemsError},{data:settings,error:settingsError}]=await Promise.all([
        db.from("customers").select("*").eq("id",order.customer_id).maybeSingle(),
        db.from("order_items").select("product_id,product_name,sku,unit_price,quantity,line_total").eq("order_id",order.id),
        db.from("store_payment_settings").select("seller_rubika_chat_id").eq("singleton",true).maybeSingle()
      ]);
      if(customerError)throw customerError;if(itemsError)throw itemsError;if(settingsError)throw settingsError;
      if(!customer||!items?.length)throw new Error("اطلاعات مشتری یا اقلام سفارش برای فاکتور کامل نیست.");
      const customerChat=String(customer.rubika_chat_id||"").trim();
      const sellerChat=String(settings?.seller_rubika_chat_id||"").trim();
      if(!customerChat&&!sellerChat)return new Response(JSON.stringify({success:false,customer_chat_linked:false,seller_chat_connected:false,message:"حساب روبیکای مشتری به سفارش متصل نیست و حساب روبیکای فروشگاه نیز تنظیم نشده است؛ فاکتوری ارسال نشد."}),{status:409,headers});
      const itemsWithImages=await addProductImages(db,items);
      let customerSent=!!order.invoice_customer_sent_at,sellerSent=!!order.invoice_seller_sent_at;
      if(customerChat&&!customerSent){
        const pdf=await invoicePdf(order,customer,itemsWithImages,"customer");
        await sendUploaded(customerChat,pdf,"ramtech-invoice-"+order.order_number+"-customer.pdf","🧾 فاکتور خرید رام‌تک | سفارش شماره "+order.order_number);
        const {error:customerStampError}=await db.from("orders").update({invoice_customer_sent_at:new Date().toISOString()}).eq("id",order.id);
        if(customerStampError)throw customerStampError;
        customerSent=true;
      }
      if(sellerChat&&!sellerSent){
        const pdf=await invoicePdf(order,customer,itemsWithImages,"seller");
        await sendUploaded(sellerChat,pdf,"ramtech-invoice-"+order.order_number+"-store.pdf","🧾 نسخه فروشگاه رام‌تک | سفارش شماره "+order.order_number);
        const {error:sellerStampError}=await db.from("orders").update({invoice_seller_sent_at:new Date().toISOString()}).eq("id",order.id);
        if(sellerStampError)throw sellerStampError;
        sellerSent=true;
      }
      if(customerChat)await sendText(customerChat,"✅ پرداخت سفارش شما تأیید شد. فاکتور خرید PDF در پیام قبلی ارسال شده است. 🌹");
      const message=!customerChat
        ?"پرداخت سفارش تأیید شده است؛ حساب روبیکای مشتری متصل نیست، بنابراین فاکتور مشتری ارسال نشد."+ (sellerSent?" نسخه فروشگاه با موفقیت ارسال شد.":"")
        :(customerSent?"فاکتور مشتری ارسال شد. ":"فاکتور مشتری قبلاً ارسال شده بود. ")+(sellerSent?"نسخه فروشگاه ارسال شد.":"نسخه فروشگاه ارسال نشد.");
      return new Response(JSON.stringify({success:customerSent||sellerSent,customer_sent:customerSent,seller_sent:sellerSent,customer_chat_linked:!!customerChat,seller_chat_connected:!!sellerChat,message}),{status:200,headers});
    }
    if(body?.action==="register_secure_webhook"){
      const authHeader=req.headers.get("authorization")||"";
      const accessToken=authHeader.replace(/^Bearer\s+/i,"").trim();
      const url=Deno.env.get("SUPABASE_URL");
      const anonKey=Deno.env.get("SUPABASE_ANON_KEY")||Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
      const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if(!url||!anonKey||!serviceKey||!accessToken)return new Response(JSON.stringify({success:false,message:"ورود مدیر برای ثبت وب‌هوک امن الزامی است."}),{status:401,headers});
      const authClient=createClient(url,anonKey,{auth:{autoRefreshToken:false,persistSession:false}});
      const {data:userData,error:userError}=await authClient.auth.getUser(accessToken);
      if(userError||userData?.user?.email?.toLowerCase()!=="raminmkaleybar1363@gmail.com")return new Response(JSON.stringify({success:false,message:"دسترسی مدیر تأیید نشد."}),{status:403,headers});
      const db=createClient(url,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
      const result=await registerSecureRubikaWebhook(db);
      return new Response(JSON.stringify(result),{status:200,headers});
    }
    if (body?.action === "rubika_webhook") {
      const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (!url || !key) throw new Error("Server configuration missing");
      const db = createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
      if(!(await verifySecureRubikaWebhook(db,requestUrl)))return new Response(JSON.stringify({success:false,message:"وب‌هوک تأیید نشد."}),{status:401,headers});
      try {
        const handled = await handleRamtechWebhook(db, body.update);
        return new Response(JSON.stringify({success:true,handled}),{status:200,headers});
      } catch (routeError) {
        console.error("RAM TECH webhook handler failed",routeError instanceof Error?routeError.message:JSON.stringify(routeError).slice(0,500));
        // Never let a RAM TECH customer attachment fall through to Jewelry processing.
        const raw = body.update ?? {};
        const update = raw.update ?? raw.data?.update ?? raw;
        const msg = update.new_message ?? update.message ?? update.inline_message ?? update.updated_message ?? raw.new_message ?? null;
        const chat = String(update.chat_id ?? msg?.chat_id ?? "");
        const {data:session}=await db.from("rubika_receipt_sessions").select("order_id").eq("chat_id",chat).gt("expires_at",new Date().toISOString()).maybeSingle();
        if(session) {
          try { await sendText(chat,"⚠️ رسید به رام‌تک رسید، اما انتقال آن با خطا مواجه شد. اطلاعات سفارش شما از بخش جواهر جدا نگه داشته شده است؛ لطفاً چند دقیقه دیگر دوباره ارسال کنید."); } catch {}
          return new Response(JSON.stringify({success:true,handled:true,retry:true}),{status:200,headers});
        }
        return new Response(JSON.stringify({success:false,handled:false}),{status:200,headers});
      }
    }
    // Direct Rubika webhook delivery for the dedicated RAM TECH bot.
    if (body?.update || body?.new_message || body?.message || body?.inline_message || body?.started_bot || body?.data?.update || body?.data?.new_message || body?.data?.message || body?.data?.inline_message || body?.data?.started_bot || body?.type === "NewMessage" || body?.type === "StartedBot" || body?.type === "ReceiveQuery" || body?.data?.type === "NewMessage" || body?.data?.type === "StartedBot" || body?.data?.type === "ReceiveQuery") {
      console.log("RAMTECH_WEBHOOK_RECEIVED", JSON.stringify({keys:Object.keys(body||{}),rootType:body?.type??body?.data?.type??null,updateType:body?.update?.type??body?.data?.update?.type??null,hasInline:!!(body?.inline_message??body?.data?.inline_message),hasNewMessage:!!(body?.update?.new_message??body?.new_message??body?.data?.new_message),hasStarted:!!(body?.started_bot??body?.data?.started_bot)}));
      if (!BOT_TOKEN) throw new Error("Rubika token missing");
      const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (!url || !key) throw new Error("Server configuration missing");
      const db = createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
      if(!(await verifySecureRubikaWebhook(db,requestUrl)))return new Response(JSON.stringify({success:false,message:"وب‌هوک تأیید نشد."}),{status:401,headers});
      try {
        const handled = await handleRamtechWebhook(db, body);
        return new Response(JSON.stringify({success:true,handled}),{status:200,headers});
      } catch (routeError) {
        console.error("RAM TECH direct Rubika webhook failed",routeError instanceof Error?routeError.message:JSON.stringify(routeError).slice(0,500));
        return new Response(JSON.stringify({success:false,handled:false}),{status:200,headers});
      }
    }
    const code = String(body?.code || "").trim();
    const phone = normalizePhone(body?.phone);
    const chatId = String(body?.chat_id || "").trim();
    if (!chatId || chatId.length > 200 || !/^[a-f0-9]{64}$/i.test(code)) {
      return new Response(JSON.stringify({ success:false, message:"اطلاعات اتصال معتبر نیست." }), { status:400, headers });
    }
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) throw new Error("Server configuration missing");
    const db = createClient(url, key, { auth:{ autoRefreshToken:false, persistSession:false } });

    let order: any = null;
    if (/^[a-f0-9]{64}$/i.test(code)) {
      const codeHash = await hashCode(code);
      const { data: claimed, error: claimError } = await db.from("rubika_order_link_codes")
        .update({ used_at:new Date().toISOString() })
        .eq("code_hash", codeHash).is("used_at", null).gt("expires_at", new Date().toISOString())
        .select("order_id").maybeSingle();
      if (claimError) throw claimError;
      let linkedOrderId=claimed?.order_id||null;
      if(!linkedOrderId){
        const {data:usedLink,error:usedLinkError}=await db.from("rubika_order_link_codes").select("order_id,used_at").eq("code_hash",codeHash).maybeSingle();
        if(usedLinkError)throw usedLinkError;
        if(usedLink?.used_at&&usedLink.order_id){
          const {data:alreadyLinked,error:alreadyLinkedError}=await db.from("customers").select("id").eq("rubika_chat_id",chatId).eq("rubika_active_order_id",usedLink.order_id).maybeSingle();
          if(alreadyLinkedError)throw alreadyLinkedError;
          if(alreadyLinked)linkedOrderId=usedLink.order_id;
        }
      }
      if(!linkedOrderId)return new Response(JSON.stringify({success:false,message:"این لینک قبلاً استفاده شده یا اعتبار ۲۰ دقیقه‌ای آن تمام شده است."}),{status:200,headers});
      const { data, error } = await db.from("orders")
        .select("id,order_number,customer_id,customer_name,customer_phone,subtotal,shipping_fee,total,shipping_method,payment_status")
        .eq("id", linkedOrderId).single();
      if (error || !data) throw new Error("Order not found");
      order = data;
    } else {
      return new Response(JSON.stringify({ success:false, message:"اتصال حساب فقط از طریق لینک اختصاصی و یک‌بارمصرف سفارش امکان‌پذیر است." }), { status:400, headers });
    }

    // A Rubika chat can only be linked to one customer row. Release any stale
    // test/previous customer link before assigning this chat to the matched order owner.
    const { error: releaseError } = await db.from("customers")
      .update({ rubika_chat_id:null })
      .eq("rubika_chat_id", chatId)
      .neq("id", order.customer_id);
    if (releaseError) throw new Error("Could not release previous customer chat link");
    const { error: customerError } = await db.from("customers")
      .update({ rubika_chat_id:chatId, rubika_active_order_id:order.id })
      .eq("id", order.customer_id);
    if (customerError) throw new Error("Could not link customer chat");
    await db.from("rubika_receipt_sessions").upsert({chat_id:chatId,order_id:order.id,expires_at:new Date(Date.now()+24*60*60*1000).toISOString(),created_at:new Date().toISOString()},{onConflict:"chat_id"});
    const [{ data: items, error: itemsError }, { data: settings, error: settingsError }] = await Promise.all([
      db.from("order_items").select("product_name,sku,unit_price,quantity,line_total").eq("order_id", order.id),
      db.from("store_payment_settings").select("bank_name,card_owner,card_number,payment_instructions").eq("singleton", true).maybeSingle()
    ]);
    if (itemsError) throw new Error("Could not load order items");
    if (settingsError) throw new Error("Could not load payment settings");
    const productLines = (items || []).map((item: any, i: number) =>
      (i+1)+") "+item.product_name+(item.sku ? " ("+item.sku+")" : "")+
      "\nتعداد: "+digits(Number(item.quantity))+
      " | قیمت واحد: "+money(item.unit_price)+
      " | جمع: "+money(item.line_total)
    ).join("\n\n");
    const method = order.shipping_method === "tipax" ? "تیپاکس" : "پست";
    const message = [
      "🛒 فروشگاه رام‌تک | کامپیوتر محمدی",
      "✅ حساب شما با موفقیت به سفارش فروشگاه رام‌تک متصل شد.",
      "شماره سفارش: "+digits(Number(order.order_number)),
      "نام مشتری: "+(order.customer_name || "ثبت نشده"),
      "",
      "📦 اقلام سفارش:",
      productLines || "جزئیات کالا ثبت نشده است.",
      "",
      "جمع کالاها: "+money(order.subtotal),
      "هزینه ارسال ("+method+"): "+money(order.shipping_fee),
      "مبلغ نهایی سفارش: "+money(order.total),
      "",
      "💳 اطلاعات واریز:",
      "بانک: "+(settings?.bank_name || "ثبت نشده"),
      "صاحب کارت: "+(settings?.card_owner || "ثبت نشده"),
      "شماره کارت: "+(settings?.card_number || "ثبت نشده"),
      "",
      settings?.payment_instructions || "لطفاً مبلغ نهایی سفارش را واریز کنید و سپس تصویر یا فایل رسید را همین‌جا در گفت‌وگوی روبیکا بفرستید.",
      "",
      "📸 پس از واریز، عکس یا فایل رسید را همین‌جا ارسال کنید تا برای فروشگاه ثبت شود.",
      "⚠️ پیش از واریز، مبلغ نهایی نمایش‌داده‌شده را بررسی کنید.",
      "برای پیگیری سفارش از وب‌سایت رام‌تک استفاده کنید."
    ].join("\n");
    return new Response(JSON.stringify({ success:true, store_match:true, message, order_number:order.order_number }), { status:200, headers });
  } catch (error) {
    console.error("Rubika store bridge error", error instanceof Error ? error.message : "unknown");
    return new Response(JSON.stringify({success:false,store_match:false,message:"اتصال سفارش انجام نشد. لطفاً با فروشگاه تماس بگیرید."}), {status:500,headers});
  }
});