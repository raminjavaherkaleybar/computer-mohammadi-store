/* RAM TECH Stage 4 — seven practical storefront refinements.
   Presentation and existing UI state only: no order, payment, inventory, auth or database writes. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const ready=fn=>document.readyState==='loading'?document.addEventListener('DOMContentLoaded',fn,{once:true}):fn();
ready(()=>{
 const grid=$('productGrid'),search=$('search'),min=$('priceMin'),max=$('priceMax'),sort=$('sort'),stock=$('inStockOnly');
 // 1. Budget-aware shopping guide: feeds the existing catalog filters and search.
 const advisor=$('rtAdvisorDialog');
 if(advisor&&!$('rt4BudgetPanel')){
  const panel=document.createElement('section');panel.id='rt4BudgetPanel';
  panel.innerHTML='<label for="rt4BudgetMax">بودجه خرید شما (تومان)</label><input id="rt4BudgetMax" inputmode="numeric" type="number" min="0" step="10000" placeholder="مثلاً ۱٬۵۰۰٬۰۰۰"><small class="rt4-budget-hint">با انتخاب گروه کالا و بودجه، نتایج واقعی فروشگاه محدود می‌شوند.</small><button type="button" class="rt4-budget-apply" id="rt4ApplyBudget">اعمال بودجه و نمایش کالاها</button>';
  const choices=advisor.querySelector('.rt-advisor-options');if(choices)choices.insertAdjacentElement('afterend',panel);
  $('rt4ApplyBudget').addEventListener('click',()=>{
   const raw=$('rt4BudgetMax').value.trim(),value=Number(raw);
   if(raw&&(!Number.isFinite(value)||value<0)){$('rt4BudgetMax').focus();return;}
   if(max)max.value=raw;
   if(min)min.value='';
   if(search&&advisor.querySelector('.rt-advisor-choice[aria-pressed="true"]'))search.value=advisor.querySelector('.rt-advisor-choice[aria-pressed="true"]').dataset.query||'';
   max?.dispatchEvent(new Event('input',{bubbles:true}));max?.dispatchEvent(new Event('change',{bubbles:true}));
   search?.dispatchEvent(new Event('input',{bubbles:true}));
   advisor.classList.remove('open');
   $('products')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
  });
 }
 // 2. Quick product preview reuses the store's existing canonical product-details dialog.
 function enhanceCards(){
  if(!grid)return;
  grid.querySelectorAll('.product').forEach(card=>{
   if(card.querySelector('.rt4-quick-view'))return;
   const detail=card.querySelector('[data-detail]');
   const actions=card.querySelector('.product-actions');
   if(!detail||!actions)return;
   const btn=document.createElement('button');btn.type='button';btn.className='rt4-quick-view';btn.textContent='نمایش سریع مشخصات';
   btn.setAttribute('aria-label','نمایش سریع مشخصات '+(card.querySelector('h3')?.textContent||'محصول'));
   btn.addEventListener('click',()=>detail.click());actions.insertAdjacentElement('afterend',btn);
  });
 }
 enhanceCards();if(grid)new MutationObserver(enhanceCards).observe(grid,{childList:true,subtree:true});
 // 3. Catalog quick controls: use existing stock and sort controls, never duplicate filtering logic.
 if(grid&&!$('rt4CatalogTools')){
  const tools=document.createElement('div');tools.id='rt4CatalogTools';tools.setAttribute('aria-label','فیلترهای سریع محصولات');
  tools.innerHTML='<button type="button" data-rt4="stock" aria-pressed="false">فقط کالاهای موجود</button><button type="button" data-rt4="cheap" aria-pressed="false">ارزان‌ترین‌ها</button><button type="button" data-rt4="expensive" aria-pressed="false">گران‌ترین‌ها</button><button type="button" data-rt4="reset" aria-pressed="false">نمایش همه</button>';
  grid.parentElement.insertBefore(tools,grid);
  tools.addEventListener('click',e=>{
   const b=e.target.closest('[data-rt4]');if(!b)return;
   if(b.dataset.rt4==='stock'&&stock){stock.checked=!stock.checked;stock.dispatchEvent(new Event('change',{bubbles:true}));b.setAttribute('aria-pressed',String(stock.checked));}
   if(b.dataset.rt4==='cheap'&&sort){sort.value='price-asc';sort.dispatchEvent(new Event('change',{bubbles:true}));b.setAttribute('aria-pressed','true');}
   if(b.dataset.rt4==='expensive'&&sort){sort.value='price-desc';sort.dispatchEvent(new Event('change',{bubbles:true}));b.setAttribute('aria-pressed','true');}
   if(b.dataset.rt4==='reset'){if(stock){stock.checked=false;stock.dispatchEvent(new Event('change',{bubbles:true}));}if(sort){sort.value='newest';sort.dispatchEvent(new Event('change',{bubbles:true}));}if(min)min.value='';if(max)max.value='';min?.dispatchEvent(new Event('change',{bubbles:true}));max?.dispatchEvent(new Event('change',{bubbles:true}));}
  });
 }
 // 4. Favorites shortcut: reveal the existing favorites-only filter without creating another wishlist.
 const fav=$('favoriteFilter');
 if(grid&&!$('rt4FavoritesJump')){
  const b=document.createElement('button');b.id='rt4FavoritesJump';b.type='button';b.className='rt4-quick-view';b.style.maxWidth='220px';b.style.margin='8px 0';b.textContent='♡ مشاهده علاقه‌مندی‌ها';
  b.addEventListener('click',()=>{document.getElementById('favoriteFilter')?.click();$('products')?.scrollIntoView({behavior:'smooth',block:'start'});});
  const tools=$('rt4CatalogTools');(tools||grid?.parentElement)?.insertBefore(b,tools?tools.nextSibling:grid);
 }
 // 5. Loyalty area: clearer semantic landmarks and live result announcements.
 const loyalty=$('loyaltyLookup'),loyaltyResult=$('loyaltyResult');
 if(loyalty){loyalty.setAttribute('aria-label','باشگاه مشتریان رام‌تک');}
 if(loyaltyResult){loyaltyResult.setAttribute('aria-live','polite');loyaltyResult.setAttribute('aria-atomic','true');}
 // 6. Keyboard shortcuts: slash focuses search; Escape closes only open presentation dialogs.
 document.addEventListener('keydown',e=>{
  const t=e.target,typing=t&&(/INPUT|TEXTAREA|SELECT/.test(t.tagName)||t.isContentEditable);
  if(e.key==='/'&&!typing&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();search?.focus();}
  if(e.key==='Escape'){
   ['rtAdvisorDialog','compareModal','productDetailModal'].forEach(id=>{const el=$(id);if(el?.classList.contains('open')){el.classList.remove('open');if(id==='productDetailModal')$('detailClose')?.click();}});
  }
 });
 // 7. Accessible live catalog count and robust image loading presentation.
 const count=$('productCount');if(count){count.setAttribute('aria-live','polite');count.setAttribute('aria-atomic','true');}
 if(grid)grid.querySelectorAll('img').forEach(img=>{img.decoding='async';if(!img.complete)img.loading='lazy';});
});
})();
