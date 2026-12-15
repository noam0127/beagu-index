/* Home shell only: one search, one discovery row, existing service links. */
(function(root){
'use strict';
const doc=root.document,html=doc.documentElement,body=doc.body;
if(!body?.classList.contains('beagu-minimal-home')||!root.matchMedia||html.dataset.homeNavigation==='1')return;
const header=body.querySelector(':scope > .beagu-unified-header'),inner=header?.querySelector('.beagu-unified-inner');
const hero=doc.querySelector('.beagu-landing-hero'),title=doc.getElementById('beaguLandingTitle'),form=doc.querySelector('.beagu-home-school-search'),toolbar=doc.getElementById('beaguUnifiedToolbar'),discovery=doc.getElementById('beaguUnifiedDiscovery'),nav=doc.getElementById('beagu-primary-nav');
if(!header||!inner||!hero||!title||!form||!toolbar||!discovery||!nav)return;
const mobile=root.BeaguMobileLayout||root.matchMedia('(max-width:768px)');
const elem=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
const desktopToggle=doc.getElementById('beaguHomeSidebarToggle'),icon=root.BeaguHomeServiceIcon;
if(!desktopToggle||!icon)return;
const bar=elem('div','beagu-home-topbar-content'),actions=elem('div','beagu-home-header-actions');inner.append(actions);
const history=doc.getElementById('beaguHomeHistoryLink');if(history){history.setAttribute('aria-label','기록 보기');history.title='기록 보기';history.replaceChildren(icon('history'),elem('span','beagu-home-visually-hidden','기록 보기'));actions.append(history);}
// Keep the original controls and listeners while the mobile drawer is recreated.
const settings=doc.getElementById('beaguUnifiedSettings');
if(settings){settings.classList.add('beagu-home-personal-settings');const label=settings.querySelector('summary');if(label){label.setAttribute('aria-label','추천 설정');label.title='추천 설정';label.replaceChildren(icon('settings'),elem('span','beagu-home-service-label','추천 설정'));}}
const settingsHost=settings?.parentElement;

function place(){
 const active=doc.activeElement,focused=title.contains(active)||form.contains(active)||toolbar.contains(active)||nav.contains(active)||settings?.contains(active);
 // The legacy launcher stays mobile-only on this page; desktop owns a sidebar.
 inner.classList.toggle('beagu-nav-compact',mobile.matches);inner.dataset.v120Mobile=String(mobile.matches);
 // The drawer clones the launcher without its children on a desktop-to-mobile resize.
 for(const toggle of inner.querySelectorAll('#beagu-nav-toggle,#beagu-pocket-toggle')){
  if(!toggle.querySelector(':scope > svg'))toggle.replaceChildren(icon('menu'));
 }
 const badge=inner.querySelector('.beagu-level-state-container');if(badge&&badge.parentElement!==actions)actions.append(badge);
 if(!bar.isConnected)desktopToggle.after(bar);
 if(title.parentElement!==bar)bar.append(title);
 if(!mobile.matches){if(form.parentElement!==bar)bar.append(form);if(discovery.firstElementChild!==toolbar)discovery.prepend(toolbar);html.dataset.homeFeedFirst='1';}
 else{if(form.parentElement!==hero)hero.prepend(form);if(toolbar.parentElement!==hero)hero.append(toolbar);delete html.dataset.homeFeedFirst;}
 if(settings){const target=!mobile.matches?settingsHost:(doc.querySelector('#beaguPocketDrawer .beagu-pocket-panel')||nav);if(!mobile.matches)settings.open=false;if(settings.parentElement!==target)target.append(settings);}
 if(!mobile.matches&&active?.id==='beagu-nav-toggle')desktopToggle.focus({preventScroll:true});else if(mobile.matches&&active===desktopToggle)(doc.getElementById('beagu-pocket-toggle')||doc.getElementById('beagu-nav-toggle'))?.focus({preventScroll:true});else if(focused&&active.isConnected&&doc.activeElement!==active)active.focus({preventScroll:true});
}
html.dataset.homeNavigation='1';
if(mobile.addEventListener){mobile.addEventListener('change',place);}else{mobile.addListener(place);}
root.addEventListener('load',place,{once:true});root.addEventListener('pageshow',place);
let wasQuery=html.dataset.unifiedQuery==='1';root.addEventListener('beagu:unified-state',()=>{const query=html.dataset.unifiedQuery==='1';if(query&&!wasQuery)root.requestAnimationFrame(()=>root.scrollTo({top:0,behavior:'instant'}));wasQuery=query;});
place();
})(window);
