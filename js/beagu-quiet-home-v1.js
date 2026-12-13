/* Home feed first, desktop only. Move the original controls; no clones,
   new network requests, storage, authorization or navigation changes. */
(function(root){
'use strict';
const doc=root.document,html=doc.documentElement;
const hero=doc.querySelector('body.beagu-minimal-home .beagu-landing-hero');
const title=doc.getElementById('beaguLandingTitle'),form=doc.querySelector('.beagu-home-school-search');
const toolbar=doc.getElementById('beaguUnifiedToolbar'),discovery=doc.getElementById('beaguUnifiedDiscovery');
const header=doc.querySelector('body.beagu-minimal-home > .beagu-unified-header');
const inner=header?.querySelector('.beagu-unified-inner');
if(!hero||!title||!form||!toolbar||!discovery||!inner||!root.matchMedia)return;
const wide=root.matchMedia('(min-width:769px)'),bar=doc.createElement('div');
bar.className='beagu-home-topbar-content';
function measure(){
 if(wide.matches&&bar.isConnected)html.style.setProperty('--beagu-home-topbar-height',Math.ceil(header.getBoundingClientRect().height)+'px');
 else html.style.removeProperty('--beagu-home-topbar-height');
}
function place(){
 const active=doc.activeElement,focused=title.contains(active)||form.contains(active)||toolbar.contains(active);
 if(wide.matches){
  if(!bar.isConnected)inner.prepend(bar);
  if(title.parentElement!==bar)bar.append(title);
  if(form.parentElement!==bar)bar.append(form);
  if(discovery.firstElementChild!==toolbar)discovery.prepend(toolbar);
  html.dataset.homeFeedFirst='1';
 }else{
  if(title.parentElement!==hero)hero.prepend(title);
  if(form.parentElement!==hero)title.after(form);
  if(toolbar.parentElement!==hero)hero.append(toolbar);
  bar.remove();delete html.dataset.homeFeedFirst;
 }
 if(focused&&active.isConnected&&doc.activeElement!==active)active.focus({preventScroll:true});
 measure();
 root.BeaguDetailRails?.sync(toolbar);
}
if(wide.addEventListener)wide.addEventListener('change',place);else wide.addListener?.(place);
root.addEventListener('resize',measure);
root.addEventListener('load',place,{once:true});
root.addEventListener('pageshow',place);
if(typeof root.ResizeObserver==='function'){const observer=new root.ResizeObserver(measure);observer.observe(header);}
place();
// Search from a scrolled sticky header must expose results at the top,
// including when the user returns via the browser's back/forward cache.
let wasQuery=html.dataset.unifiedQuery==='1';
root.addEventListener('beagu:unified-state',()=>{
 const query=html.dataset.unifiedQuery==='1',started=query&&!wasQuery;
 wasQuery=query;
 if(started&&wide.matches)root.requestAnimationFrame(()=>{
  if(wide.matches&&html.dataset.unifiedQuery==='1')root.scrollTo({top:0,behavior:'instant'});
 });
});
})(window);
