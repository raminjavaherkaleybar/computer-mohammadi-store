/* RAM TECH purchase guide — presentation-only helper, uses the existing catalog search. */
(()=>{'use strict';
function mount(){
 if(document.getElementById('rtPurchaseAdvisor'))return;
 const searchWrap=document.querySelector('.catalog-search-wrap');
 if(!searchWrap)return;
 const trigger=document.createElement('button');
 trigger.type='button';trigger.id='rtPurchaseAdvisor';
 trigger.innerHTML='<span class="rt-advisor-spark" aria-hidden="true">✦</span><span>برای خرید راهنمایی می‌خواهم</span>';
 searchWrap.insertAdjacentElement('afterend',trigger);
 const dialog=document.createElement('div');dialog.id='rtAdvisorDialog';
 dialog.innerHTML='<section class="rt-advisor-panel" role="dialog" aria-modal="true" aria-labelledby="rtAdvisorTitle"><div style="display:flex;align-items:center;justify-content:space-between;gap:12px"><span style="color:#a98748;font-weight:900;font-size:12px;letter-spacing:.5px">RAM TECH • SMART GUIDE</span><span aria-hidden="true" style="font-size:25px;color:#b89553">✦</span></div><h2 id="rtAdvisorTitle">چه محصولی نیاز دارید؟</h2><p>یکی از گروه‌ها را انتخاب کنید تا محصولات مرتبط در فروشگاه برایتان جست‌وجو شوند.</p><div class="rt-advisor-options"><button class="rt-advisor-choice" type="button" data-query="شارژر">🔌 شارژر و آداپتور</button><button class="rt-advisor-choice" type="button" data-query="کابل">🔗 کابل و تبدیل</button><button class="rt-advisor-choice" type="button" data-query="هندزفری">🎧 هندزفری و صدا</button><button class="rt-advisor-choice" type="button" data-query="پاوربانک">🔋 پاوربانک</button><button class="rt-advisor-choice" type="button" data-query="کیبورد">⌨️ کیبورد و ماوس</button><button class="rt-advisor-choice" type="button" data-query="حافظه">💾 حافظه و فلش</button><button class="rt-advisor-choice" type="button" data-query="موبایل">📱 لوازم موبایل</button><button class="rt-advisor-choice" type="button" data-query="کامپیوتر">💻 لوازم کامپیوتر</button></div><div class="rt-advisor-footer"><button type="button" class="rt-advisor-close">بستن</button><button type="button" class="rt-advisor-submit" disabled>نمایش محصولات انتخابی</button></div></section>';
 document.body.appendChild(dialog);
 let chosen='';
 const submit=dialog.querySelector('.rt-advisor-submit');
 function close(){dialog.classList.remove('open');}
 function choose(q,el){chosen=q;dialog.querySelectorAll('.rt-advisor-choice').forEach(b=>b.setAttribute('aria-pressed',String(b===el)));submit.disabled=false;}
 trigger.addEventListener('click',()=>dialog.classList.add('open'));
 dialog.addEventListener('click',e=>{if(e.target===dialog)close();});
 dialog.querySelector('.rt-advisor-close').addEventListener('click',close);
 dialog.querySelectorAll('.rt-advisor-choice').forEach(b=>b.addEventListener('click',()=>choose(b.dataset.query,b)));
 submit.addEventListener('click',()=>{
  if(!chosen)return;
  const input=document.getElementById('search');
  if(input){input.value=chosen;input.dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('products')?.scrollIntoView({behavior:'smooth',block:'start'});input.focus({preventScroll:true});}
  close();
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&dialog.classList.contains('open'))close();});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();