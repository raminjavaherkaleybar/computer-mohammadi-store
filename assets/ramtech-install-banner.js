(()=>{'use strict';
let deferredPrompt=null;
const KEY='rtInstallBannerDismissed';
function isStandalone(){return window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true;}
function showHelp(){
 const ios=/iphone|ipad|ipod/i.test(navigator.userAgent);
 const samsung=/samsungbrowser/i.test(navigator.userAgent);
 let message;
 if(ios){
  message='برای نصب رام‌تک: دکمه اشتراک‌گذاری مرورگر را بزنید، سپس «افزودن به صفحه اصلی» را انتخاب کنید.';
 }else if(samsung){
  message='برای نصب رام‌تک: منوی مرورگر (سه‌خط یا سه‌نقطه) را باز کنید و «افزودن صفحه به» یا «نصب برنامه» را انتخاب کنید.';
 }else{
  message='برای نصب رام‌تک: منوی مرورگر (سه‌نقطه) را باز کنید و گزینه «نصب برنامه» یا «افزودن به صفحه اصلی» را بزنید.';
 }
 window.alert(message);
}
function mount(){
 if(isStandalone())return;
 try{if(sessionStorage.getItem(KEY)==='1')return;}catch(_){}
 if(document.getElementById('rtInstallBanner'))return;
 const banner=document.createElement('aside');
 banner.id='rtInstallBanner';banner.setAttribute('aria-label','نصب اپلیکیشن رام‌تک');
 banner.innerHTML='<div class="rt-install-inner"><div class="rt-install-brand"><img class="rt-install-icon" src="./assets/ram-tech-app-icon.svg" alt=""><div class="rt-install-copy"><strong>فروشگاه رام‌تک همیشه همراه شما</strong><span>نصب کنید و دفعه بعد با آیکون رام‌تک مستقیم وارد فروشگاه شوید</span></div></div><div class="rt-install-actions"><button class="rt-install-button" type="button">⬇ نصب اپلیکیشن</button><button class="rt-install-close" type="button" aria-label="بستن نوار نصب">×</button></div></div>';
 const anchor=document.querySelector('.topline')||document.querySelector('header')||document.body;
 anchor.parentNode.insertBefore(banner,anchor);
 const installButton=banner.querySelector('.rt-install-button');
 installButton.addEventListener('click',async()=>{
  if(deferredPrompt){
   deferredPrompt.prompt();
   try{await deferredPrompt.userChoice;}catch(_){}
   deferredPrompt=null;
   if(isStandalone())banner.remove();
  }else showHelp();
 });
 banner.querySelector('.rt-install-close').addEventListener('click',()=>{
  banner.remove();try{sessionStorage.setItem(KEY,'1')}catch(_){}
 });
 window.addEventListener('appinstalled',()=>banner.remove(),{once:true});
}
window.addEventListener('beforeinstallprompt',event=>{
 event.preventDefault();deferredPrompt=event;
 const button=document.querySelector('#rtInstallBanner .rt-install-button');
 if(button)button.textContent='⬇ نصب اپلیکیشن';
});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
