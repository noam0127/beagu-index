/* DEV-0622 candidate. Reuse official public assets and existing verification/guarded recommendation APIs. */
(()=>{'use strict';
const root=window,doc=document,core=root.BeaguPersonalFeedCore,history=root.BeaguPersonalFeedHistory,host=doc.getElementById('beaguPersonalFeed');
if(!core||!history||!host||host.dataset.feedMode!=='school'||doc.documentElement.dataset.homeSearchEmbed==='1')return;
const find=s=>host.querySelector(s),grid=find('[data-feed-grid]'),status=find('[data-feed-status]'),intro=find('[data-feed-intro]'),more=find('[data-feed-more]'),sentinel=find('[data-feed-sentinel]'),filters=find('[data-feed-filters]'),pause=find('[data-feed-pause]'),clear=find('[data-feed-clear]');
if(!grid||!status||!intro||!more||!filters||!sentinel||!pause||!clear)return;
const PAGE=12;
const finite=(n,max=100)=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=max;
const node=(tag,cls,value)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value);return n;};
const fmt=(n,max=100000)=>finite(n,max)?n.toLocaleString('ko-KR',{maximumFractionDigits:1}):'자료 없음';
const visible=()=>!doc.hidden;
const token=()=>{try{const t=localStorage.getItem('beagu-level-session-v1');return /^[a-f0-9]{64}$/.test(t||'')?t:'';}catch{return '';}};
let serial=0,rows=[],filtered=[],cursor=0,filter='all',level=0,activeToken='',observedToken='',busy=false,assetPromise=null,controller=null,seen=new Set(),currentInput=null,io=null,observeFrame=null,lastBadge=null;
const json=async url=>{const r=await fetch(url,{cache:'default'});if(!r.ok)throw Error('DATA');return r.json();};
function assets(){if(!assetPromise)assetPromise=Promise.all([json('data/public-compare-school-directory-v1.json?v=20261122-directory1').then(core.directoryIndex),root.BeaguPublicSchoolBasics2026.index().catch(()=>new Map()),json('data/public-lv0-percentiles-v1.2.json?v=20261120-all-regions1').then(d=>root.BeaguPublic.buildIndex(d)).catch(()=>new Map())]).catch(e=>{assetPromise=null;throw e;});return assetPromise;}
function selectedRows(){return filter==='all'?rows:rows.filter(r=>filter==='explore'?r.reason==='다른 학교·지역도 둘러보기'||r.score===0:filter==='region'?r.reason==='관심 지역의 학교':filter==='size'?r.reason.includes('규모'):filter==='culture'?r.reason.includes('배구지수')||r.reason.includes('응답 유형')||r.reason.includes('현재 지수'):r.reason.includes('이름'));}
function setFilters(){const list=[['all','전체'],['region','관심 지역'],['size','비슷한 규모'],['name','비슷한 이름'],...(level>=1?[['culture','비슷한 교직문화']]:[]),['explore','새로운 발견']];if(!list.some(x=>x[0]===filter))filter='all';filters.replaceChildren();for(const [key,label] of list){const b=node('button','',label);b.type='button';b.setAttribute('aria-pressed',String(filter===key));b.addEventListener('click',()=>{filter=key;setFilters();resetCards();});filters.append(b);}}
function stopObserving(){io?.unobserve(sentinel);if(observeFrame!==null){root.cancelAnimationFrame(observeFrame);observeFrame=null;}}
function armObserver(){stopObserving();if(!io||more.hidden||busy||!currentInput||!visible())return;const seq=serial;observeFrame=root.requestAnimationFrame(()=>{observeFrame=null;if(seq===serial&&!more.hidden&&visible())io.observe(sentinel);});}
function clearProtected(){serial++;controller?.abort();controller=null;stopObserving();activeToken='';level=0;rows=[];filtered=[];cursor=0;seen.clear();grid.replaceChildren();filters.replaceChildren();more.hidden=true;busy=false;currentInput=null;}
// Use the same public/verified school card factory as the ordinary home search.
function card(row){
 const canonical=root.BeaguSchoolSearchCard,profile=currentInput.basics.get(row.id),entry=currentInput.historyIndex.get(row.id);
 const school={school_id:row.id,school_name:row.name,sido:row.region,sido_standard:row.region,support_office:row.office,establishment:row.establishment};
 const values=root.BeaguPublic.values(entry);
 // Public 2023–25 display remains unchanged at Lv.0. Recommendation gating
 // is independent of the card's existing publication policy.
 const panel=canonical.percentiles({publicValues:values,statuses:entry?.statuses||[],locked:level===0,viewerTier:level,status2026:level===0?'locked':'loading'});
 const {card,open}=canonical.createCard(school,{level,percentile:panel,sortBy:'school_name',directDetail:true});
 card.dataset.feedCard='school';card.classList.add('personal-feed-card');
 const reason=node('p','personal-reason',row.reason);panel.before(reason);
 const old=card.querySelector('.glory-facts');
 if(old){const host=node('section','public-official-basics');old.replaceWith(host);root.BeaguPublicSchoolBasics2026.render(host,profile||null,false,false,row.id);
  // For verified cards restore the existing context slots, without supplying
  // any unverified housing, promotion or participation values.
  if(level>=1)canonical.prependSchoolContext(host.querySelector('.glory-facts'),{},level);
 }
 // The existing card owns keyboard activation and whole-card clicks.
 open.addEventListener('click',e=>{const activation=canonical.activationEvent(open,e);if(!activation?.isTrusted)return;
  if(root.BeaguSearchTelemetry)root.BeaguSearchTelemetry.selected(row.id,0,'search',activation);else history.recordSchool(row.id);
 });
 // No invented 2026 survey result or MBTI value. Exact existing guarded reads
 // are used for ranking; additional card hydration is tracked separately.
 if(level>=1){const v=panel.querySelector('[data-year="2026"] .glory-year-value');if(v)v.textContent='상세에서 확인';}
 if(level===2){const v=card.querySelector('.beagu-mbti-text');if(v)v.textContent='상세에서 확인';}
 return card;
}
function append(){if(busy||!visible()||!currentInput)return;if(level>0&&(!activeToken||activeToken!==token())){void refresh();return;}
 let count=0;while(cursor<filtered.length&&count<PAGE){const r=filtered[cursor++];if(seen.has(r.id))continue;seen.add(r.id);grid.append(card(r));count++;}
 more.textContent='더 많은 곳 둘러보기';more.hidden=cursor>=filtered.length;status.textContent=filtered.length===0?'해당 추천이 아직 없습니다.':cursor>=filtered.length?'확인된 추천을 모두 둘러봤어요.':'';armObserver();}
