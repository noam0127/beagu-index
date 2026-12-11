/* DEV-0728: layout only; reuse the existing toolbar DOM, listeners and selected state. */
(function(root){
'use strict';
const doc=root.document,hero=doc.querySelector('body.beagu-minimal-home .beagu-landing-hero'),toolbar=doc.getElementById('beaguUnifiedToolbar'),discovery=doc.getElementById('beaguUnifiedDiscovery'),subfilters=doc.getElementById('beaguUnifiedSubfilters');
if(!hero||!toolbar||!discovery||!subfilters)return;
const wide=root.matchMedia('(min-width:769px)');
function place(){
 const parent=wide.matches?discovery:hero,active=doc.activeElement;
 if(toolbar.parentElement!==parent){
  if(wide.matches)discovery.insertBefore(toolbar,subfilters);else hero.append(toolbar);
  if(active&&toolbar.contains(active))active.focus({preventScroll:true});
 }
 if(wide.matches){
  const top=Math.max(0,hero.getBoundingClientRect().top+root.scrollY);
  hero.style.setProperty('--beagu-quiet-home-top',Math.ceil(top)+'px');
 }else hero.style.removeProperty('--beagu-quiet-home-top');
 root.BeaguDetailRails?.sync(toolbar);
}
wide.addEventListener?.('change',place);
root.addEventListener('resize',place);
root.addEventListener('load',place,{once:true});
place();
})(window);
