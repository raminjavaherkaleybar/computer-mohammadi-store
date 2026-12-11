/* RAM TECH SMART commerce layer — real catalog only; no fabricated brands, stock, discounts or backend writes. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const ready=fn=>document.readyState==='loading'?document.addEventListener('DOMContentLoaded',fn,{once:true}):fn();
const norm=s=>String(s||'').toLocaleLowerCase('fa');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function kind(text){
 const t=norm(text);
 if(/شارژر|آداپتور/.test(t))return 'charger';
 if(/کابل|تبدیل/.test(t))return 'cable';
 if(/هندزفری|هدفون|هدست|اسپیکر/.test(t))return 'audio';
 if(/پاوربانک/.test(t))return 'power';
 if(/کیبورد|ماوس|موس/.test(t))return 'computer';
 if(/فلش|حافظه|مموری/.test(t))return 'storage';
 if(/هولدر|پایه نگهدارنده/.test(t))return 'holder';
 return 'other';
}
const complement={charger:['cable','power'],cable:['charger','power'],audio:['power','holder'],power:['cable','audio'],computer:['storage','audio'],storage:['computer','cable'],holder:['power','audio'],other:['cable','charger']};
function readCards(){
 return Array.from(document.querySelectorAll('#productGrid .product')).map(card=>{
  const add=card.querySelector('[data-add]'),name=card.querySelector('h3')?.textContent?.trim()||'';
  const image=card.querySelector('.product-visual img');
  return {id:add?.dataset.add,name,kind:kind(name+' '+(card.querySelector('.product-cat')?.textContent||'')),price:card.querySelector('.price')?.textContent?.trim()||'',image:image?.getAttribute('src')||'',available:!!add&&!add.disabled,card};
 }).filter(p=>p.id&&p.available);
}
function mountSmart(){
 const wrap=document.querySelector('.catalog-search-wrap');if(!wrap||$('rtSmartCommerce'))return;
 const panel=document.createElement('section');panel.id='rtSmartCommerce';panel.className='rt-smart-commerce';
 panel.innerHTML='<div class="rt-smart-head"><span class="rt-smart-kicker">RAM TECH SMART</span><h2>خرید هوشمند؛ متناسب با نیاز و بودجه شما</h2><p>کاربرد و سقف بودجه را انتخاب کنید تا کالاهای موجود در فروشگاه فیلتر شوند.</p></div><div class="rt-smart-controls"><label>کاربرد شما<select id="rtSmartUse"><option value="daily">استفاده روزمره</option><option value="study">دانشجویی و آموزشی</option><option value="office">اداری و محل کار</option><option value="gaming">بازی و سرگرمی</option></select></label><label>حداکثر بودجه (تومان)<input id="rtSmartBudget" type="number" min="0" inputmode="numeric" placeholder="مثلاً ۱۰۰۰۰۰۰"></label><button type="button" id="rtSmartFind">پیشنهاد کالاهای مناسب</button></div><p class="rt-smart-note" id="rtSmartStatus" role="status" aria-live="polite">پیشنهادها بر اساس نام، دسته‌بندی، قیمت و موجودی واقعی کاتالوگ هستند.</p>';
 wrap.insertAdjacentElement('afterend',panel);
 $('rtSmartFind').addEventListener('click',()=>{
  const budget=$('rtSmartBudget').value.trim(),amount=Number(budget);
  if(budget&&(!Number.isFinite(amount)||amount<0)){$('rtSmartBudget').focus();$('rtSmartStatus').textContent='لطفاً مبلغ بودجه را درست وارد کنید.';return;}
  const queries={daily:'شارژر',study:'فلش',office:'کیبورد',gaming:'ماوس'};
  const query=queries[$('rtSmartUse').value]||'';
  const search=$('search'),max=$('priceMax'),stock=$('inStockOnly');
  if(search){search.value=query;search.dispatchEvent(new Event('input',{bubbles:true}));}
  if(max){max.value=budget;max.dispatchEvent(new Event('input',{bubbles:true}));max.dispatchEvent(new Event('change',{bubbles:true}));}
  if(stock){stock.checked=true;stock.dispatchEvent(new Event('change',{bubbles:true}));}
  $('rtSmartStatus').textContent='فهرست کالاهای موجود مطابق کاربرد انتخابی'+(budget?' و سقف بودجه شما':'')+' در بخش محصولات نمایش داده شد؛ می‌توانید فیلترها را تغییر دهید.';
  $('products')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
 });
}
function mountComplements(){
 const productsSection=$('products'),grid=$('productGrid');if(!productsSection||!grid)return;
 let section=$('rtComplementSection');
 if(!section){section=document.createElement('section');section.id='rtComplementSection';section.className='rt-complement-section';section.innerHTML='<div class="rt-complement-head"><span>RAM TECH • SMART PAIRING</span><h2>پیشنهادهای مکمل برای خرید کامل‌تر</h2><p>کالاهای موجود از کاتالوگ فروشگاه؛ بدون قیمت‌سازی یا تخفیف ساختگی.</p></div><div id="rtComplementGrid" class="rt-complement-grid"></div>';productsSection.insertAdjacentElement('afterend',section);}
 const cards=readCards();if(!cards.length){section.hidden=true;return;}
 const priority=['charger','cable','power','audio','computer','storage','holder'];
 const groups=new Map();
 cards.forEach(p=>{if(!groups.has(p.kind))groups.set(p.kind,[]);groups.get(p.kind).push(p);});
 const pairs=[];
 for(const source of priority){
  const targets=complement[source]||[];
  for(const target of targets){
   const list=groups.get(target)||[];
   if(list.length){pairs.push(list[0]);if(pairs.length>=4)break;}
  }
  if(pairs.length>=4)break;
 }
 const unique=[...new Map(pairs.map(p=>[p.id,p])).values()].slice(0,4);
 if(!unique.length){section.hidden=true;return;}
 section.hidden=false;
 $('rtComplementGrid').innerHTML=unique.map(p=>'<article class="rt-complement-card">'+(p.image?'<img src="'+esc(p.image)+'" alt="'+esc(p.name)+'" loading="lazy">':'<div class="rt-complement-image">📦</div>')+'<div><strong>'+esc(p.name)+'</strong><span>'+esc(p.price)+'</span><div class="rt-complement-actions"><button type="button" data-rt-pair-add="'+esc(p.id)+'">افزودن به سبد</button><button type="button" data-rt-pair-detail="'+esc(p.id)+'">جزئیات</button></div></div></article>').join('');
 $('rtComplementGrid').querySelectorAll('[data-rt-pair-add]').forEach(b=>b.addEventListener('click',()=>grid.querySelector('[data-add="'+CSS.escape(b.dataset.rtPairAdd)+'"]')?.click()));
 $('rtComplementGrid').querySelectorAll('[data-rt-pair-detail]').forEach(b=>b.addEventListener('click',()=>grid.querySelector('[data-detail="'+CSS.escape(b.dataset.rtPairDetail)+'"]')?.click()));
}
ready(()=>{
 mountSmart();
 const grid=$('productGrid');if(grid){let queued=false;const refresh=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;mountComplements();});};new MutationObserver(refresh).observe(grid,{childList:true,subtree:true});refresh();}
});
})();