function resetCards(){filtered=selectedRows();cursor=0;seen.clear();grid.replaceChildren();append();}
function checkedSession(){return typeof root.BeaguVerifyLevelSession==='function';}
async function verified(t,signal){if(!t||!checkedSession())return 0;try{const r=await root.BeaguVerifyLevelSession(t);if(!r.ok||signal.aborted||t!==token())return 0;const v=await r.json();return v.level===2&&v.provisional!==true?2:v.level===1||v.level===2?1:0;}catch{return 0;}}
async function protectedMatches(h,directory,t,signal){const matches=new Map();if(h.paused||!t||typeof SUPABASE_URL!=='string')return matches;
 const ids=h.schools.filter(x=>directory.has(x.id)).slice(0,2).map(x=>x.id);let denied=false;
 for(const id of ids){if(signal.aborted||t!==token())break;
  const data=await Promise.allSettled([['similar-current','current'],['similar','mbti']].map(async([action,kind])=>{
   const r=await fetch(SUPABASE_URL+'/functions/v1/beagu-school-culture-v1',{method:'POST',cache:'no-store',signal,headers:{'Content-Type':'application/json','X-Beagu-Session':t},body:JSON.stringify({action,schoolId:id})});
   if(r.status===401||r.status===403){denied=true;return;}if(!r.ok)return;const d=await r.json();if(signal.aborted||t!==token()||d?.status!=='ready'||d.level!==2||d.schoolId!==id||!Array.isArray(d.matches))return;
   if(kind==='current'&&(d.year!==2026||!finite(d.target)))return;
   if(kind==='mbti'&&(!/^[EI][SN][TF][JP]$/.test(d.type||'')||!/^2026:[1-9]\d*:[1-9]\d*$/.test(d.edition||'')))return;
   for(const m of d.matches.slice(0,5)){if(m?.schoolId===id||!directory.has(m?.schoolId)||(kind==='current'?!finite(m.value):m.type!==d.type))continue;const a=matches.get(m.schoolId)||[];if(!a.includes(kind))a.push(kind);matches.set(m.schoolId,a);}
  }));if(denied||data.some(x=>x.status==='rejected')&&signal.aborted)break;
 }return denied?null:matches;
}
async function refresh(){clearProtected();const seq=serial;host.hidden=!visible();if(host.hidden)return;const ctl=new AbortController();controller=ctl;busy=true;status.textContent='추천을 준비하고 있어요…';const deadline=setTimeout(()=>{if(seq===serial&&busy){ctl.abort();busy=false;status.textContent='추천 조회 시간이 길어졌어요. 다시 시도해 주세요.';more.hidden=false;more.textContent='다시 불러오기';}},20000);
 try{
  const h=history.read(),t=token();observedToken=t;const [directory,basics,historyIndex]=await assets();if(seq!==serial||ctl.signal.aborted||!visible())return;
  let lv=await verified(t,ctl.signal);if(seq!==serial||ctl.signal.aborted||t!==token()||!visible())return;
  let protectedRows=lv===2?await protectedMatches(h,directory,t,ctl.signal):new Map();if(seq!==serial||ctl.signal.aborted||t!==token()||!visible())return;
  // A denied protected read invalidates all parallel protected results.
  if(protectedRows===null){lv=0;protectedRows=new Map();}
  else if(lv===2&&protectedRows.size){lv=await verified(t,ctl.signal);if(seq!==serial||ctl.signal.aborted||t!==token()||!visible())return;if(lv!==2)protectedRows=new Map();}
  level=lv;activeToken=lv?t:'';currentInput={directory,basics,historyIndex};const args={directory,basics,historyIndex,history:h,level,seed:history.seed(),protectedMatches:protectedRows};
  rows=core.rankSchools(args);
  intro.textContent=h.paused?'개인화를 중지했어요. 전국의 새로운 곳을 둘러보세요.':h.schools.length||h.regions.length?'최근에 둘러본 곳과 닮은 곳을 추천해요.':'학교나 지역을 둘러보면 추천이 더 가까워져요.';
  pause.textContent=h.paused?'개인화 시작':'개인화 중지';setFilters();busy=false;resetCards();
 }catch(e){if(seq===serial&&!ctl.signal.aborted){busy=false;status.textContent='추천을 불러오지 못했습니다.';more.hidden=false;more.textContent='다시 불러오기';}}finally{clearTimeout(deadline);}
}
more.addEventListener('click',()=>currentInput?append():void refresh());
pause.addEventListener('click',()=>history.setPaused(!history.read().paused));
clear.addEventListener('click',()=>{if(root.confirm('이 브라우저의 학교·지역 추천 기록을 삭제할까요?'))history.clear();});
if(typeof IntersectionObserver==='function')io=new IntersectionObserver(entries=>{if(entries.some(e=>e.target===sentinel&&e.isIntersecting)&&!more.hidden&&currentInput)append();},{rootMargin:'240px'});
let scheduled=false;function queue(){if(scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;void refresh();});}
root.addEventListener('beagu:personal-feed-history',queue);
root.addEventListener('storage',e=>{if(e.key===null||e.key==='beagu-visitor-v1'||e.key==='beagu-level-session-v1'||history.ownsKey(e.key)){clearProtected();queue();}});
for(const e of ['beagu:participation-logged-out','beagu:level-state-change','beagu:participation-authenticated'])root.addEventListener(e,()=>{clearProtected();queue();});
root.addEventListener('beagu:level-state-updated',e=>{const t=token(),badge=JSON.stringify([t,e.detail?.status,e.detail?.level,e.detail?.provisional===true]);if(badge===lastBadge&&t===observedToken)return;lastBadge=badge;const raw=Number(e.detail?.level),lv=raw===2&&e.detail?.provisional!==true?2:raw===1||raw===2?1:0;if(t!==observedToken||lv!==level){clearProtected();queue();}});
root.addEventListener('pagehide',clearProtected);root.addEventListener('pageshow',e=>{if(e.persisted)queue();});doc.addEventListener('visibilitychange',()=>{if(doc.hidden)clearProtected();else queue();});
void refresh();
})();
