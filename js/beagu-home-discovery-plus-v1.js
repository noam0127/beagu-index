/* Home discovery plus: the report shelf stays above the school feed, while
 * menu and game recommendations are mixed into the feed itself at a random
 * slot -- one exploration-form card each on mobile, one horizontal row among
 * the desktop topic rows. A distinct menu/article group still serves
 * confirmed searches only. Reports come solely from the public
 * publications/human/index.json list; nothing here reads protected data or
 * personal records. */
(function(root){
'use strict';
const MENU_NOTES={
 'index.html':'학교와 지역을 찾아보세요.',
 'search.html':'교육지원청·교육청 단위로 살펴보세요.',
 'statistics.html':'학교를 나란히 놓고 비교해 보세요.',
 'culture-reports.html':'조사로 읽는 교직문화 이야기예요.',
 'faq.html':'자주 묻는 질문과 답변이에요.',
 'challenge.html':'참여 기록과 도전 과제를 확인하세요.',
 'games.html':'선생님배구와 험난한 교직생활을 만나세요.',
 'about.html':'배구지수 소개와 이용 안내예요.',
 'ai-guide.html':'AI로 배구지수 자료를 활용하는 방법이에요.',
 'survey.html':'2026년 조사에 참여하세요.',
 'methodology.html':'지표를 읽는 방법과 한계를 안내해요.',
 'release-policy.html':'자료 공개 기준과 정책이에요.'
};
const GAMES=[
 {kind:'게임',title:'선생님배구 1.0',description:'대표할 학교를 고르고, 상대보다 먼저 25점을 내 보세요.',
  href:'teacher-volleyball-duel.html',meta:'스포츠 · Lv.0 이상 · 다른 사람과 대결 가능',
  recordHref:'arcade-history.html?game=volleyball_25',recordLabel:'명예의 전당'},
 {kind:'게임',title:'험난한 교직생활',description:'24세에 임용된 선생님이 62세 정년까지 달릴 수 있도록 장애물을 피하세요.',
  href:'teacher-run.html',meta:'액션 · Lv.1 이상 · 인증 필요',
  recordHref:'arcade-history.html?game=teacher_run_retirement',recordLabel:'기록 보기'}
];
const normalize=s=>String(s||'').normalize('NFKC').replace(/[\s·・]/g,'').toLocaleLowerCase('ko');
// Only same-site public URLs from the published index may become links.
function publicHref(url,base){
 try{
  const u=new URL(String(url||''),base);
  if(u.protocol!=='https:'&&u.protocol!=='http:')return null;
  if(u.hostname!=='baeguindex.com'&&u.origin!==new URL(base).origin)return null;
  return (u.pathname.replace(/^\//,'')||'index.html')+u.search+u.hash;
 }catch{return null;}
}
function reportItems(payload,base){
 const items=Array.isArray(payload?.items)?payload.items:[];
 return items.filter(i=>i&&i.category==='report'&&typeof i.title==='string'&&i.title.trim())
  .map(i=>({kind:'교직문화 리포트',title:i.title.trim(),href:publicHref(i.url,base),
   meta:typeof i.published_at==='string'?i.published_at.slice(0,10):''}))
  .filter(i=>i.href)
  .sort((a,b)=>b.meta.localeCompare(a.meta)||a.title.localeCompare(b.title,'ko'));
}
function menuItems(links){
 return links.filter(l=>l&&typeof l.title==='string'&&l.title.trim()&&typeof l.href==='string'&&l.href)
  .map(l=>({kind:'메뉴',title:l.title.trim(),href:l.href,current:l.current===true,
   description:MENU_NOTES[l.href.split(/[?#]/)[0].split('/').pop()]||'배구지수 메뉴로 이동해요.'}));
}
// Confirmed-search matches: menu, game and report titles only.
function searchMatches(query,menus,reports){
 const term=normalize(query);
 if(!term)return [];
 const pool=[...menus,...GAMES.map(g=>({kind:g.kind,title:g.title,href:g.href,description:g.description})),
  ...reports.map(r=>({kind:r.kind,title:r.title,href:r.href,description:r.meta?r.meta+' 발행':''}))];
 const kindOrder={'메뉴':0,'게임':1,'교직문화 리포트':2};
 return pool.map(item=>{
   const title=normalize(item.title);
   const score=title===term?3:title.startsWith(term)?2:title.includes(term)?1:0;
   return {item,score};
  }).filter(x=>x.score>0)
  .sort((a,b)=>b.score-a.score||kindOrder[a.item.kind]-kindOrder[b.item.kind]||
   a.item.title.localeCompare(b.item.title,'ko'))
  .slice(0,12).map(x=>x.item);
}
// Menu/game recommendations use the school-exploration editorial form
// (small category, question title, description, underlined CTA), never the
// school/office/province/national feed-card form.
const MENU_GUIDES={
 'index.html':['학교 탐색','학교와 지역을 찾아볼까요?','학교와 지역 검색하기'],
 'search.html':['지역 탐색','교육지원청·교육청 단위로 살펴볼까요?','지역 살펴보기'],
 'statistics.html':['학교 탐색','관심 있는 학교를 비교해 볼까요?','학교 비교하기'],
 'culture-reports.html':['교직문화','교직문화 이야기를 읽어 볼까요?','리포트 읽어보기'],
 'faq.html':['안내','궁금한 점이 있으신가요?','Q&A 보기'],
 'challenge.html':['함께하기','오늘의 도전 과제를 확인해 볼까요?','챌린지 보기'],
 'games.html':['함께하기','잠깐 쉬며 놀아 볼까요?','플레이 둘러보기'],
 'about.html':['안내','배구지수가 궁금하신가요?','안내 보기'],
 'ai-guide.html':['자료 활용','AI로 배구지수 자료를 활용해 볼까요?','AI 활용 방법 보기'],
 'survey.html':['함께하기','2026년 조사에 참여해 볼까요?','조사 참여하기'],
 'methodology.html':['자료 해석','배구지수는 어떻게 읽을까요?','자료 해석 읽기'],
 'release-policy.html':['안내','자료 공개 기준이 궁금하신가요?','공개 정책 보기']
};
const GAME_GUIDES={
 '선생님배구 1.0':['선생님배구 한 판 어떠세요?','선생님배구 시작하기'],
 '험난한 교직생활':['정년까지 달려 볼까요?','험난한 교직생활 시작하기']
};
function explorationItems(menus){
 const menu=menus.filter(m=>!m.current).map(m=>{
  const file=m.href.split(/[?#]/)[0].split('/').pop();
  const guide=MENU_GUIDES[file];
  return {id:'menu-'+(file||m.title),group:'menu',
   kind:'배구지수 · '+(guide?guide[0]:'메뉴 탐색'),
   title:guide?guide[1]:m.title+' 메뉴를 둘러볼까요?',
   description:m.description,href:m.href,cta:guide?guide[2]:m.title+' 바로가기'};
 });
 const games=GAMES.map(g=>{
  const guide=GAME_GUIDES[g.title]||[g.title+' 해 볼까요?',g.title+' 시작하기'];
  return {id:'game-'+g.href,group:'game',kind:'배구지수 · 게임 탐색',
   title:guide[0],description:g.description+' '+g.meta,href:g.href,cta:guide[1],
   recordHref:g.recordHref,recordLabel:g.recordLabel};
 });
 return [...menu,...games];
}
function shuffled(items,random=Math.random){
 const list=[...items];
 for(let i=list.length-1;i>0;i--){
  const j=Math.min(i,Math.max(0,Math.floor(random()*(i+1))));
  [list[i],list[j]]=[list[j],list[i]];
 }
 return list;
}
// Random feed slots, never the very top: mobile cards sit after the
// 3rd-7th and then a further 4-8 feed cards; the desktop row sits after
// the 1st-3rd topic row.
function placementSlots(random=Math.random){
 const menuAfter=3+Math.floor(random()*5);
 return {menuAfter,gameAfter:menuAfter+4+Math.floor(random()*5),
  rowAfter:1+Math.floor(random()*3)};
}
const api={normalize,publicHref,reportItems,menuItems,searchMatches,games:GAMES,
 explorationItems,shuffled,placementSlots};
if(typeof module==='object'&&module.exports)module.exports=api;
if(!root?.document)return;
const doc=root.document,html=doc.documentElement;
const grid=doc.getElementById('beaguUnifiedCards'),input=doc.getElementById('homeSchoolSearch'),
 form=doc.querySelector('.beagu-home-school-search'),nav=doc.getElementById('beagu-primary-nav');
if(!grid||!input||!form||!doc.body.classList.contains('beagu-minimal-home'))return;
const element=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
function card(item){
 const a=element('a','discovery-plus-card');
 a.href=item.href;
 if(/^https?:\/\//.test(item.href)){a.target='_blank';a.rel='noopener noreferrer';}
 const kind=element('span','discovery-plus-kind',item.kind);
 const title=element('strong','discovery-plus-title',item.title);
 const desc=element('span','discovery-plus-desc',item.description||item.meta||'');
 a.append(kind,title,desc);
 if(item.meta&&item.description)a.append(element('span','discovery-plus-meta',item.meta));
 return a;
}
function row(id,title,description,items){
 const section=element('section','discovery-plus-row');
 section.dataset.discoveryPlusRow=id;
 const header=element('header','discovery-plus-header');
 header.append(element('h3','discovery-plus-row-title',title),element('p','discovery-plus-row-desc',description));
 const track=element('div','discovery-plus-track');
 track.tabIndex=0;track.setAttribute('role','group');track.setAttribute('aria-label',title+' 가로 목록');
 for(const item of items)track.append(card(item));
 section.append(header,track);
 return section;
}
const menus=menuItems(nav?[...nav.querySelectorAll('a')].map(a=>({
 title:a.textContent,href:a.getAttribute('href')||'',current:a.getAttribute('aria-current')==='page'})):[]);
const section=element('section','discovery-plus');
section.id='beaguDiscoveryPlus';
section.setAttribute('aria-labelledby','beaguDiscoveryPlusTitle');
const head=element('div','discovery-plus-head');
const heading=element('h2','discovery-plus-heading','새로운 학교 발견');
heading.id='beaguDiscoveryPlusTitle';
head.append(heading,element('p','discovery-plus-note','공개된 교직문화 리포트를 모아 봤어요. 메뉴와 게임은 피드 속에서 만나요.'));
section.append(head);
const reportRow=row('reports','교직문화 리포트','공개된 리포트 중 최근 글을 모았어요.',[]);
reportRow.hidden=true;
section.append(reportRow);
grid.before(section);
// Menu/game recommendations mixed into the feed at a random slot, in the
// school-exploration editorial form. Mobile gets one menu card and one game
// card between feed cards; desktop keeps one horizontal row, placed after a
// random early topic row instead of fixed at the top.
const recommendations=shuffled(explorationItems(menus));
const slots=placementSlots();
function explorationCard(item){
 const article=element('article','beagu-editorial-card discovery-plus-editorial');
 article.dataset.discoveryPlusRec=item.group;
 const kind=element('p','beagu-editorial-kind',item.kind);
 const title=element('h3','beagu-editorial-title',item.title);
 const body=element('p','beagu-editorial-body',item.description);
 const link=element('a','beagu-editorial-link',item.cta);
 link.href=item.href;
 if(/^https?:\/\//.test(item.href)){link.target='_blank';link.rel='noopener noreferrer';}
 article.append(kind,title,body,link);
 if(item.recordHref){
  const record=element('a','discovery-plus-record',item.recordLabel);
  record.href=item.recordHref;
  article.append(record);
 }
 return article;
}
const mobileCards=[
 {item:recommendations.find(i=>i.group==='menu'),after:slots.menuAfter},
 {item:recommendations.find(i=>i.group==='game'),after:slots.gameAfter}
].filter(x=>x.item).map(x=>({node:explorationCard(x.item),after:x.after}));
const desktopRow=element('section','discovery-plus-row discovery-plus-mixed-row');
desktopRow.dataset.discoveryPlusRow='menu-games';
const desktopHeader=element('header','discovery-plus-header');
desktopHeader.append(element('h3','discovery-plus-row-title','메뉴·게임 추천'),
 element('p','discovery-plus-row-desc','피드 속에서 만나는 배구지수 메뉴와 게임이에요.'));
const desktopTrack=element('div','discovery-plus-track');
desktopTrack.tabIndex=0;desktopTrack.setAttribute('role','group');
desktopTrack.setAttribute('aria-label','메뉴·게임 추천 가로 목록');
for(const item of recommendations)desktopTrack.append(explorationCard(item));
desktopRow.append(desktopHeader,desktopTrack);
const mobileQuery=root.matchMedia('(max-width:768px)');
let placing=false,placeQueued=false;
function placeAfter(node,anchor){
 if(!anchor){if(node.parentNode===grid)node.remove();return;}
 if(anchor.nextElementSibling===node)return;
 // A feed update must not move a recommendation link being used.
 if(node.parentNode===grid&&doc.activeElement&&node.contains(doc.activeElement))return;
 grid.insertBefore(node,anchor.nextElementSibling);
}
function placeRecommendations(){
 if(placing){placeQueued=true;return;}
 placing=true;
 try{
  const hidden=!!confirmedQ||html.dataset.unifiedQuery==='1';
  if(hidden||mobileQuery.matches){
   if(desktopRow.parentNode===grid)desktopRow.remove();
  }
  if(hidden||!mobileQuery.matches){
   for(const {node}of mobileCards)if(node.parentNode===grid)node.remove();
  }
  if(hidden)return;
  if(mobileQuery.matches){
   const entities=[...grid.children].filter(n=>!n.hidden&&
    ['school','region'].includes(n.dataset?.unifiedSource));
   for(const {node,after}of mobileCards)placeAfter(node,entities[after-1]);
  }else{
   const rows=[...grid.children].filter(n=>n.classList?.contains('home-topic-row'));
   if(rows.length)placeAfter(desktopRow,rows[Math.min(slots.rowAfter,rows.length)-1]);
   else{
    // Topic rows not ready yet: keep the row in the card feed, not on top.
    const entities=[...grid.children].filter(n=>!n.hidden&&
     ['school','region'].includes(n.dataset?.unifiedSource));
    placeAfter(desktopRow,entities[Math.min(8,entities.length)-1]);
   }
  }
 }finally{
  placing=false;
  if(placeQueued){placeQueued=false;placeRecommendations();}
 }
}
let placeFrame=0;
function schedulePlacement(){
 if(placeFrame)return;
 placeFrame=root.requestAnimationFrame(()=>{placeFrame=0;placeRecommendations();});
}
if(typeof root.MutationObserver==='function'){
 new root.MutationObserver(schedulePlacement).observe(grid,{childList:true});
 new root.MutationObserver(schedulePlacement).observe(html,
  {attributes:true,attributeFilter:['data-unified-query','data-unified-mode','data-home-topic-rows']});
}
if(mobileQuery.addEventListener)mobileQuery.addEventListener('change',schedulePlacement);
else mobileQuery.addListener?.(schedulePlacement);
root.addEventListener('beagu:home-topic-mode',schedulePlacement);
// Distinct confirmed-search group, separate from school basic cards.
const group=element('section','discovery-plus-search');
group.id='beaguDiscoverySearchGroup';
group.setAttribute('aria-labelledby','beaguDiscoverySearchTitle');
group.hidden=true;
grid.before(group);
let reports=[],reportsPromise=null,confirmedQ='',restoring=false;
function loadReports(){
 if(!reportsPromise)reportsPromise=root.fetch('publications/human/index.json',{cache:'default'})
  .then(r=>{if(!r.ok)throw Error('PUBLIC_INDEX_UNAVAILABLE');return r.json();})
  .then(payload=>{
   reports=reportItems(payload,root.location.href);
   const track=reportRow.querySelector('.discovery-plus-track');
   track.replaceChildren(...reports.slice(0,10).map(r=>card({...r,description:r.meta?r.meta+' 발행':''})));
   reportRow.hidden=reports.length===0;
   if(confirmedQ)renderGroup(confirmedQ);
   return reports;
  }).catch(()=>{reportsPromise=null;return reports;});
 return reportsPromise;
}
function renderGroup(q){
 const matches=searchMatches(q,menus,reports);
 group.replaceChildren();
 if(!matches.length){group.hidden=true;return;}
 const title=element('h2','discovery-plus-search-title','메뉴·글');
 title.id='beaguDiscoverySearchTitle';
 const list=element('div','discovery-plus-search-list');
 for(const item of matches)list.append(card(item));
 group.append(title,list);
 group.hidden=false;
}
function clearGroup(){confirmedQ='';group.hidden=true;group.replaceChildren();}
function syncVisibility(){
 section.hidden=!!confirmedQ||html.dataset.unifiedQuery==='1';
 schedulePlacement();
}
function confirm(q,push){
 confirmedQ=q;
 syncVisibility();
 renderGroup(q);
 void loadReports();
schedulePlacement();
 if(push&&!restoring){
  const url=new URL(root.location.href);
  url.searchParams.set('q',q);url.hash='';
  if(root.history.state?.beaguDiscoverySearch!==q)
   root.history.pushState({beaguDiscoverySearch:q},'',url);
 }
}
// Capture on document so region-mode submits (which stop form listeners)
// still confirm the menu/article group.
doc.addEventListener('submit',e=>{
 if(e.target!==form)return;
 const q=input.value.trim().slice(0,80);
 if(q)confirm(q,true);else{clearGroup();syncVisibility();}
},true);
// Typing or deleting returns to the feed: no group, shelves visible again.
input.addEventListener('input',()=>{if(restoring)return;clearGroup();syncVisibility();});
root.addEventListener('beagu:unified-state',syncVisibility);
root.addEventListener('popstate',e=>{
 const q=typeof e.state?.beaguDiscoverySearch==='string'?e.state.beaguDiscoverySearch:'';
 if(q){
  if(q===confirmedQ)return;
  restoring=true;
  input.value=q;
  confirm(q,false);
  form.requestSubmit();
  restoring=false;
 }else if(confirmedQ){
  clearGroup();
  if(input.value){input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));}
  syncVisibility();
 }
});
void loadReports();
const initial=(new URLSearchParams(root.location.search).get('q')||'').trim().slice(0,80);
if(initial)confirm(initial,false);
syncVisibility();
root.BeaguHomeDiscoveryPlus=Object.freeze({...api,refreshReports:loadReports});
})(typeof window!=='undefined'?window:null);
