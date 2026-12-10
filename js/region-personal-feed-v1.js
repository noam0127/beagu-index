/* DEV-0628: regional feed only; reuse DEV-0622's identical common core. */
(function(root){
'use strict';
const C=root?.BeaguPersonalFeedCore||(typeof module==='object'&&module.exports?require('./personal-discovery-v1.js'):null);
if(!C)return;
const countries=new Set('일본 중국 대만 베트남 사우디아라비아 인도네시아 싱가포르 태국 필리핀 파라과이 아르헨티나 러시아 이란 이집트 말레이시아 캄보디아'.split(' '));
const kinds=['office','province','country','overseas'];
const group=r=>r.region==='재외한국학교'?(r.office?'country':'overseas'):(r.office?'office':'province');
function navigable(r){
 if(!r||!C.regionKey(r.region,r.office))return false;if(!r.office)return true;
 if(r.region==='재외한국학교')return countries.has(r.office);
 return r.office.endsWith('교육지원청')||(r.region==='세종'&&r.office==='세종특별자치시교육청')||(r.region==='경남'&&['창원교육지원청(마산센터)','창원교육지원청(진해센터)'].includes(r.office));
}
function compute({directory,basics,historyIndex,history,level=0,seed='',now=Date.now()}){
 const available=new Map([...C.makeRegions(directory,basics,historyIndex,level)].filter(([,r])=>navigable(r)));
 const h=C.normalizeHistory(history,now),latest=[];
 if(!h.paused){
  for(const x of h.regions){const r=available.get(x.id);if(r)latest.push({kind:group(r),at:x.at});}
  for(const x of h.schools){const s=directory.get(x.id);if(!s)continue;const r=available.get(C.regionKey(s.region,s.office))||available.get(C.regionKey(s.region));if(r)latest.push({kind:group(r),at:x.at});}
 }
 latest.sort((a,b)=>b.at-a.at);const preferred=latest[0]?.kind||'office';
 const order=[preferred,...kinds.filter(k=>k!==preferred)];
 const pools=order.map(kind=>C.rankRegions({regions:new Map([...available].filter(([,r])=>group(r)===kind)),directory,history:h,level,seed:seed+'|'+kind,now}));
 const out=[];while(pools.some(p=>p.length))pools.forEach((p,i)=>out.push(...p.splice(0,i===0?3:1)));
 return out;
}
function filtered(rows,key){
 if(key==='all')return rows;
 if(key==='province'||key==='office')return rows.filter(r=>group(r)===key);
 if(key==='country')return rows.filter(r=>r.region==='재외한국학교');
 if(key==='interest')return rows.filter(r=>r.reason==='관심 시도의 지역');
 if(key==='size')return rows.filter(r=>r.reason.includes('규모')||r.reason.includes('학교 수'));
 if(key==='culture')return rows.filter(r=>r.reason.includes('배구지수'));
 if(key==='explore')return rows.filter(r=>r.reason==='다른 학교·지역도 둘러보기'||r.score===0);
 return [];
}
if(typeof module==='object'&&module.exports)module.exports={navigable,group,compute,filtered};
if(!root?.document)return;
const doc=root.document,host=doc.getElementById('beaguRegionPersonalFeed'),h=root.BeaguPersonalFeedHistory,panel=doc.getElementById('regionPanel'),region=doc.getElementById('regionSelect'),office=doc.getElementById('officeSelect'),searchPanel=doc.getElementById('searchPanel');
if(!host||!h||!panel||!region||!office)return;
const schoolRank=doc.getElementById('beaguInterest'),find=s=>host.querySelector(s),grid=find('[data-region-feed-grid]'),status=find('[data-region-feed-status]'),intro=find('[data-region-feed-intro]'),more=find('[data-region-feed-more]'),sentinel=find('[data-region-feed-sentinel]'),filters=find('[data-region-feed-filters]'),pause=find('[data-region-feed-pause]'),clear=find('[data-region-feed-clear]');
if(!grid||!status||!intro||!more||!sentinel||!filters||!pause||!clear)return;
const PAGE=12,finite=(n,max=100)=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=max;
const node=(tag,cls,txt)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=String(txt);return e;};
const fmt=(n,max=100000)=>finite(n,max)?n.toLocaleString('ko-KR',{maximumFractionDigits:1}):'자료 없음';
const day=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v)?v.slice(0,10):'기준일 미확인';
const visible=()=>!doc.hidden&&!panel.hidden&&(!searchPanel||!searchPanel.hidden)&&doc.documentElement.dataset.homeSearchEmbed!=='1';
const session=()=>{try{const t=root.localStorage.getItem('beagu-level-session-v1');return /^[a-f0-9]{64}$/.test(t||'')?t:'';}catch{return '';}};
const json=async url=>{const r=await root.fetch(url,{cache:'default'});if(!r.ok)throw Error('REGION_FEED_DATA');return r.json();};
let commonPromise,historyPromise,seq=0,controller=null,busy=false,rows=[],view=[],cursor=0,filter='all',level=0,activeToken='',observedToken='',input=null,io=null,frame=null,lastBadge=null,queued=false,restore=null,returnPoint=null;
const seen=new Set(),positionKey='beagu-region-feed-position-v1:'+root.location.pathname;
function common(){
 if(!commonPromise)commonPromise=Promise.all([json('data/public-compare-school-directory-v1.json?v=20261122-directory1').then(d=>({directory:C.directoryIndex(d),asOf:day(d.generated_at)})),Promise.resolve().then(()=>root.BeaguPublicSchoolBasics2026.index())]).then(([d,basics])=>({...d,basics})).catch(e=>{commonPromise=null;throw e;});
 return commonPromise;
}
function historical(){
 if(!historyPromise)historyPromise=json('data/public-lv0-percentiles-v1.2.json?v=20261120-all-regions1').then(d=>({index:root.BeaguPublic.buildIndex(d),asOf:day(d.updated)})).catch(e=>{historyPromise=null;throw e;});
 return historyPromise;
}
async function verify(t,signal){
 if(!t||typeof root.BeaguVerifyLevelSession!=='function')return 0;
 try{const r=await root.BeaguVerifyLevelSession(t);if(!r.ok||signal.aborted||t!==session())return 0;const v=await r.json();return v.level===2&&v.provisional!==true?2:v.level===1||v.level===2?1:0;}catch{return 0;}
}
function stop(){io?.unobserve(sentinel);if(frame!==null){root.cancelAnimationFrame(frame);frame=null;}}
function arm(){stop();if(!io||more.hidden||busy||!input||!visible())return;const n=seq;frame=root.requestAnimationFrame(()=>{frame=null;if(n===seq&&!more.hidden&&visible())io.observe(sentinel);});}
function clearState(){seq++;controller?.abort();controller=null;stop();busy=false;level=0;activeToken='';input=null;rows=[];view=[];cursor=0;seen.clear();grid.replaceChildren();filters.replaceChildren();more.hidden=true;}
function remember(){
 if(!host.hidden&&cursor>0){const p={filter,count:Math.min(cursor,250),y:Math.max(0,Math.round(root.scrollY||0))};try{root.sessionStorage.setItem(positionKey,JSON.stringify(p));}catch{}return p;}return null;
}
function getPosition(){try{const p=JSON.parse(root.sessionStorage.getItem(positionKey)||'null');root.sessionStorage.removeItem(positionKey);if(p&&typeof p.filter==='string'&&Number.isInteger(p.count)&&p.count>0&&p.count<=250&&finite(p.y,10000000))return p;}catch{}return null;}
const returnLink=node('button','region-feed-return','추천 피드로 돌아가기');returnLink.type='button';returnLink.hidden=true;
returnLink.addEventListener('click',()=>{const p=returnPoint;returnLink.hidden=true;returnPoint=null;if(p&&input){restore=p;filter=p.filter;setFilters();resetCards();}else host.scrollIntoView({block:'start'});});
doc.getElementById('resultCount')?.before(returnLink);
function open(r){
 if(!navigable(r)||!Array.from(region.options).some(o=>o.value===r.region)){status.textContent='해당 지역을 조회할 수 없습니다.';return;}
 returnPoint=remember();returnLink.hidden=!returnPoint;region.value=r.region;
 if(r.office)region.dispatchEvent(new CustomEvent('change',{bubbles:true,detail:{rankingOffice:r.office,onSelected:()=>h.recordRegion(r.region,r.office)}}));
 else{region.dispatchEvent(new Event('change',{bubbles:true}));h.recordRegion(r.region,'');doc.getElementById('results')?.scrollIntoView({block:'start',behavior:'auto'});}
}
function metric(label,value,unit,n,max=100000){const item=node('div','glory-fact');item.append(node('span','glory-fact-label',label),node('strong','glory-fact-value',finite(value,max)?fmt(value,max)+unit:'자료 없음'));if(n!==null&&n!==undefined)item.append(node('small','region-feed-fact-n','유효 '+n+'개교'));return item;}
function card(r){
 const a=node('article','school-card school-glory-card region-feed-card');a.dataset.regionFeedCard='1';
 const heading=node('div','school-name'),title=node('button','region-feed-card-title',r.name);title.type='button';title.setAttribute('aria-label',r.name+' 소속 학교 보기');title.addEventListener('click',()=>open(r));heading.append(title);a.append(heading);
 const kind=group(r);a.append(node('div','school-meta',r.region+' · '+(kind==='province'?'시도 전체':kind==='office'?'교육지원청':kind==='country'?'국가별 재외학교':'재외학교 전체')),node('p','region-feed-reason',r.reason));
 const pct=node('section','percentile-panel glory-percentile');pct.append(node('h3','percentile-heading','역대 평균 배구지수 (2023~2025)'),node('strong','glory-score',level>=1&&finite(r.mean)?fmt(r.mean,100)+'%':level<1?'Lv.1부터':'자료 없음'));
 if(level>=1&&r.meanN!==null)pct.append(node('small','region-feed-fact-n','유효 '+r.meanN+'개교'));
 const years=node('div','region-feed-years');
 for(const y of [2026,2025,2024,2023]){const part=node('div',''),v=y===2026?null:r.years[y-2023];part.append(node('span','',y),node('strong','',level<1?'잠금':y===2026?'집계 연동 전':finite(v?.value)?fmt(v.value,100)+'%':'자료 없음'));if(level>=1&&v?.n!==null&&v?.n!==undefined)part.append(node('small','region-feed-fact-n',v.n+'개교'));years.append(part);}
 pct.append(years);a.append(pct);
 const facts=node('div','glory-facts');facts.append(metric('관할 학교 수',r.count,'개교',null));
 for(const [label,k,unit,max] of [['평균 학생 수','student_count','명',100000],['평균 교원 수','teacher_total','명',10000],['평균 남교사 비율','male_teacher_ratio','%',100],['평균 2급 정교사 비율','second_grade_teacher_ratio','%',100]]){const f=r.facts?.[k];facts.append(metric(label,f?.value,unit,f?.n??0,max));}
 a.append(facts);
 if(level===2)a.append(node('p','region-feed-note','9·4 참여율 · 승진 가산점 비율 · 학교 MBTI: 승인 집계 연결 전'));
 a.append(node('p','region-feed-note','학교 동일 가중 평균 · 결측 제외 · 공시 2026 · 명부 '+input.asOf+(level>=1?' · 역대 자료 '+input.historyAsOf:'')));
 a.addEventListener('click',e=>{if(!e.isTrusted||e.defaultPrevented||e.button!==0||e.target.closest('a,button,summary,select,input')||root.getSelection?.()?.toString())return;title.click();});return a;
}
function setFilters(){
 const items=[['all','전체'],['province','시도'],['office','교육지원청'],['interest','관심 지역'],['size','비슷한 규모'],...(level>=1?[['culture','비슷한 교직문화']]:[]),['explore','새로운 발견'],['country','재외학교']];
 if(!items.some(x=>x[0]===filter))filter='all';filters.replaceChildren();
 for(const [k,label] of items){const b=node('button','',label);b.type='button';b.setAttribute('aria-pressed',String(k===filter));b.addEventListener('click',()=>{filter=k;restore=null;setFilters();resetCards();});filters.append(b);}
}
function append(count=PAGE){
 if(busy||!visible()||!input)return;if(level>0&&(!activeToken||activeToken!==session())){clearState();queue();return;}
 let added=0;while(cursor<view.length&&added<count){const r=view[cursor++];if(seen.has(r.id))continue;seen.add(r.id);grid.append(card(r));added++;}
 more.textContent='더 많은 지역 둘러보기';more.hidden=cursor>=view.length;status.textContent=!view.length?'해당 추천이 아직 없습니다.':more.hidden?'추천 지역을 모두 둘러봤어요.':'';arm();
}
function resetCards(){view=filtered(rows,filter);cursor=0;seen.clear();grid.replaceChildren();const p=restore;restore=null;append(p?Math.max(PAGE,p.count):PAGE);if(p)root.requestAnimationFrame(()=>root.requestAnimationFrame(()=>root.scrollTo(0,p.y)));}
async function refresh(){
 clearState();if(schoolRank)schoolRank.hidden=!panel.hidden;host.hidden=!visible();returnLink.hidden=host.hidden||!returnPoint;if(host.hidden)return;
 const n=seq,ctl=new AbortController();controller=ctl;busy=true;status.textContent='추천을 준비하고 있어요…';
 const deadline=root.setTimeout(()=>{if(n===seq&&busy){ctl.abort();busy=false;status.textContent='추천 조회 시간이 길어졌어요. 다시 시도해 주세요.';more.hidden=false;more.textContent='다시 불러오기';}},20000);
 try{
  const t=session();observedToken=t;const base=await common();if(n!==seq||ctl.signal.aborted||!visible())return;
  let lv=await verify(t,ctl.signal);if(n!==seq||ctl.signal.aborted||!visible()||t!==session())return;
  let past={index:new Map(),asOf:'미확인'};if(lv>=1){try{past=await historical();}catch{}if(n!==seq||ctl.signal.aborted||!visible()||t!==session())return;}
  level=lv;activeToken=lv?t:'';input={...base,historyAsOf:past.asOf};const current=h.read();rows=compute({...base,historyIndex:past.index,history:current,level:lv,seed:h.seed()});
  intro.textContent=current.paused?'개인화를 중지했어요. 다양한 지역을 둘러보세요.':current.schools.length||current.regions.length?'최근에 살펴본 학교와 지역을 바탕으로 추천해요.':'학교나 지역을 둘러보면 나에게 가까운 추천을 만날 수 있어요.';
  pause.textContent=current.paused?'개인화 시작':'개인화 중지';if(restore)filter=restore.filter;setFilters();busy=false;resetCards();
 }catch(e){if(n===seq&&!ctl.signal.aborted){busy=false;status.textContent='추천을 불러오지 못했습니다.';more.hidden=false;more.textContent='다시 불러오기';}}finally{root.clearTimeout(deadline);}
}
function queue(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;void refresh();});}
more.addEventListener('click',()=>input?append():void refresh());
pause.addEventListener('click',()=>{restore=null;returnPoint=null;h.setPaused(!h.read().paused);});
clear.addEventListener('click',()=>{if(root.confirm('이 브라우저의 학교·지역 추천 기록을 삭제할까요?')){restore=null;returnPoint=null;try{root.sessionStorage.removeItem(positionKey);}catch{}h.clear();}});
region.addEventListener('change',e=>{if(e.isTrusted&&region.value)h.recordRegion(region.value,'');});
office.addEventListener('change',e=>{if(e.isTrusted&&!office.disabled&&region.value&&office.value!=='__retry_offices__')h.recordRegion(region.value,office.value);});
if(typeof IntersectionObserver==='function')io=new IntersectionObserver(entries=>{if(entries.some(e=>e.target===sentinel&&e.isIntersecting)&&!more.hidden&&input)append();},{rootMargin:'240px'});
new MutationObserver(queue).observe(panel,{attributes:true,attributeFilter:['hidden']});if(searchPanel)new MutationObserver(queue).observe(searchPanel,{attributes:true,attributeFilter:['hidden']});
root.addEventListener('beagu:personal-feed-history',queue);
root.addEventListener('storage',e=>{if(e.key===null||e.key==='beagu-visitor-v1'||e.key==='beagu-level-session-v1'||h.ownsKey(e.key)){clearState();queue();}});
for(const e of ['beagu:participation-logged-out','beagu:level-state-change','beagu:participation-authenticated'])root.addEventListener(e,()=>{clearState();queue();});
root.addEventListener('beagu:level-state-updated',e=>{const t=session(),badge=JSON.stringify([t,e.detail?.status,e.detail?.level,e.detail?.provisional===true]);if(badge===lastBadge&&t===observedToken)return;lastBadge=badge;const raw=Number(e.detail?.level),lv=raw===2&&e.detail?.provisional!==true?2:raw===1||raw===2?1:0;if(t!==observedToken||lv!==level){clearState();queue();}});
root.addEventListener('pagehide',()=>{remember();clearState();});root.addEventListener('pageshow',e=>{if(e.persisted){restore=getPosition();queue();}});
doc.addEventListener('visibilitychange',()=>{if(doc.hidden){remember();clearState();}else{restore=getPosition();queue();}});
if(root.performance?.getEntriesByType('navigation')?.[0]?.type==='back_forward')restore=getPosition();
void refresh();
})(typeof window!=='undefined'?window:null);
