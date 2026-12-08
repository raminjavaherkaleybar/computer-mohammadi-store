/* RAM TECH Stage 10 — storefront trust ribbon and clearer checkout guidance.
   Reuses existing product, cart, review and order flows; no API or database changes. */
(()=>{'use strict';
const ready=fn=>document.readyState==='loading'?document.addEventListener('DOMContentLoaded',fn,{once:true}):fn();
ready(()=>{
 if(!document.getElementById('rt10TrustRibbon')){
  const hero=document.querySelector('.hero');
  if(hero){
   const ribbon=document.createElement('section');ribbon.id='rt10TrustRibbon';ribbon.className='rt10-trust-ribbon wrap';
   ribbon.setAttribute('aria-label','مزیت‌های خرید از رام‌تک');
   ribbon.innerHTML='<article><span aria-hidden="true">✓</span><div><b>بررسی موجودی</b><small>پیش از تأیید سفارش</small></div></article><article><span aria-hidden="true">🚚</span><div><b>ارسال هماهنگ‌شده</b><small>پست یا تیپاکس</small></div></article><article><span aria-hidden="true">☎</span><div><b>پشتیبانی مستقیم</b><small>پاسخ‌گویی فروشگاه</small></div></article><article><span aria-hidden="true">🔒</span><div><b>ثبت سفارش مطمئن</b><small>پرداخت پس از تأیید فروشگاه</small></div></article>';
   hero.insertAdjacentElement('afterend',ribbon);
  }
 }
 const form=document.getElementById('checkoutForm'),toggle=document.getElementById('checkoutToggle'),drawer=document.querySelector('#drawerBack .drawer');
 if(form&&drawer&&!document.getElementById('rt10CheckoutSteps')){
  const steps=document.createElement('div');steps.id='rt10CheckoutSteps';steps.className='rt10-checkout-steps';steps.setAttribute('aria-label','مراحل ثبت سفارش');
  steps.innerHTML='<div class="rt10-step is-current"><i>۱</i><span>سبد خرید</span></div><div class="rt10-step"><i>۲</i><span>اطلاعات تحویل</span></div><div class="rt10-step"><i>۳</i><span>بررسی فروشگاه</span></div>';
  const heading=drawer.querySelector('.drawer-head');if(heading)heading.insertAdjacentElement('afterend',steps);else drawer.prepend(steps);
  const message=document.getElementById('checkoutMessage');
  const sync=()=>{
   const details=!form.classList.contains('hidden');
   const hasItems=!!document.querySelector('#cartItems .cart-row');
   const submitted=!!message&&/با موفقیت ثبت شد|با موفقیت ثبت گردید/.test(message.textContent||'');
   const active=submitted?2:(details?1:0);
   steps.querySelectorAll('.rt10-step').forEach((el,i)=>{el.classList.toggle('is-current',i===active);el.classList.toggle('is-done',i<active);});
   steps.querySelectorAll('.rt10-step')[2].title=submitted?'درخواست سفارش با موفقیت ثبت شد و اکنون در انتظار بررسی فروشگاه است':'پس از ثبت درخواست، فروشگاه سفارش را بررسی می‌کند';
   steps.dataset.hasItems=hasItems?'yes':'no';
   steps.dataset.submitted=submitted?'yes':'no';
  };
  new MutationObserver(sync).observe(form,{attributes:true,attributeFilter:['class']});
  if(message)new MutationObserver(sync).observe(message,{childList:true,characterData:true,subtree:true});
  if(toggle)toggle.addEventListener('click',()=>setTimeout(sync,0));
  const cartItems=document.getElementById('cartItems');if(cartItems)new MutationObserver(sync).observe(cartItems,{childList:true,subtree:true});
  sync();
 }
 const compareBar=document.getElementById('compareBar');
 if(compareBar){compareBar.setAttribute('aria-label','نوار مقایسه محصولات');}
});
})();