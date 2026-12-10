/* DEV-0622 candidate. Reuse official public assets and existing verification/guarded recommendation APIs. */
(()=>{'use strict';
const root=window,doc=document,core=root.BeaguPersonalFeedCore,history=root.BeaguPersonalFeedHistory,host=doc.getElementById('beaguPersonalFeed');
if(!core||!history||!host||doc.documentElement.dataset.homeSearchEmbed==='1')return;
const find=s=>host.querySelector(s),grid=find('[data-feed-grid]'),status=find('[data-feed-status]'),intro=find('[data-feed-intro]'),more=find('[data-feed-more]'),sentinel=find('[data-feed-sentinel]'),filters=find('[data-feed-filters]'),pause=find('[data-feed-pause]'),clear=find('[data-feed-clear]');
if(!grid||!status||!intro||!more||!filters||!sentinel||!pause||!clear)return;
const panel=doc.getElementById('regionPanel'),region=doc.getElementById('regionSelect'),office=doc.getElementById('officeSelect'),searchPanel=doc.getElementById('searchPanel');
const mode=host.dataset.feedMode==='school'?'school':'region',PAGE=12;
const finite=(n,max=100)=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=max;
const node=(tag,cls,value)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value);return n;};
const fmt=(n,max=100000)=>finite(n,max)?n.toLocaleString('ko-KR',{maximumFractionDigits:1}):'자료 없음';
const visible=()=>!doc.hidden&&(mode==='school'||(panel&&!panel.hidden&&(!searchPanel||!searchPanel.hidden)));
const token=()=>{try{const t=localStorage.getItem('beagu-level-session-v1');return /^[a-f0-9]{64}$/.test(t||'')?t:'';}catch{return '';}};
let serial=0,rows=[],filtered=[],cursor=0,filter='all',level=0,activeToken='',observedToken='',busy=false,assetPromise=null,controller=null,seen=new Set(),currentInput=null,io=null,observeFrame=null,lastBadge=null;
const json=async url=>{const r=await fetch(url,{cache:'default'});if(!r.ok)throw Error('DATA');return r.json();};
function assets(){if(!assetPromise)assetPromise=Promise.all([json('data/public-compare-school-directory-v1.json?v=20261122-directory1').then(core.directoryIndex),root.BeaguPublicSchoolBasics2026.index().catch(()=>new Map()),json('data/public-lv0-percentiles-v1.2.json?v=20261120-all-regions1').then(d=>root.BeaguPublic.buildIndex(d)).catch(()=>new Map()),mode==='region'?json('data/public-region-leaders-feed-v1.json?v=20261210-feed1').then(d=>core.leaderIndex(d)).catch(()=>new Map()):Promise.resolve(new Map())]).catch(e=>{assetPromise=null;throw e;});return assetPromise;}
function selectedRows(){return filter==='all'?rows:rows.filter(r=>filter==='explore'?r.reason==='다른 학교·지역도 둘러보기'||r.score===0:filter==='region'?['관심 지역의 학교','관심 시도의 지역'].includes(r.reason):filter==='size'?r.reason.includes('규모')||r.reason.includes('학교 수'):filter==='culture'?r.reason.includes('배구지수')||r.reason.includes('응답 유형')||r.reason.includes('현재 지수'):r.reason.includes('이름'));}
function setFilters(){const list=[['all','전체'],['region','관심 지역'],['size','비슷한 규모'],...(mode==='school'?[['name','비슷한 이름']]:[]),...(level>=1?[['culture','비슷한 교직문화']]:[]),['explore','새로운 발견']];if(!list.some(x=>x[0]===filter))filter='all';filters.replaceChildren();for(const [key,label] of list){const b=node('button','',label);b.type='button';b.setAttribute('aria-pressed',String(filter===key));b.addEventListener('click',()=>{filter=key;setFilters();resetCards();});filters.append(b);}}
function stopObserving(){io?.unobserve(sentinel);if(observeFrame!==null){root.cancelAnimationFrame(observeFrame);observeFrame=null;}}
function armObserver(){stopObserving();if(!io||more.hidden||busy||!currentInput||!visible())return;const seq=serial;observeFrame=root.requestAnimationFrame(()=>{observeFrame=null;if(seq===serial&&!more.hidden&&visible())io.observe(sentinel);});}
function clearProtected(){serial++;controller?.abort();controller=null;stopObserving();activeToken='';level=0;rows=[];filtered=[];cursor=0;seen.clear();grid.replaceChildren();filters.replaceChildren();more.hidden=true;busy=false;currentInput=null;}
function recordRegion(r,o){history.recordRegion(r,o);}
// Reuse the already verified region selection path. Never store a raw search query.
function openRegion(row){if(!region||!office||!Array.from(region.options).some(o=>o.value===row.region)){status.textContent='해당 지역을 조회할 수 없습니다.';return;}region.value=row.region;
 if(row.office){region.dispatchEvent(new CustomEvent('change',{bubbles:true,detail:{rankingOffice:row.office,onSelected:()=>recordRegion(row.region,row.office)}}));}
 else{region.dispatchEvent(new Event('change',{bubbles:true}));recordRegion(row.region,'');region.scrollIntoView({block:'center',behavior:'auto'});}
}
function metric(label,value,unit,n=null){const item=node('div','glory-fact');item.append(node('span','glory-fact-label',label),node('strong','glory-fact-value',finite(value,100000)?fmt(value)+unit:'자료 없음'));if(n!==null)item.append(node('span','personal-fact-n','유효 '+n+'개교'));return item;}
function card(row){
 const a=node('article','school-card school-glory-card personal-feed-card');a.dataset.feedCard=mode;const heading=node('div','school-name'),title=node(mode==='school'?'a':'button','personal-card-title',row.name);
 if(mode==='school'){title.href='school-report.html?school_id='+encodeURIComponent(row.id);title.addEventListener('click',e=>{if(e.isTrusted)history.recordSchool(row.id);});}else{title.type='button';title.addEventListener('click',()=>openRegion(row));}
 heading.append(title);a.append(heading);
 a.append(node('div','school-meta',mode==='region'?[row.region,row.office?'교육지원청':'시도 전체'].join(' · '):[row.region,row.office,row.establishment].filter(Boolean).join(' · ')));
 if(mode==='region'){const official=currentInput?.leaders.get(row.id),role=row.office?'교육장':'교육감';a.append(node('p','personal-leader',official?role+' '+official.name+(official.occupancy==='ACTING'?' (대행)':'') :role+' · 확인 중'));if(official){const source=node('p','personal-source');const link=node('a','','공식 확인 '+official.confirmedOn);link.href=official.source;link.target='_blank';link.rel='noopener noreferrer';source.append(link);a.append(source);}}
 a.append(node('p','personal-reason',row.reason));
 const hs=currentInput?.historyIndex.get(row.id)?.percentiles||[],pct=node('section','percentile-panel glory-percentile');
 const values=mode==='region'?(row.years||[]).map(y=>y.value):hs;
 const mean=mode==='region'?row.mean:core.historicalMean(currentInput.historyIndex,row.id);
 pct.append(node('h3','percentile-heading',mode==='region'?'관할 학교 평균 배구지수 (2023~2025)':'평균 배구지수 (2023~2025)'));
 pct.append(node('strong','glory-score',level>=1&&finite(mean)?fmt(mean,100)+'%':level<1?'Lv.1+':'자료 없음'));
 const years=node('div','personal-years');
 for(const y of [2026,2025,2024,2023]){const part=node('div',''),v=y===2026?null:values[y-2023];let label=level<1?'Lv.1+':y===2026?(level<2?'Lv.2+':'자료 연동 전'):finite(v)?fmt(v,100)+'%':'자료 없음';part.append(node('span','',y),node('strong','',label));if(mode==='region'&&level>=1&&y!==2026&&row.years[y-2023]?.n!==null)part.append(node('small','personal-fact-n',row.years[y-2023].n+'개교'));years.append(part);}pct.append(years);a.append(pct);
 const facts=node('div','glory-facts'),profile=currentInput.basics.get(row.id);
 if(mode==='region'){facts.append(metric('관할 학교 수',row.count,'개교'));}
 for(const [label,key,unit] of [['학생 수','student_count','명'],['교원 수','teacher_total','명'],['남교사 비율','male_teacher_ratio','%'],['2급 정교사 비율','second_grade_teacher_ratio','%']]){const f=mode==='region'?row.facts?.[key]:null;facts.append(metric((mode==='region'?'평균 ':'')+label,mode==='region'?f?.value:profile?.[key],unit,mode==='region'?f?.n??0:null));}
 a.append(facts,node('p','personal-note',mode==='region'?'공시 확인 학교의 동일 가중 평균 · 결측 제외 · 2026 학교알리미':'학교알리미 2026 · 인식조사 백분위는 해당 학교 전체를 대표하지 않습니다.'));
 a.addEventListener('click',e=>{if(!e.isTrusted||e.defaultPrevented||e.button!==0||e.target.closest('a,button,summary,select,input'))return;if(root.getSelection?.()?.toString())return;if(mode==='school')history.recordSchool(row.id);title.click();});
 return a;
}
function append(){if(busy||!visible()||!currentInput)return;if(level>0&&(!activeToken||activeToken!==token())){void refresh();return;}
 let count=0;while(cursor<filtered.length&&count<PAGE){const r=filtered[cursor++];if(seen.has(r.id))continue;seen.add(r.id);grid.append(card(r));count++;}
 more.textContent='더 많은 곳 둘러보기';more.hidden=cursor>=filtered.length;status.textContent=filtered.length===0?'해당 추천이 아직 없습니다.':cursor>=filtered.length?'확인된 추천을 모두 둘러봤어요.':'';armObserver();}
