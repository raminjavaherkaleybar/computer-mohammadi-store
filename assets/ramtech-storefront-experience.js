/* RAM TECH — stage 2 storefront polish. No API, order, payment, stock or admin changes. */
(()=>{'use strict';
const ready=fn=>document.readyState==='loading'?document.addEventListener('DOMContentLoaded',fn,{once:true}):fn();
ready(()=>{
 const progress=document.createElement('div');progress.id='rtScrollProgress';progress.setAttribute('aria-hidden','true');document.body.appendChild(progress);
 const top=document.createElement('button');top.id='rtScrollTop';top.type='button';top.setAttribute('aria-label','بازگشت به بالای صفحه');top.title='بازگشت به بالا';top.textContent='↑';document.body.appendChild(top);
 let ticking=false;
 const paint=()=>{const root=document.documentElement,max=root.scrollHeight-root.clientHeight,p=max>0?root.scrollTop/max*100:0;progress.style.width=Math.min(100,Math.max(0,p))+'%';top.classList.toggle('is-visible',root.scrollTop>420);ticking=false};
 addEventListener('scroll',()=>{if(!ticking){requestAnimationFrame(paint);ticking=true}},{passive:true});paint();
 top.addEventListener('click',()=>scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}));
 const product=document.getElementById('productCard');
 if(product){
  const addAssurance=()=>{
   if(product.hidden||document.getElementById('rtProductAssurance'))return;
   const panel=document.createElement('section');panel.id='rtProductAssurance';panel.className='rt-product-assurance';panel.setAttribute('aria-label','خدمات خرید رام‌تک');
   panel.innerHTML='<article><i aria-hidden="true">🛡️</i><span><b>هماهنگی پیش از پرداخت</b><small>تأیید نهایی سفارش با فروشگاه</small></span></article><article><i aria-hidden="true">🚚</i><span><b>ارسال با انتخاب شما</b><small>پست یا تیپاکس</small></span></article><article><i aria-hidden="true">💬</i><span><b>پشتیبانی رام‌تک</b><small>پاسخ‌گویی و پیگیری سفارش</small></span></article>';
   product.insertAdjacentElement('afterend',panel);
  };
  new MutationObserver(addAssurance).observe(product,{attributes:true,attributeFilter:['hidden']});addAssurance();
 }
});
})();
