/* RAM TECH Stage 8 — compact mobile navigation, reuses existing destinations/actions only. */
(()=>{'use strict';
const ready=fn=>document.readyState==='loading'?document.addEventListener('DOMContentLoaded',fn,{once:true}):fn();
ready(()=>{
 if(document.getElementById('rt8MobileBar'))return;
 const bar=document.createElement('nav');bar.id='rt8MobileBar';bar.setAttribute('aria-label','دسترسی سریع فروشگاه');
 bar.innerHTML='<a href="#home" aria-label="خانه"><span aria-hidden="true">⌂</span><small>خانه</small></a><a href="#categories" aria-label="دسته‌بندی‌ها"><span aria-hidden="true">▦</span><small>دسته‌ها</small></a><a href="#products" aria-label="محصولات"><span aria-hidden="true">▤</span><small>محصولات</small></a><button type="button" id="rt8OpenCart" aria-label="باز کردن سبد خرید"><span aria-hidden="true">🛒</span><small>سبد خرید</small><b id="rt8CartCount">۰</b></button><a href="track-order.html" aria-label="پیگیری سفارش"><span aria-hidden="true">📦</span><small>پیگیری</small></a>';
 document.body.appendChild(bar);
 const cart=document.getElementById('cartCount'),mirror=document.getElementById('rt8CartCount');
 const sync=()=>{if(cart&&mirror)mirror.textContent=cart.textContent.trim()||'۰'};
 sync();if(cart)new MutationObserver(sync).observe(cart,{childList:true,subtree:true,characterData:true});
 document.getElementById('rt8OpenCart')?.addEventListener('click',()=>document.getElementById('cartBtn')?.click());
 const updateActive=()=>{const hash=location.hash||'#home';bar.querySelectorAll('a').forEach(a=>a.classList.toggle('is-active',a.getAttribute('href')===hash));};
 addEventListener('hashchange',updateActive);updateActive();
});
})();

/* Stage 9 — accessible full-screen product image viewer; no product data or API changes. */
(()=>{'use strict';
const ready=fn=>document.readyState==='loading'?document.addEventListener('DOMContentLoaded',fn,{once:true}):fn();
ready(()=>{
 if(document.getElementById('rt9ImageViewer'))return;
 const viewer=document.createElement('div');viewer.id='rt9ImageViewer';viewer.setAttribute('role','dialog');viewer.setAttribute('aria-modal','true');viewer.setAttribute('aria-label','نمایش بزرگ تصویر محصول');viewer.hidden=true;
 viewer.innerHTML='<button type="button" class="rt9-viewer-close" aria-label="بستن تصویر">×</button><img alt=""><p>برای بستن، روی × یا فضای تیره بزنید</p>';
 document.body.appendChild(viewer);
 const image=viewer.querySelector('img'),close=viewer.querySelector('button');
 const hide=()=>{viewer.hidden=true;image.removeAttribute('src');document.body.classList.remove('rt9-viewer-open');};
 const show=source=>{if(!source)return;image.src=source;viewer.hidden=false;document.body.classList.add('rt9-viewer-open');close.focus();};
 document.addEventListener('click',e=>{
  const img=e.target.closest('#detailContent .detail-image');
  if(img&&img.getAttribute('src')&&img.style.display!=='none'){e.preventDefault();show(img.currentSrc||img.src);return;}
  if(e.target===viewer)hide();
 });
 close.addEventListener('click',hide);
 viewer.addEventListener('click',e=>{if(e.target===viewer)hide()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!viewer.hidden){hide();}});
});
})();
