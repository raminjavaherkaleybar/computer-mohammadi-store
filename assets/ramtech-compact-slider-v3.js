(()=>{'use strict';
function init(){
 document.querySelectorAll('[data-rt-slider]').forEach(slider=>{
  if(slider.dataset.readyV3)return;slider.dataset.readyV3='1';
  const slides=Array.from(slider.querySelectorAll('.rt-slide'));
  const dots=Array.from(slider.querySelectorAll('.rt-slider-dots button'));
  const progress=slider.querySelector('.rt-slider-progress span');
  if(!slides.length)return;
  let current=0,timer=null,paused=false;
  const reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Load only the first visible slide immediately; defer the remaining banner images until selected.
  slides.forEach((slide,index)=>{
   slide.querySelectorAll('.rt-slide-visual img').forEach(img=>{
    img.decoding='async';
    if(index!==0 && img.getAttribute('src')){
     img.dataset.rtDeferredSrc=img.getAttribute('src');
     img.removeAttribute('src');
     img.loading='lazy';
    }else{
     img.loading='eager';
     if(!img.complete)img.addEventListener('error',()=>{img.dataset.loadError='true'}, {once:true});
    }
    img.style.setProperty('opacity','1','important');
    img.style.setProperty('visibility','visible','important');
   });
  });
  function show(n){
   current=(n+slides.length)%slides.length;
   slides.forEach((s,i)=>{
    const active=i===current;
    if(active){
     s.querySelectorAll('.rt-slide-visual img[data-rt-deferred-src]').forEach(img=>{
      img.setAttribute('src',img.dataset.rtDeferredSrc);
      delete img.dataset.rtDeferredSrc;
      img.loading='eager';
      img.decoding='async';
     });
    }
    s.classList.toggle('is-active',active);
    s.setAttribute('aria-hidden',active?'false':'true');
    s.style.setProperty('display','grid','important');
    s.style.setProperty('position','absolute','important');
    s.style.setProperty('inset','0','important');
    s.style.setProperty('opacity',active?'1':'0','important');
    s.style.setProperty('visibility',active?'visible':'hidden','important');
    s.style.setProperty('pointer-events',active?'auto':'none','important');
    s.style.setProperty('z-index',active?'3':'0','important');
    s.style.setProperty('transform',active?'translateX(0)':'translateX(0)','important');
    s.querySelectorAll('.rt-slide-copy,.rt-slide-visual').forEach(el=>{
     el.style.setProperty('opacity','1','important');
     el.style.setProperty('visibility','visible','important');
    });
    s.querySelectorAll('.rt-slide-visual img').forEach(img=>{
     img.style.setProperty('display','block','important');
     img.style.setProperty('opacity','1','important');
     img.style.setProperty('visibility','visible','important');
     img.style.setProperty('mix-blend-mode','normal','important');
     img.style.setProperty('filter','drop-shadow(0 14px 18px rgba(0,0,0,.32))','important');
    });
   });
   dots.forEach((d,i)=>{d.classList.toggle('is-active',i===current);if(i===current)d.setAttribute('aria-current','true');else d.removeAttribute('aria-current')});
   if(progress){progress.style.animation='none';void progress.offsetWidth;progress.style.animation=''}
  }
  function stop(){if(timer)clearInterval(timer);timer=null;slider.classList.remove('is-playing')}
  function start(){stop();if(reduced||paused)return;slider.classList.add('is-playing');timer=setInterval(()=>show(current+1),5200)}
  slider.querySelector('.rt-slider-prev')?.addEventListener('click',()=>{show(current-1);start()});
  slider.querySelector('.rt-slider-next')?.addEventListener('click',()=>{show(current+1);start()});
  dots.forEach((d,i)=>d.addEventListener('click',()=>{show(i);start()}));
  slider.addEventListener('mouseenter',()=>{paused=true;stop()});
  slider.addEventListener('mouseleave',()=>{paused=false;start()});
  slider.addEventListener('focusin',()=>{paused=true;stop()});
  slider.addEventListener('focusout',e=>{if(!slider.contains(e.relatedTarget)){paused=false;start()}});
  document.addEventListener('visibilitychange',()=>document.hidden?stop():start());
  show(0);start();
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();