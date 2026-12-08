/* RAM TECH Stage 12 — catalog price/availability/sort controls.
   Works on rendered cards only; leaves existing search, categories, inventory and checkout intact. */
(()=>{'use strict';
const digits=s=>String(s||'').replace(/[۰-۹٠-٩]/g,c=>{const a='۰۱۲۳۴۵۶۷۸۹',b='٠١٢٣٤٥٦٧٨٩';return String(a.indexOf(c)>=0?a.indexOf(c):b.indexOf(c))});
const number=s=>Number(digits(s).replace(/[^0-9]/g,''))||0;
function mount(){
 const grid=document.getElementById('productGrid'),wrap=document.querySelector('.catalog-search-wrap');
 if(!grid||!wrap||document.getElementById('rt12CatalogFilters'))return;
 const box=document.createElement('section');box.id='rt12CatalogFilters';box.className='wrap';box.setAttribute('aria-label','فیلتر و مرتب‌سازی محصولات');
 box.innerHTML='<label>حداقل قیمت (تومان)<input id="rt12MinPrice" type="number" min="0" inputmode="numeric" placeholder="بدون محدودیت"></label><label>حداکثر قیمت (تومان)<input id="rt12MaxPrice" type="number" min="0" inputmode="numeric" placeholder="بدون محدودیت"></label><label>وضعیت موجودی<select id="rt12Stock"><option value="all">همه کالاها</option><option value="available">فقط موجود</option><option value="out">فقط ناموجود</option></select></label><label>مرتب‌سازی<select id="rt12Sort"><option value="default">ترتیب پیش‌فرض فروشگاه</option><option value="low">ارزان‌ترین</option><option value="high">گران‌ترین</option><option value="name">نام کالا</option></select></label><div class="rt12-filter-actions"><button type="button" id="rt12Apply">اعمال فیلترها</button><button type="button" id="rt12Reset">پاک‌کردن فیلتر</button></div><output id="rt12Count" aria-live="polite">فیلتر قیمت و موجودی اختیاری است.</output>';
 wrap.insertAdjacentElement('afterend',box);
 const $=id=>document.getElementById(id);
 const cards=()=>Array.from(grid.querySelectorAll('.product'));
 const price=card=>{const el=card.querySelector('.product-price,.price,.product-cost,[data-price]');const raw=el?.dataset.price||el?.textContent||card.textContent.match(/[\d۰-۹٠-٩][\d۰-۹٠-٩,.٬ ]*\s*تومان/)?.[0]||'';return number(raw)};
 const stock=card=>{const t=card.textContent.replace(/\s/g,'');return /ناموجود|اتماموجودی/.test(t)||/موجودی[:：]?0(?:عدد)?/.test(digits(t))?0:1};
 const original=new WeakMap();let order=[];
 function apply(){
  const min=number($('rt12MinPrice').value),max=number($('rt12MaxPrice').value),availability=$('rt12Stock').value,sort=$('rt12Sort').value;
  let list=cards();list.forEach((card,i)=>{if(!original.has(card))original.set(card,i)});
  if(!order.length)order=list.slice();
  list.forEach(card=>{const p=price(card),s=stock(card);const ok=(min===0||p>=min)&&(max===0||p<=max)&&(availability==='all'||(availability==='available'?s===1:s===0));card.classList.toggle('rt12-filter-hidden',!ok)});
  const visible=list.filter(x=>!x.classList.contains('rt12-filter-hidden'));
  if(sort==='low')visible.sort((a,b)=>price(a)-price(b));
  else if(sort==='high')visible.sort((a,b)=>price(b)-price(a));
  else if(sort==='name')visible.sort((a,b)=>(a.querySelector('h3,.product-name')?.textContent||a.textContent).localeCompare(b.querySelector('h3,.product-name')?.textContent||b.textContent,'fa'));
  else visible.sort((a,b)=>original.get(a)-original.get(b));
  visible.forEach(card=>grid.appendChild(card));
  $('rt12Count').textContent=visible.length.toLocaleString('fa-IR')+' کالا مطابق فیلترها نمایش داده می‌شود.';
 }
 $('rt12Apply').addEventListener('click',apply);
 $('rt12Reset').addEventListener('click',()=>{$('rt12MinPrice').value='';$('rt12MaxPrice').value='';$('rt12Stock').value='all';$('rt12Sort').value='default';cards().forEach(x=>x.classList.remove('rt12-filter-hidden'));apply()});
 ['rt12MinPrice','rt12MaxPrice','rt12Stock','rt12Sort'].forEach(id=>$(id).addEventListener('change',apply));
 // Do not observe grid childList here: apply() reorders cards and would retrigger
 // the observer indefinitely, freezing mobile browsers. Filters apply on user action.
 apply();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
