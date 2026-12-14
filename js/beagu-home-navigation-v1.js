/* Home shell only: one search, one discovery row, existing service links. */
(function(root){
'use strict';
const doc=root.document,html=doc.documentElement,body=doc.body;
if(!body?.classList.contains('beagu-minimal-home')||!root.matchMedia||html.dataset.homeNavigation==='1')return;
const header=body.querySelector(':scope > .beagu-unified-header'),inner=header?.querySelector('.beagu-unified-inner');
const hero=doc.querySelector('.beagu-landing-hero'),title=doc.getElementById('beaguLandingTitle'),form=doc.querySelector('.beagu-home-school-search'),toolbar=doc.getElementById('beaguUnifiedToolbar'),discovery=doc.getElementById('beaguUnifiedDiscovery'),nav=doc.getElementById('beagu-primary-nav');
if(!header||!inner||!hero||!title||!form||!toolbar||!discovery||!nav)return;
const wide=root.matchMedia('(min-width:769px)'),roomy=root.matchMedia('(min-width:1280px)');
const elem=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
const paths={settings:'M4 7h4m4 0h8M4 17h8m4 0h4M8 4v6M16 14v6M4 12h10m4 0h2M14 9v6',menu:'M4 6h16M4 12h16M4 18h16',home:'M3 11l9-8 9 8v10h-6v-7H9v7H3z',history:'M3 12a9 9 0 1 0 2.64-6.36L3 8M3 3v5h5M12 7v5l4 2',compare:'M3 4h7v16H3zM14 4h7v16h-7z',chart:'M3 21h18M6 17V9m6 8V3m6 14v-6',report:'M5 3h14v18H5zM8 7h8M8 11h8M8 15h5',trophy:'M8 21h8m-4-4v4M7 3h10v7a5 5 0 0 1-10 0zM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4',type:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',play:'M6 6h12a4 4 0 0 1 4 4v6a3 3 0 0 1-5 2l-3-2h-4l-3 2a3 3 0 0 1-5-2v-6a4 4 0 0 1 4-4zM8 9v6m-3-3h6m5-1h.01m3 3h.01',check:'M4 4h16v16H4zM8 12l3 3 5-6',info:'M12 11v6M12 7h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',search:'M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16m6 14 4 4',video:'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2m5 4 6 3-6 3z'};
function icon(name){const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');for(const [k,v]of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))svg.setAttribute(k,v);const p=doc.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',paths[name]||paths.info);svg.append(p);return svg;}
const routes=[['index.html','홈','home'],['recent-schools.html','기록 보기','history'],['statistics.html','학교 비교','compare'],['survey.html','참여 통계','chart'],['culture-reports.html','교직문화 리포트','report'],['honor-hall.html','명예의 전당','trophy'],['school-mbti.html','학교 MBTI','type'],['games.html','플레이','play'],['challenge.html','챌린지','check']];
const originals=Array.from(nav.querySelectorAll('a[href]')),used=new Set();
for(const [href,label,key]of routes){let a=originals.find(n=>n.getAttribute('href')===href);if(!a){a=elem('a');a.href=href;}used.add(a);a.classList.remove('beagu-human-nav-extra');a.classList.add('beagu-home-service-link');a.dataset.v120Menu='card';a.dataset.homeService=key;a.setAttribute('aria-label',label);a.title=label;a.replaceChildren(icon(key),elem('span','beagu-home-service-label',label));if(href==='index.html')a.setAttribute('aria-current','page');nav.append(a);}
const secondary=elem('details','beagu-home-service-more'),summary=elem('summary');summary.setAttribute('aria-label','안내 및 자료');summary.title='안내 및 자료';summary.append(icon('info'),elem('span','beagu-home-service-label','안내 및 자료'));secondary.append(summary);
for(const a of originals){if(used.has(a))continue;const href=a.getAttribute('href'),label=(a.getAttribute('aria-label')||a.textContent||'안내').replace(/\s+/g,' ').trim();a.classList.remove('beagu-human-nav-extra');a.classList.add('beagu-home-service-link');a.dataset.v120Menu='card';a.title=label;a.setAttribute('aria-label',label);a.replaceChildren(icon(href?.includes('youtube.com')?'video':href==='search.html'?'search':'info'),elem('span','beagu-home-service-label',label));secondary.append(a);}
nav.append(secondary);nav.classList.add('beagu-home-service-nav');nav.setAttribute('aria-label','배구지수 서비스 메뉴');
const desktopToggle=elem('button','beagu-home-sidebar-toggle');desktopToggle.id='beaguHomeSidebarToggle';desktopToggle.type='button';desktopToggle.append(icon('menu'));desktopToggle.setAttribute('aria-controls',nav.id);inner.prepend(desktopToggle);
const bar=elem('div','beagu-home-topbar-content'),actions=elem('div','beagu-home-header-actions');inner.append(actions);
const history=doc.getElementById('beaguHomeHistoryLink');if(history){history.setAttribute('aria-label','기록 보기');history.title='기록 보기';history.replaceChildren(icon('history'),elem('span','beagu-home-visually-hidden','기록 보기'));actions.append(history);}
// Keep the original controls and listeners while the mobile drawer is recreated.
const settings=doc.getElementById('beaguUnifiedSettings');
if(settings){settings.classList.add('beagu-home-personal-settings');const label=settings.querySelector('summary');if(label){label.setAttribute('aria-label','추천 설정');label.title='추천 설정';label.replaceChildren(icon('settings'),elem('span','beagu-home-service-label','추천 설정'));}}
let userSized=false,collapsed=!roomy.matches;
function sidebar(){html.dataset.homeSidebarCollapsed=collapsed?'1':'0';desktopToggle.setAttribute('aria-expanded',String(!collapsed));desktopToggle.setAttribute('aria-label',collapsed?'서비스 메뉴 펼치기':'서비스 메뉴 접기');desktopToggle.title=collapsed?'메뉴 펼치기':'메뉴 접기';if(collapsed){secondary.open=false;if(wide.matches&&settings)settings.open=false;}}
desktopToggle.addEventListener('click',()=>{collapsed=!collapsed;userSized=true;sidebar();});
nav.addEventListener('keydown',e=>{if(e.key==='Escape'&&wide.matches&&!collapsed){e.preventDefault();collapsed=true;userSized=true;sidebar();desktopToggle.focus({preventScroll:true});}});
secondary.addEventListener('toggle',()=>{if(secondary.open&&collapsed){collapsed=false;userSized=true;sidebar();}});
settings?.addEventListener('toggle',()=>{if(settings.open&&wide.matches&&collapsed){collapsed=false;userSized=true;sidebar();}});
function measure(){html.style.setProperty('--beagu-home-topbar-height',Math.ceil(header.getBoundingClientRect().height)+'px');}
function updatePocket(){const drawer=doc.getElementById('beaguPocketDrawer');if(!drawer)return;const recent=drawer.querySelector('[data-pocket-route="recent"]');if(recent&&recent.textContent!=='기록 보기'){recent.replaceChildren(icon('history'),doc.createTextNode('기록 보기'));recent.setAttribute('aria-label','기록 보기');}const group=drawer.querySelector('nav section');if(group&&!drawer.querySelector('[data-pocket-route="report"]')){const a=elem('a');a.href='culture-reports.html';a.dataset.pocketRoute='report';a.append(icon('report'),doc.createTextNode('교직문화 리포트'));group.append(a);}}
function place(){
 const active=doc.activeElement,focused=title.contains(active)||form.contains(active)||toolbar.contains(active)||nav.contains(active)||settings?.contains(active);
 // The legacy launcher stays mobile-only on this page; desktop owns a sidebar.
 inner.classList.toggle('beagu-nav-compact',!wide.matches);inner.dataset.v120Mobile=String(!wide.matches);
 for(const toggle of inner.querySelectorAll('#beagu-nav-toggle,#beagu-pocket-toggle'))if(toggle.dataset.homeIcon!=='1'){toggle.replaceChildren(icon('menu'));toggle.dataset.homeIcon='1';}
 const badge=inner.querySelector('.beagu-level-state-container');if(badge&&badge.parentElement!==actions)actions.append(badge);
 if(!bar.isConnected)desktopToggle.after(bar);
 if(title.parentElement!==bar)bar.append(title);
 if(wide.matches){if(form.parentElement!==bar)bar.append(form);if(discovery.firstElementChild!==toolbar)discovery.prepend(toolbar);html.dataset.homeFeedFirst='1';}
 else{if(form.parentElement!==hero)hero.prepend(form);if(toolbar.parentElement!==hero)hero.append(toolbar);delete html.dataset.homeFeedFirst;updatePocket();}
 if(settings){const target=wide.matches?nav:(doc.querySelector('#beaguPocketDrawer .beagu-pocket-panel')||nav);if(settings.parentElement!==target)target.append(settings);}
 if(!userSized)collapsed=!roomy.matches;sidebar();
 if(wide.matches&&active?.id==='beagu-nav-toggle')desktopToggle.focus({preventScroll:true});else if(!wide.matches&&active===desktopToggle)(doc.getElementById('beagu-pocket-toggle')||doc.getElementById('beagu-nav-toggle'))?.focus({preventScroll:true});else if(focused&&active.isConnected&&doc.activeElement!==active)active.focus({preventScroll:true});measure();
}
html.dataset.homeNavigation='1';
if(wide.addEventListener){wide.addEventListener('change',place);roomy.addEventListener('change',place);}else{wide.addListener(place);roomy.addListener(place);}
root.addEventListener('resize',measure);root.addEventListener('load',place,{once:true});root.addEventListener('pageshow',place);
if(root.ResizeObserver)new root.ResizeObserver(measure).observe(header);
let wasQuery=html.dataset.unifiedQuery==='1';root.addEventListener('beagu:unified-state',()=>{const query=html.dataset.unifiedQuery==='1';if(query&&!wasQuery)root.requestAnimationFrame(()=>root.scrollTo({top:0,behavior:'instant'}));wasQuery=query;});
place();
})(window);
