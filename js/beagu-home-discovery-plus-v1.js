/* Home discovery plus: menu, game, report and survey-response
 * recommendations are all mixed into the feed itself at a random slot --
 * one exploration-form card each (menu, game, report, response) between
 * feed cards on mobile, horizontal rows among the desktop topic rows.
 * Nothing is fixed at the top. A distinct menu/article group still serves
 * confirmed searches only. Report cards come solely from the polished
 * guide index (data/guide-index-v1.json); response cards come solely from
 * the reviewed public regional aggregate
 * (data/regional-culture-stories-v1.json survey stories, never the
 * school-profile stories) plus the one reviewed Daegu volleyball
 * aggregate. Unpolished reports, personal responses and small samples are
 * never exposed, and nothing here reads protected data. */
(function(root){
'use strict';
const MENU_NOTES={
 'index.html':'학교 이름이나 지역 이름을 검색창에 입력해 바로 찾아보세요.',
 'search.html':'2급 정교사 비율·남교사 비율·학생 수 등으로 정렬해요.',
 'statistics.html':'학교와 연도를 최대 5쌍까지 비교하고 링크로 보내요.',
 'culture-reports.html':'편지·연구·실전 가이드 세 갈래로 모았어요.',
 'faq.html':'자주 묻는 질문 14가지로 바로 확인해요.',
 'challenge.html':'회원증을 만들고 전용 조사 링크를 받아요.',
 'games.html':'선생님배구는 컴퓨터와도, 사람과도 대전해요.',
 'about.html':'무엇을 할 수 있는지 6가지로 정리했어요.',
 'ai-guide.html':'Lv.2 상담사로 복사→붙여넣기→번호 선택.',
 'survey.html':'참여하면 Lv.1, 역대자료와 하트가 열려요.',
 'methodology.html':'백분위·참여 연도·2급 정교사 비율 3개만 보세요.',
 'release-policy.html':'레벨·회원증·구독·공개 범위를 한 표로 봐요.',
 'honor-hall.html':'참여 연도 훈장과 학교별 명예 기록을 모았어요.',
 'school-mbti.html':'16유형 카드와 네 가지 축으로 학교문화를 읽어요.',
 'recent-schools.html':'최근 살펴본 학교와 챌린지를 모았어요.',
 'guide.html':'9편으로 정리한 실전 사용 가이드예요.',
 'community':'배구지수 소식과 선생님들의 이야기예요.'
};
const GAMES=[
 {kind:'게임',title:'선생님배구 1.0',description:'컴퓨터 또는 전국 선생님과 25점 대결이에요.',
  href:'teacher-volleyball-duel.html',meta:'Lv.0부터',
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
// Only the polished guide articles are exposed as report cards: title,
// description and link all come from data/guide-index-v1.json, the same
// index the report board's guide shelf renders. Unpolished reports
// (publications/human r-articles, studies, CMS posts) never surface here.
function reportItems(payload,base){
 const items=Array.isArray(payload?.items)?payload.items:[];
 return items.filter(i=>i&&typeof i.title==='string'&&i.title.trim()&&
   /^guide-[a-z-]+\.html$/.test(i.url||''))
  .map(i=>({kind:typeof i.kind==='string'&&i.kind?i.kind:'배구지수 · 가이드',
   slug:typeof i.slug==='string'?i.slug:'',title:i.title.trim(),
   href:publicHref(i.url,base),
   description:typeof i.description==='string'?i.description.trim():'',
   cta:typeof i.cta==='string'&&i.cta?i.cta:'읽어보기',
   order:Number.isFinite(i.order)?i.order:999,meta:''}))
  .filter(i=>i.href)
  .sort((a,b)=>a.order-b.order||a.slug.localeCompare(b.slug,'en'));
}
// Survey-response regional features: only the reviewed public aggregate.
// A region without a listed feature is missing evidence, never a low
// score, so every card carries that note beside its year, comparison and
// valid-school evidence.
const RESPONSE_REGIONS=['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
const RESPONSE_KINDS=['recurring','new_2026','current_2026','historical_snapshot'];
const RESPONSE_MISSING_NOTE='여기에 없는 지역이 낮다는 뜻은 아니다. 특징으로 뽑히지 않았을 뿐이에요.';
// Reviewed past aggregate from js/beagu-regional-stories-v2.js (대구 교직원
// 배구, 2023). Only this one historical item joins the feed pool.
const DAEGU_VOLLEYBALL={id:'historical_workload_volleyball_2023_daegu',
 kind:'historical_workload',title:'교직원 배구를 하지 않는다는 응답이 많았어요',
 text:'2023년 ‘안하는 게 당연하다·안한다’를 선택한 응답의 학교별 비율 평균이 다른 지역보다 높았어요. 당시 교직원 배구 활동 빈도에 관한 기록이며, 현재의 스포츠 활동이나 강제성을 직접 측정한 결과는 아니에요.',
 evidence:'2023 대구 90.2% · 다른 지역 71.6% · 유효 학교: 대구 128개교 · 다른 지역 2,599개교 · 출처: 2026-11-18 승인 학교별 선택형 분포, 2026-12-10 재집계',
 years:[2023]};
function responseCard(region,story){
 return {id:'response-'+region+'-'+story.id,group:'response',region,
  kind:'배구지수 · 응답으로 본 '+region,title:story.title.trim(),
  description:story.text.trim(),evidence:story.evidence.trim(),
  years:[...story.years],note:RESPONSE_MISSING_NOTE,
  href:'survey.html?region='+encodeURIComponent(region)+'#tc-region-stories',
  cta:region+' 지역 특징 보기'};
}
function validResponseStory(s){
 return s&&typeof s.id==='string'&&s.id&&RESPONSE_KINDS.includes(s.kind)&&
  typeof s.title==='string'&&s.title.trim()&&s.title.length<=100&&
  typeof s.text==='string'&&s.text.trim()&&s.text.length<=600&&
  typeof s.evidence==='string'&&s.evidence.length<=800&&
  s.evidence.includes('다른 지역')&&s.evidence.includes('유효')&&
  s.evidence.includes('개교')&&Array.isArray(s.years)&&s.years.length>=1&&
  s.years.length<=4&&s.years.every(y=>Number.isInteger(y)&&y>=2023&&y<=2026);
}
function responseItems(payload){
 if(!payload||payload.schema!==2||payload.scope!=='regional_public_stories_v2'||
  !Array.isArray(payload.regions)||payload.regions.length!==17)return [];
 const seen=new Set(),items=[];
 for(const r of payload.regions){
  if(!r||!RESPONSE_REGIONS.includes(r.region)||seen.has(r.region)||
   !Array.isArray(r.stories))return [];
  seen.add(r.region);
  for(const s of r.stories)if(validResponseStory(s))items.push(responseCard(r.region,s));
 }
 if(seen.size!==17)return [];
 if(!items.some(i=>i.id==='response-대구-'+DAEGU_VOLLEYBALL.id))
  items.push(responseCard('대구',DAEGU_VOLLEYBALL));
 return items;
}
// The same destination is one menu item, however many anchors point to it
// (the desktop sidebar draws the BAEGUINDEX wordmark to index.html beside
// the 기본대화 link, which used to duplicate the 학교 찾기 card twice).
function menuItems(links){
 const seen=new Set();
 return links.filter(l=>l&&typeof l.title==='string'&&l.title.trim()&&typeof l.href==='string'&&l.href)
  .filter(l=>{
   const key=l.href.split(/[?#]/)[0].split('/').pop()||l.href;
   if(seen.has(key))return false;
   seen.add(key);return true;
  })
  .map(l=>({kind:'메뉴',title:/youtube\.com\/@CaribeManatee\/community/.test(l.href)?'커뮤니티':l.title.trim(),href:l.href,current:l.current===true,
   description:MENU_NOTES[l.href.split(/[?#]/)[0].split('/').pop()]||'배구지수 메뉴로 이동해요.'}));
}
// Confirmed-search matches: menu, game and report titles only.
function searchMatches(query,menus,reports){
 const term=normalize(query);
 if(!term)return [];
 const pool=[...menus,...GAMES.map(g=>({kind:g.kind,title:g.title,href:g.href,description:g.description})),
  ...reports.map(r=>({kind:r.kind,title:r.title,href:r.href,
   description:r.description||(r.meta?r.meta+' 발행':'')}))];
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
 'search.html':['지역 탐색','우리 지역 학교를 기준별로 줄 세워 볼까요?','지역 살펴보기'],
 'statistics.html':['학교 탐색','두 학교를 나란히 놓고 볼까요?','학교 비교하기'],
 'culture-reports.html':['교직문화','숫자 뒤의 이야기를 읽어 볼까요?','리포트 읽어보기'],
 'faq.html':['안내','레벨·회원증·훈장이 궁금하신가요?','Q&A 보기'],
 'challenge.html':['함께하기','동료 한 명이면 Lv.2, 해볼까요?','챌린지 보기'],
 'games.html':['함께하기','전국 선생님과 한 판 어떠세요?','플레이 둘러보기'],
 'about.html':['안내','배구지수 3분이면 충분할까요?','3분 안내 보기'],
 'ai-guide.html':['자료 활용','AI에게 우리 학교를 물어볼까요?','AI 활용 방법 보기'],
 'survey.html':['함께하기','2026 조사에 참여해 볼까요?','조사 참여하기'],
 'methodology.html':['자료 해석','이 숫자, 어떻게 읽어야 할까요?','자료 해석 읽기'],
 'release-policy.html':['안내','Lv.0에서 Lv.2까지 무엇이 열릴까요?','공개 기준 보기'],
 'honor-hall.html':['명예','우리 학교 훈장, 명예의 전당에서 찾아볼까요?','명예의 전당 보기'],
 'school-mbti.html':['학교 유형','우리 학교는 어떤 유형일까요?','학교 MBTI 보기'],
 'recent-schools.html':['나의 기록','최근 본 학교를 다시 볼까요?','나의 기록 보기'],
 'guide.html':['가이드','배구지수, 어디부터 눌러야 할까요?','가이드 모아 보기'],
 'community':['커뮤니티','카리브해매너티와 이야기 나눠 볼까요?','YouTube 커뮤니티 열기']
};
const GAME_GUIDES={
 '선생님배구 1.0':['선생님배구, 한 판 해 볼까요?','선생님배구 시작하기'],
 '험난한 교직생활':['정년까지 달려 볼까요?','험난한 교직생활 시작하기']
};
// 「학교 찾기」 recommendation: it leads to the home search field
// (#homeSchoolSearch), which finds schools and regions from public data and
// never spends a Bolly question. Bolly chat (index.html) stays beside it as
// a secondary link, so the AI question count is a clear separate choice.
const SEARCH_RECOMMENDATION=Object.freeze({
 id:'menu-index.html',group:'menu',kind:'배구지수 · 학교 탐색',
 title:'오늘 볼 학교, 지역에서 찾아볼까요?',
 description:'학교 이름이나 지역 이름을 검색창에 입력해 바로 찾아보세요.',
 href:'#homeSchoolSearch',searchFocus:true,cta:'학교 찾기',
 searchLabel:'학교 찾기 · 학교·지역 검색창으로 이동',
 aiHref:'index.html',aiCta:'볼리에게 학교 물어보기',
 aiLabel:'볼리에게 학교 물어보기 · AI 질문은 질문 횟수를 사용해요'});
function explorationItems(menus){
 const seen=new Set();
 const menu=menus.filter(m=>!m.current).map(m=>{
  const file=m.href.split(/[?#]/)[0].split('/').pop();
  const guide=MENU_GUIDES[file];
  // The basic-chat (index.html) menu card is the school search card: a
  // 「학교 찾기」 that lands on index.html opened Lv.0 Bolly chat, not search.
  if(file==='index.html')return {...SEARCH_RECOMMENDATION};
  return {id:'menu-'+(file||m.title),group:'menu',
   kind:'배구지수 · '+(guide?guide[0]:'메뉴 탐색'),
   title:guide?guide[1]:m.title+' 메뉴를 둘러볼까요?',
   description:m.description,href:m.href,cta:guide?guide[2]:m.title+' 바로가기'};
 }).filter(item=>{if(seen.has(item.id))return false;seen.add(item.id);return true;});
 const games=GAMES.map(g=>{
  const guide=GAME_GUIDES[g.title]||[g.title+' 해 볼까요?',g.title+' 시작하기'];
  return {id:'game-'+g.href,group:'game',kind:'배구지수 · 게임',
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
// Random feed slots, never the very top: mobile menu/game cards sit after
// the 3rd-7th and then a further 4-8 feed cards, the report and response
// cards each a further 4-8 cards on; the desktop menu/game row sits after
// the 1st-3rd topic row and the report and response rows each 1-3 topic
// rows after the previous one.
function placementSlots(random=Math.random){
 const menuAfter=3+Math.floor(random()*5);
 const gameAfter=menuAfter+4+Math.floor(random()*5);
 const reportAfter=gameAfter+4+Math.floor(random()*5);
 const responseAfter=reportAfter+4+Math.floor(random()*5);
 const rowAfter=1+Math.floor(random()*3);
 const reportRowAfter=rowAfter+1+Math.floor(random()*3);
 return {menuAfter,gameAfter,reportAfter,responseAfter,
  responseAfter2:responseAfter+6+Math.floor(random()*5),
  rowAfter,reportRowAfter,
  responseRowAfter:reportRowAfter+1+Math.floor(random()*3)};
}
const api={normalize,publicHref,reportItems,responseItems,responseMissingNote:RESPONSE_MISSING_NOTE,menuItems,searchMatches,games:GAMES,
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
// The sidebar's brand wordmark (beagu-menu-brand, 배구지수 BAEGUINDEX 홈으로 이동)
// is a logo, not a menu destination: leaving it in made index.html a second
// menu entry beside 기본대화.
const navLinks=nav?[...nav.querySelectorAll('a')]
 .filter(a=>!a.classList.contains('beagu-menu-brand')&&!/BAEGUINDEX 홈으로 이동/.test(a.getAttribute('aria-label')||''))
 .map(a=>({title:a.textContent,href:a.getAttribute('href')||'',current:a.getAttribute('aria-current')==='page'})):[];
const menus=menuItems(navLinks);
// A안: 허브 guide.html 카드 1장만 데스크톱 피드 후보에도 남긴다(개별 가이드는 허브·03 보드에서만 노출).
if(!menus.some(m=>m.href==='guide.html'))menus.push({kind:'메뉴',title:'가이드',href:'guide.html',current:false,description:MENU_NOTES['guide.html']});
const reportRow=row('reports','실전 가이드','선생님을 위해 다듬은 실전 가이드만 모았어요.',[]);
reportRow.classList.add('discovery-plus-mixed-row');
reportRow.id='beaguDiscoveryPlus';
reportRow.setAttribute('aria-label','실전 가이드');
reportRow.hidden=true;
const responseRow=row('responses','응답으로 본 지역 특징',
 '설문 응답 집계에서 뽑은 지역 특징이에요. '+RESPONSE_MISSING_NOTE,[]);
responseRow.classList.add('discovery-plus-mixed-row');
responseRow.setAttribute('aria-label','응답으로 본 지역 특징');
responseRow.hidden=true;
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
 if(item.region)article.dataset.discoveryPlusRegion=item.region;
 link.href=item.href;
 if(item.searchFocus){link.dataset.searchFocus='1';if(item.searchLabel)link.setAttribute('aria-label',item.searchLabel);}
 if(/^https?:\/\//.test(item.href)){link.target='_blank';link.rel='noopener noreferrer';}
 article.append(kind,title,body);
 if(item.evidence)article.append(element('p','discovery-plus-evidence',item.evidence));
 if(item.note)article.append(element('p','discovery-plus-note',item.note));
 article.append(link);
 if(item.aiHref){
  const ask=element('a','discovery-plus-alt',item.aiCta||'볼리에게 학교 물어보기');
  ask.href=item.aiHref;
  if(item.aiLabel)ask.setAttribute('aria-label',item.aiLabel);
  article.append(ask);
 }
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
// Mobile report placement mirrors menu/game: one exploration-form card
// (article title, its own teaser, underlined CTA) between feed cards.
// It is built once the public report list arrives.
let mobileReportCard=null;
// Mobile response placement mirrors menu/game/report: two exploration-form
// cards from different regions, each with its evidence and missing-region
// note, spaced 6-10 feed cards apart between feed cards.
let mobileResponseCards=[];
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
  if(hidden){
   if(reportRow.parentNode===grid)reportRow.remove();
   if(mobileReportCard&&mobileReportCard.parentNode===grid)mobileReportCard.remove();
   if(responseRow.parentNode===grid)responseRow.remove();
   for(const node of mobileResponseCards)if(node.parentNode===grid)node.remove();
   return;
  }
  if(mobileQuery.matches){
   if(reportRow.parentNode===grid)reportRow.remove();
   if(responseRow.parentNode===grid)responseRow.remove();
   const entities=[...grid.children].filter(n=>!n.hidden&&
    ['school','region'].includes(n.dataset?.unifiedSource));
   for(const {node,after}of mobileCards)placeAfter(node,entities[after-1]);
   if(mobileReportCard)placeAfter(mobileReportCard,entities[slots.reportAfter-1]);
   if(mobileResponseCards[0])placeAfter(mobileResponseCards[0],entities[slots.responseAfter-1]);
   if(mobileResponseCards[1])placeAfter(mobileResponseCards[1],entities[slots.responseAfter2-1]);
  }else{
   if(mobileReportCard&&mobileReportCard.parentNode===grid)mobileReportCard.remove();
   for(const node of mobileResponseCards)if(node.parentNode===grid)node.remove();
   const rows=[...grid.children].filter(n=>n.classList?.contains('home-topic-row'));
   if(rows.length){
    placeAfter(desktopRow,rows[Math.min(slots.rowAfter,rows.length)-1]);
    if(!reportRow.hidden)
     placeAfter(reportRow,rows[Math.min(slots.reportRowAfter,rows.length)-1]);
    if(!responseRow.hidden)
     placeAfter(responseRow,rows[Math.min(slots.responseRowAfter,rows.length)-1]);
   }else{
    // Topic rows not ready yet: keep the rows in the card feed, not on top.
    const entities=[...grid.children].filter(n=>!n.hidden&&
     ['school','region'].includes(n.dataset?.unifiedSource));
    placeAfter(desktopRow,entities[Math.min(8,entities.length)-1]);
    if(!reportRow.hidden)
     placeAfter(reportRow,entities[Math.min(16,entities.length)-1]);
    if(!responseRow.hidden)
     placeAfter(responseRow,entities[Math.min(24,entities.length)-1]);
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
 if(!reportsPromise)reportsPromise=root.fetch('data/guide-index-v1.json',{cache:'default'})
  .then(r=>{if(!r.ok)throw Error('GUIDE_INDEX_UNAVAILABLE');return r.json();})
  .then(payload=>{
   reports=reportItems(payload,root.location.href);
   const track=reportRow.querySelector('.discovery-plus-track');
   track.replaceChildren(...reports.map(r=>card(r)));
   reportRow.hidden=reports.length===0;
   if(reports.length&&!mobileReportCard){
    const pick=shuffled(reports)[0];
    mobileReportCard=explorationCard({group:'report',
     kind:pick.kind,title:pick.title,description:pick.description,
     href:pick.href,cta:pick.cta});
   }
   schedulePlacement();
   if(confirmedQ)renderGroup(confirmedQ);
   return reports;
  }).catch(()=>{reportsPromise=null;return reports;});
 return reportsPromise;
}
let responses=[],responsesPromise=null;
function loadResponses(){
 if(!responsesPromise)responsesPromise=root.fetch('data/regional-culture-stories-v1.json?v=regional-stories-v2',{cache:'default'})
  .then(r=>{if(!r.ok)throw Error('REGIONAL_STORIES_UNAVAILABLE');return r.json();})
  .then(payload=>{
   responses=responseItems(payload);
   const picks=shuffled(responses);
   const track=responseRow.querySelector('.discovery-plus-track');
   track.replaceChildren(...picks.slice(0,12).map(i=>explorationCard(i)));
   responseRow.hidden=responses.length===0;
   if(responses.length&&!mobileResponseCards.length){
    mobileResponseCards=[explorationCard(picks[0])];
    const second=picks.find(i=>i.region!==picks[0].region);
    if(second)mobileResponseCards.push(explorationCard(second));
   }
   schedulePlacement();
   return responses;
  }).catch(()=>{responsesPromise=null;return responses;});
 return responsesPromise;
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
// 「학교 찾기」: move to the home search field and focus it. Typing there
// searches school and region names from public data at Lv.0 too, without
// spending any Bolly question.
function focusHomeSearch(){
 const reduce=typeof root.matchMedia==='function'&&root.matchMedia('(prefers-reduced-motion: reduce)').matches;
 input.scrollIntoView({block:'center',behavior:reduce?'auto':'smooth'});
 input.focus({preventScroll:true});
}
doc.addEventListener('click',e=>{
 const link=e.target?.closest?.('a[data-search-focus]');
 if(!link)return;
 e.preventDefault();
 focusHomeSearch();
});
void loadReports();
void loadResponses();
const initial=(new URLSearchParams(root.location.search).get('q')||'').trim().slice(0,80);
if(initial)confirm(initial,false);
syncVisibility();
root.BeaguHomeDiscoveryPlus=Object.freeze({...api,refreshReports:loadReports,refreshResponses:loadResponses});
})(typeof window!=='undefined'?window:null);