function resetCards(){filtered=selectedRows();cursor=0;seen.clear();grid.replaceChildren();append();}
function checkedSession(){return typeof root.BeaguVerifyLevelSession==='function';}
async function verified(t,signal){if(!t||!checkedSession())return 0;try{const r=await root.BeaguVerifyLevelSession(t);if(!r.ok||signal.aborted||t!==token())return 0;const v=await r.json();return v.level===2&&v.provisional!==true?2:v.level===1||v.level===2?1:0;}catch{return 0;}}
async function protectedMatches(h,directory,t,signal){const matches=new Map();if(mode!=='school'||h.paused||!t||typeof SUPABASE_URL!=='string')return matches;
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
  const h=history.read(),t=token();observedToken=t;const [directory,basics,historyIndex,leaders]=await assets();if(seq!==serial||ctl.signal.aborted||!visible())return;
  let lv=await verified(t,ctl.signal);if(seq!==serial||ctl.signal.aborted||t!==token()||!visible())return;
  let protectedRows=lv===2?await protectedMatches(h,directory,t,ctl.signal):new Map();if(seq!==serial||ctl.signal.aborted||t!==token()||!visible())return;
  // A denied protected read invalidates all parallel protected results.
  if(protectedRows===null){lv=0;protectedRows=new Map();}
  else if(lv===2&&protectedRows.size){lv=await verified(t,ctl.signal);if(seq!==serial||ctl.signal.aborted||t!==token()||!visible())return;if(lv!==2)protectedRows=new Map();}
  level=lv;activeToken=lv?t:'';currentInput={directory,basics,historyIndex,leaders};const args={directory,basics,historyIndex,history:h,level,seed:history.seed(),protectedMatches:protectedRows};
  rows=mode==='school'?core.rankSchools(args):core.rankRegions({...args,regions:core.makeRegions(directory,basics,historyIndex,level)});
  intro.textContent=h.paused?'개인화를 중지했어요. 전국의 새로운 곳을 둘러보세요.':h.schools.length||h.regions.length?'최근에 둘러본 곳과 닮은 곳을 추천해요.':'학교나 지역을 둘러보면 추천이 더 가까워져요.';
  pause.textContent=h.paused?'개인화 시작':'개인화 중지';setFilters();busy=false;resetCards();
 }catch(e){if(seq===serial&&!ctl.signal.aborted){busy=false;status.textContent='추천을 불러오지 못했습니다.';more.hidden=false;more.textContent='다시 불러오기';}}finally{clearTimeout(deadline);}
}
more.addEventListener('click',()=>currentInput?append():void refresh());
pause.addEventListener('click',()=>history.setPaused(!history.read().paused));
clear.addEventListener('click',()=>{if(root.confirm('이 브라우저의 학교·지역 추천 기록을 삭제할까요?'))history.clear();});
if(region&&office){region.addEventListener('change',e=>{if(e.isTrusted&&region.value)recordRegion(region.value,'');});office.addEventListener('change',e=>{if(e.isTrusted&&!office.disabled&&region.value&&office.value&&office.value!=='__retry_offices__')recordRegion(region.value,office.value);});}
if(typeof IntersectionObserver==='function')io=new IntersectionObserver(entries=>{if(entries.some(e=>e.target===sentinel&&e.isIntersecting)&&!more.hidden&&currentInput)append();},{rootMargin:'240px'});
if(panel)new MutationObserver(()=>void refresh()).observe(panel,{attributes:true,attributeFilter:['hidden']});
if(searchPanel)new MutationObserver(()=>void refresh()).observe(searchPanel,{attributes:true,attributeFilter:['hidden']});
let scheduled=false;function queue(){if(scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;void refresh();});}
root.addEventListener('beagu:personal-feed-history',queue);
root.addEventListener('storage',e=>{if(e.key===null||e.key==='beagu-visitor-v1'||e.key==='beagu-level-session-v1'||history.ownsKey(e.key)){clearProtected();queue();}});
for(const e of ['beagu:participation-logged-out','beagu:level-state-change','beagu:participation-authenticated'])root.addEventListener(e,()=>{clearProtected();queue();});
root.addEventListener('beagu:level-state-updated',e=>{const t=token(),badge=JSON.stringify([t,e.detail?.status,e.detail?.level,e.detail?.provisional===true]);if(badge===lastBadge&&t===observedToken)return;lastBadge=badge;const raw=Number(e.detail?.level),lv=raw===2&&e.detail?.provisional!==true?2:raw===1||raw===2?1:0;if(t!==observedToken||lv!==level){clearProtected();queue();}});
root.addEventListener('pagehide',clearProtected);root.addEventListener('pageshow',e=>{if(e.persisted)queue();});doc.addEventListener('visibilitychange',()=>{if(doc.hidden)clearProtected();else queue();});
void refresh();
})();
