/* RAM TECH — brand storefront powered only by product technical_specs.brand. */
(()=>{'use strict';
const API='https://api.ramtak.ir/rest/v1/',KEY='sb_publishable_pJ4jaKNQJA35B1kYmrtxWw_zPSuMMRB';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function load(){
 const anchor=document.getElementById('products');if(!anchor||document.getElementById('rtBrandShowcase'))return;
 try{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6500);
  let response;
  try{response=await fetch(API+'products?select=id,name,technical_specs&is_active=eq.true&limit=500',{headers:{apikey:KEY,Authorization:'Bearer '+KEY},cache:'no-store',signal:controller.signal});}
  finally{clearTimeout(timer);}
  if(!response.ok)throw new Error('brand catalog unavailable');
  const rows=await response.json(),brands=new Map();
  (Array.isArray(rows)?rows:[]).forEach(p=>{
   const specs=p.technical_specs&&typeof p.technical_specs==='object'?p.technical_specs:{};
   const brand=String(specs.brand||specs['برند']||'').trim().replace(/\s+/g,' ');
   if(!brand||brand.length>80)return;
   const key=brand.toLocaleLowerCase('fa');
   if(!brands.has(key))brands.set(key,{name:brand,count:0});
   brands.get(key).count++;
  });
  if(!brands.size)return;
  const section=document.createElement('section');section.id='rtBrandShowcase';section.className='rt-brand-showcase';
  section.innerHTML='<div class="rt-brand-heading"><span>RAM TECH • BRAND SELECT</span><h2>خرید بر اساس برند</h2><p>فقط برندهایی نمایش داده می‌شوند که در مشخصات واقعی کالاهای فعال ثبت شده باشند.</p></div><div class="rt-brand-list">'+Array.from(brands.values()).sort((a,b)=>a.name.localeCompare(b.name,'fa')).map(b=>'<button type="button" class="rt-brand-chip" data-brand="'+esc(b.name)+'"><strong>'+esc(b.name)+'</strong><small>'+b.count.toLocaleString('fa-IR')+' کالا</small></button>').join('')+'</div>';
  anchor.insertAdjacentElement('beforebegin',section);
  section.addEventListener('click',e=>{
   const button=e.target.closest('[data-brand]');if(!button)return;
   const all=document.querySelector('#filters .filter[data-cat="all"]');if(all)all.click();
   const search=document.getElementById('search');if(search){search.value=button.dataset.brand;search.dispatchEvent(new Event('input',{bubbles:true}));}
   document.getElementById('products')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
  });
 }catch(error){console.warn('RAM TECH brand showcase unavailable:',error?.message||error);}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load,{once:true});else load();
})();