(()=>{'use strict';
const terms=['برای خرید راهنمایی میخواهم','برای خرید راهنمایی می‌خواهم','برای خرید راهنمایی می خواهم'];
function clean(s){return (s||'').replace(/[\u200c\u200f\u200e]/g,'').replace(/\s+/g,' ').trim()}
function hideGuide(){
 const nodes=document.querySelectorAll('body *');
 for(const el of nodes){
  if(el.children.length>2)continue;
  const t=clean(el.textContent);
  if(!terms.some(x=>t===clean(x)||t.includes(clean(x))))continue;
  let target=el;
  for(let n=0;n<3&&target.parentElement&&target.parentElement!==document.body;n++){
   if(target.matches('a,button,[role="button"]'))break;
   target=target.parentElement;
   if(target.matches('a,button,[role="button"]'))break;
  }
  target.style.setProperty('display','none','important');
  target.setAttribute('aria-hidden','true');
 }
}
hideGuide();
new MutationObserver(hideGuide).observe(document.documentElement,{childList:true,subtree:true,characterData:true});
})();