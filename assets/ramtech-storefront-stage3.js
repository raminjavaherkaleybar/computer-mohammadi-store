/* RAM TECH — Stage 3 experience layer.
   Reuses existing purchase guide, comparison, favorites, offers, tracking, loyalty and PWA.
   No database/API/order/stock/payment/admin writes. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const ready=fn=>document.readyState==='loading'?document.addEventListener('DOMContentLoaded',fn,{once:true}):fn();
ready(()=>{
 // 1) Cinematic hero: gentle visual motion without replacing the existing content or carousel.
 const hero=$('home')?.querySelector('.hero-box');
 if(hero){hero.setAttribute('data-rt3-cinematic','true');hero.querySelectorAll('.hero-art img').forEach((img,i)=>{img.style.setProperty('--rt3-depth',String((i+1)*5));img.loading=i===0?'eager':'lazy'});}
 // 2) Product showcase depth: subtle pointer tilt on large screens only.
 const tilt=(el,max=3)=>{if(!el||el.dataset.rt3Tilt)return;el.dataset.rt3Tilt='1';el.addEventListener('pointermove',e=>{if(matchMedia('(hover:none)').matches||matchMedia('(prefers-reduced-motion: reduce)').matches)return;const r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;el.style.transform='perspective(900px) rotateY('+(-x*max)+'deg) rotateX('+(y*max)+'deg) translateY(-2px)'});el.addEventListener('pointerleave',()=>{el.style.transform=''});};
 tilt($('rtFeaturedStage'),2.2);
 const observeGrid=()=>document.querySelectorAll('#productGrid .product,#rtCarouselTrack .product').forEach(el=>tilt(el,1.6));
 observeGrid();const grid=$('productGrid');if(grid)new MutationObserver(observeGrid).observe(grid,{childList:true,subtree:true});
 // 3) Purchase advisor: keep the already-existing guide; improve keyboard access and selected state.
 const advisor=$('rtAdvisorDialog');if(advisor){advisor.querySelectorAll('.rt-advisor-choice').forEach((b,i)=>{b.setAttribute('aria-pressed','false');b.setAttribute('tabindex','0');b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();b.click()}if(e.key==='ArrowDown'||e.key==='ArrowRight'){e.preventDefault();advisor.querySelectorAll('.rt-advisor-choice')[(i+1)%advisor.querySelectorAll('.rt-advisor-choice').length]?.focus()}})});}
 // 4) Comparison: preserve existing selection logic, add dialog semantics only.
 const compare=$('compareModal');if(compare){compare.setAttribute('role','dialog');compare.setAttribute('aria-modal','true');compare.setAttribute('aria-label','مقایسه محصولات رام‌تک');}
 // 5) Favorites: announce count changes accessibly using the existing counter.
 const favCount=$('rtFavoritesCount');if(favCount){favCount.setAttribute('aria-live','polite');favCount.setAttribute('aria-atomic','true');}
 // 6) Special offers: make the existing offers region easier to reach, no fabricated discount/timer.
 const offers=$('specialOffers');if(offers){offers.setAttribute('aria-label','پیشنهادهای ویژه ثبت‌شده در فروشگاه');}
 // 7) Order tracking: add a clear shortcut using the existing public tracking page.
 if(!$('rt3TrackShortcut')){const dock=document.createElement('div');dock.id='rt3SupportDock';dock.setAttribute('aria-label','دسترسی سریع و پشتیبانی');dock.innerHTML='<a href="track-order.html" id="rt3TrackShortcut"><span aria-hidden="true">📦</span><span>پیگیری سفارش</span></a><a href="https://rubika.ir/RamTechShopBot" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">💬</span><span>پشتیبانی روبیکا</span></a>';document.body.appendChild(dock);}
 // 8) Floating support: use the store's existing official Rubika channel, not a fake chat widget.
 // 9) Loyalty: expose existing lookup as a named accessible region.
 const loyalty=$('loyaltyLookup');if(loyalty){loyalty.setAttribute('aria-label','باشگاه مشتریان رام‌تک و استعلام امتیاز');const result=$('loyaltyResult');if(result){result.setAttribute('role','status');result.setAttribute('aria-live','polite');}}
 // 10) Installable mobile experience: show install only after browser confirms support.
 let installEvent=null;const installButton=document.createElement('button');installButton.type='button';installButton.id='rt3InstallApp';installButton.hidden=true;installButton.innerHTML='<span aria-hidden="true">⬇</span><span>نصب اپ رام‌تک</span>';
 const actions=document.querySelector('.head-actions')||document.querySelector('header .wrap');if(actions){actions.appendChild(installButton);installButton.setAttribute('aria-label','نصب اپلیکیشن رام‌تک');}
 const isStandalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 if(isStandalone())installButton.hidden=true;
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;if(!isStandalone())installButton.hidden=false;});
 installButton.addEventListener('click',async()=>{if(!installEvent)return;installButton.disabled=true;try{installEvent.prompt();await installEvent.userChoice;installEvent=null;installButton.hidden=true;}catch(_){/* Browser owns install feedback. */}finally{installButton.disabled=false;}});
 window.addEventListener('appinstalled',()=>{installEvent=null;installButton.hidden=true;});
});
})();
