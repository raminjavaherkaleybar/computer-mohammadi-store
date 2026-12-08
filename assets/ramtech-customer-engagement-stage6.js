/* RAM TECH Stage 6 — customer reviews and real product alert requests.
   Public submissions are stored as pending; this script never sends unsolicited messages. */
(()=>{'use strict';
const API='https://fgfeiilkzoajguabzuex.supabase.co/rest/v1/';
const KEY='sb_publishable_pJ4jaKNQJA35B1kYmrtxWw_zPSuMMRB';
const headers={apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':'application/json'};
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fa=n=>Number(n||0).toLocaleString('fa-IR');
const digits=s=>String(s||'').replace(/[۰-۹٠-٩]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)>=0?'۰۱۲۳۴۵۶۷۸۹'.indexOf(c):'٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
async function request(path,options={}){
 const r=await fetch(API+path,{...options,headers:{...headers,...(options.headers||{})}});
 const data=await r.json().catch(()=>null);
 if(!r.ok)throw new Error(data?.message||data?.details||'ثبت درخواست انجام نشد');
 return data;
}
function mountDetail(){
 const root=$('detailContent'),id=window.RamTechCurrentDetailProductId;
 if(!root||!id||root.dataset.rt6Product===String(id))return;
 root.dataset.rt6Product=String(id);
 const panel=document.createElement('section');panel.className='rt6-engagement';
 panel.innerHTML=`
 <section class="rt6-box" aria-labelledby="rt6-reviews-title">
  <h3 id="rt6-reviews-title">⭐ نظر و امتیاز خریداران</h3><p class="rt6-muted">نظر شما پس از بررسی مدیر منتشر می‌شود؛ امتیازهای تأییدنشده در میانگین نمایش داده نمی‌شوند.</p>
  <div id="rt6-review-list" class="rt6-review-list">در حال دریافت نظرهای تأییدشده…</div>
  <form id="rt6-review-form"><label>نام شما<input name="name" required minlength="2" maxlength="100" autocomplete="name"></label>
   <label>امتیاز شما<select name="rating" required><option value="">انتخاب امتیاز</option><option value="5">۵ ستاره – عالی</option><option value="4">۴ ستاره – خوب</option><option value="3">۳ ستاره – متوسط</option><option value="2">۲ ستاره – ضعیف</option><option value="1">۱ ستاره – خیلی ضعیف</option></select></label>
   <label>متن تجربه خرید<textarea name="comment" required minlength="10" maxlength="1200" rows="3" placeholder="تجربه واقعی خود از این کالا را بنویسید"></textarea></label>
   <button type="submit">ارسال نظر برای بررسی</button><small id="rt6-review-status" role="status"></small>
  </form>
 </section>
 <section class="rt6-box" aria-labelledby="rt6-alert-title">
  <h3 id="rt6-alert-title">🔔 اطلاع از موجودی و تغییر قیمت</h3><p class="rt6-muted">درخواست شما ثبت می‌شود تا فروشگاه در صورت موجودشدن یا رسیدن قیمت به مبلغ موردنظر، پیگیری کند.</p>
  <form id="rt6-alert-form"><label>نام شما<input name="name" required minlength="2" maxlength="100" autocomplete="name"></label>
   <label>شماره موبایل<input name="phone" required inputmode="tel" maxlength="16" placeholder="09xxxxxxxxx" autocomplete="tel"></label>
   <label>نوع اطلاع‌رسانی<select name="type" required><option value="restock">وقتی کالا موجود شد</option><option value="price_drop">وقتی قیمت به مبلغ دلخواه رسید</option></select></label>
   <label id="rt6-target-wrap" hidden>قیمت هدف (تومان)<input name="target" type="number" min="1" step="1000" inputmode="numeric" placeholder="مثلاً ۱۵۰۰۰۰۰"></label>
   <button type="submit">ثبت درخواست اطلاع‌رسانی</button><small id="rt6-alert-status" role="status"></small>
  </form>
 </section>`;
 root.appendChild(panel);
 const list=$('rt6-review-list');
 request('product_reviews?select=id,customer_name,rating,comment,created_at&product_id=eq.'+encodeURIComponent(id)+'&is_approved=eq.true&order=created_at.desc&limit=8')
 .then(rows=>{if(!Array.isArray(rows)||!rows.length){list.textContent='هنوز نظر تأییدشده‌ای برای این کالا ثبت نشده است.';return;}
  list.innerHTML=rows.map(x=>'<article class="rt6-review"><b>'+esc(x.customer_name)+'</b><span>'+('★'.repeat(Math.max(0,Math.min(5,Number(x.rating)||0))))+'</span><p>'+esc(x.comment)+'</p></article>').join('');
 }).catch(()=>{list.textContent='دریافت نظرها موقتاً ممکن نیست؛ لطفاً بعداً دوباره تلاش کنید.';});
 const review=$('rt6-review-form');
 review.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(review),status=$('rt6-review-status'),btn=review.querySelector('button');btn.disabled=true;status.textContent='در حال ثبت…';
  try{await request('product_reviews',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({product_id:id,customer_name:String(f.get('name')).trim(),rating:Number(f.get('rating')),comment:String(f.get('comment')).trim(),is_approved:false})});review.reset();status.textContent='نظر شما ثبت شد و پس از تأیید مدیر نمایش داده می‌شود.';}
  catch(err){status.textContent='ثبت نظر انجام نشد: '+err.message;}finally{btn.disabled=false;}
 });
 const alertForm=$('rt6-alert-form'),type=alertForm.elements.type,targetWrap=$('rt6-target-wrap');
 const sync=()=>{targetWrap.hidden=type.value!=='price_drop';alertForm.elements.target.required=type.value==='price_drop';};
 type.addEventListener('change',sync);sync();
 alertForm.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(alertForm),status=$('rt6-alert-status'),btn=alertForm.querySelector('button');btn.disabled=true;status.textContent='در حال ثبت…';
  let phone=digits(f.get('phone')).replace(/[^0-9]/g,'');if(phone.startsWith('0098'))phone='0'+phone.slice(4);else if(phone.startsWith('98'))phone='0'+phone.slice(2);else if(/^9\\d{9}$/.test(phone))phone='0'+phone;
  try{await request('product_alert_requests',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({product_id:id,customer_name:String(f.get('name')).trim(),phone,alert_type:f.get('type'),target_price:f.get('type')==='price_drop'?Number(f.get('target')):null})});alertForm.reset();sync();status.textContent='درخواست شما با موفقیت ثبت شد. پیگیری اطلاع‌رسانی توسط فروشگاه انجام می‌شود.';}
  catch(err){status.textContent='ثبت درخواست انجام نشد: '+err.message;}finally{btn.disabled=false;}
 });
}
function start(){
 const detail=$('detailContent');if(detail)new MutationObserver(()=>mountDetail()).observe(detail,{childList:true,subtree:true});
 document.addEventListener('click',e=>{if(e.target.closest('[data-detail],[data-special-detail]'))setTimeout(mountDetail,80);});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();