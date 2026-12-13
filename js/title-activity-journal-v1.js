/* Device-local title journal and first-event effects; no new network collection. */
(function(root){'use strict';
const SCHOOL_ID=/^[A-Z0-9]{7}$/;
function validDate(v){
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number(v.slice(0,4))<1800)return false;
 const ms=Date.parse(v+'T00:00:00Z');return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===v;
}
function kstDay(clock){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(clock()));
 const part=k=>parts.find(x=>x.type===k).value;return part('year')+'-'+part('month')+'-'+part('day');
}
// Only a reviewed catalog may be connected. Never infer anniversary from founding date.
function anniversaryIndex(raw,clock){
 const out=new Map(),today=kstDay(clock);
 if(!raw||raw.schema!==1||raw.source!=='NEIS-schoolInfo-FOAS_MEMRD'||raw.reviewed!==true||!validDate(raw.asOf)||raw.asOf>today||!Array.isArray(raw.rows)||raw.rows.length>15000)return out;
 const seen=new Set();
 for(const row of raw.rows){
  if(!row||typeof row!=='object'||typeof row.schoolId!=='string'||!SCHOOL_ID.test(row.schoolId))continue;
  const id=row.schoolId;if(seen.has(id)){out.delete(id);continue;}seen.add(id);
  if(Object.keys(row).sort().join(',')!=='anniversary,schoolId,schoolName'||typeof row.schoolName!=='string'||row.schoolName.length<1||row.schoolName.length>120||row.schoolName.trim()!==row.schoolName||/[\x00-\x1f\x7f]/.test(row.schoolName)||!validDate(row.anniversary)||row.anniversary>today)continue;
  out.set(id,Object.freeze({schoolId:id,schoolName:row.schoolName,anniversary:row.anniversary}));
 }
 return out;
}
function matchAnniversary(index,id,name,clock){
 if(!(index instanceof Map)||typeof id!=='string'||!SCHOOL_ID.test(id)||typeof name!=='string')return null;
 const row=index.get(id),today=kstDay(clock);
 if(!row||row.schoolName!==name||!validDate(row.anniversary)||row.anniversary>today||row.anniversary.slice(5)!==today.slice(5))return null;
 return {id,date:today,name};
}

function journalFactory(storage,clock,celebrate){
 const p='beagu-title-journal-v1:',disabled=p+'disabled';
 const categories=['school','office','province','national','like','similar','anniversary'];
 const idOk=(k,id)=>{
  if(typeof id!=='string'||!id.length||id.length>160)return false;
  if(k==='school'||k==='similar'||k==='anniversary')return SCHOOL_ID.test(id);
  if(k==='national')return id==='national';
  if(k==='office'||k==='province'){const parts=id.split('\u001f');return parts.length===2&&/^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|재외한국학교)$/.test(parts[0])&&(k==='province'?parts[1]==='':parts[1].length>0&&!/[\x00-\x1f\x7f]/.test(parts[1]));}
  if(k==='like'){const i=id.indexOf(':');return i>0&&['school','office','province','national'].includes(id.slice(0,i))&&idOk(id.slice(0,i),id.slice(i+1));}
  return false;
 };
 function day(){return kstDay(clock);}
 function season(d){return Number(d.slice(0,4))-(d.slice(5,10)<'10-01'?1:0);}
 function enabled(){try{return storage().getItem(disabled)!=='1';}catch{return false;}}
 function put(k){const s=storage();if(s.getItem(k)==='1')return false;s.setItem(k,'1');return true;}
 function record(k,id){
  if(!idOk(k,id)||!enabled())return false;
  try{const d=day();const suffix=k+':'+id;const fresh=put(p+'all:'+suffix);put(p+'season:'+season(d)+':'+suffix);put(p+'day:'+d);
   if(fresh&&put(p+'first:'+k)&&k!=='similar'&&k!=='anniversary')celebrate(k);
   return fresh;
  }catch{return false;}
 }
 function visit(){if(!enabled())return false;try{return put(p+'day:'+day());}catch{return false;}}
 function celebrateAnniversary(index,id,name){
  if(!enabled())return false;
  const match=matchAnniversary(index,id,name,clock);
  if(!match)return false;
  try{if(!put(p+'anniversary-day:'+match.id+':'+match.date))return false;record('anniversary',match.id);celebrate('anniversary',match.name);return true;}catch{return false;}
 }
 function stats(){
  const all=Object.fromEntries(categories.map(k=>[k,0])),current={...all},days=[],anniversaryDays=[];const yr=season(day());
  try{const s=storage();for(let i=0;i<s.length;i++){const key=s.key(i);if(typeof key!=='string'||!key.startsWith(p)||s.getItem(key)!=='1')continue;const tail=key.slice(p.length);
    if(tail.startsWith('all:')){const kind=tail.slice(4).split(':')[0];if(categories.includes(kind)&&idOk(kind,tail.slice(5+kind.length)))all[kind]++;}
    else if(tail.startsWith('season:'+yr+':')){const x=tail.slice(('season:'+yr+':').length),i=x.indexOf(':'),kind=x.slice(0,i);if(categories.includes(kind)&&idOk(kind,x.slice(i+1)))current[kind]++;}
    else if(/^day:\d{4}-\d{2}-\d{2}$/.test(tail)&&validDate(tail.slice(4)))days.push(tail.slice(4));
    else if(/^anniversary-day:[A-Z0-9]{7}:\d{4}-\d{2}-\d{2}$/.test(tail)&&validDate(tail.slice(-10)))anniversaryDays.push(tail.slice(-10));
  }}catch{}
  const set=new Set(days),today=day();let cursor=Date.parse(today+'T00:00:00Z'),streak=0;if(!set.has(today))cursor-=86400000;
  while(set.has(new Date(cursor).toISOString().slice(0,10))){streak++;cursor-=86400000;}
  const sorted=[...set].sort();let longestStreak=0,run=0,previous=null;
  for(const d of sorted){const ms=Date.parse(d+'T00:00:00Z');run=previous!==null&&ms-previous===86400000?run+1:1;longestStreak=Math.max(longestStreak,run);previous=ms;}
  return {schema:1,enabled:enabled(),season:yr,all,current,visitDays:set.size,streak,longestStreak,anniversaryVisits:anniversaryDays.length,seasonAnniversaryVisits:anniversaryDays.filter(d=>season(d)===yr).length};
 }
 function setEnabled(on){try{if(on)storage().removeItem(disabled);else storage().setItem(disabled,'1');return true;}catch{return false;}}
 function clear(){try{const s=storage(),keys=[];for(let i=0;i<s.length;i++){const k=s.key(i);if(k?.startsWith(p)&&k!==disabled)keys.push(k);}keys.forEach(k=>s.removeItem(k));return true;}catch{return false;}}
 return Object.freeze({record,visit,stats,setEnabled,clear,enabled,celebrateAnniversary});
}
function similarReceipt(storage,clock,enabled,record){
 const key='beagu-title-similar-receipt-v1',valid=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
 function mark(id){if(!valid(id)||!enabled())return false;try{storage().setItem(key,JSON.stringify({id,expires:clock()+120000}));return true;}catch{return false;}}
 function consume(id){try{const s=storage(),raw=s.getItem(key);s.removeItem(key);if(!raw||!valid(id)||!enabled())return false;const v=JSON.parse(raw),now=clock();if(v?.id!==id||!Number.isFinite(v.expires)||v.expires<now||v.expires>now+120000)return false;return record('similar',id);}catch{return false;}}
 function clear(){try{storage().removeItem(key);}catch{}}
 return Object.freeze({mark,consume,clear});
}
function mountJournal(root){
 if(root.BeaguActivityJournal)return;
 const doc=root.document;
 const message={school:'첫 학교를 발견했습니다!',office:'첫 교육지원청을 발견했습니다!',province:'첫 교육청을 발견했습니다!',national:'대한민국을 처음 발견했습니다!',like:'처음으로 좋아요를 눌렀습니다!'};
 let toast=null,timer=0;const celebrationQueue=[];
 function celebrate(k,name){
  const label=k==='anniversary'&&typeof name==='string'?name+'의 개교기념일을 축하합니다!':message[k];
  if(!label||!doc.body)return;
  if(toast){if(celebrationQueue.length<4)celebrationQueue.push([k,name]);return;}
  showCelebration(k,label);
 }
 function showCelebration(k,caption){
  if(!doc.body)return;
  toast=doc.createElement('div');toast.className='beagu-first-celebration';toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');toast.setAttribute('aria-atomic','true');
  const panel=doc.createElement('div');panel.className='beagu-first-celebration-panel';
  const mark=doc.createElement('span');mark.setAttribute('aria-hidden','true');mark.className='beagu-first-celebration-icon';mark.textContent=k==='like'?'♥':k==='anniversary'?'🎂':'✦';
  const label=doc.createElement('strong');label.textContent=caption;panel.append(mark,label);toast.append(panel);
  const sparks=doc.createElement('div');sparks.className='beagu-first-celebration-sparks';sparks.setAttribute('aria-hidden','true');
  for(let i=0;i<12;i++){const el=doc.createElement('i'),a=i*Math.PI/6;el.style.setProperty('--x',Math.round(Math.cos(a)*105)+'px');el.style.setProperty('--y',Math.round(Math.sin(a)*64)+'px');el.style.setProperty('--r',(i*47)+'deg');el.style.setProperty('--h',String((i*37+40)%360));sparks.append(el);}
  toast.append(sparks);doc.body.append(toast);timer=root.setTimeout(()=>{toast?.remove();toast=null;const next=celebrationQueue.shift();if(next)celebrate(...next);},2300);
 }
 const core=journalFactory(()=>root.localStorage,()=>Date.now(),celebrate);
 const catalog=()=>anniversaryIndex(root.BeaguSchoolAnniversaryCatalog,()=>Date.now());
 const receipt=similarReceipt(()=>root.sessionStorage,()=>Date.now(),core.enabled,core.record);
 root.BeaguActivityJournal=Object.freeze({...core,like:(k,id)=>core.record('like',k+':'+id),markSimilar:receipt.mark,consumeSimilar:receipt.consume,
 checkAnniversary:(id,name)=>core.celebrateAnniversary(catalog(),id,name),
 clear:()=>{receipt.clear();celebrationQueue.length=0;return core.clear();},setEnabled:on=>{if(!on){receipt.clear();celebrationQueue.length=0;}return core.setEnabled(on);}});
 function visit(){if(root.top===root&&doc.visibilityState==='visible')core.visit();}
 function settings(){
  for(const host of doc.querySelectorAll('#beaguUnifiedSettings,.personal-feed-settings,.region-feed-settings')){
   if(host.querySelector('[data-title-journal-settings]'))continue;
   const panel=doc.createElement('div');panel.dataset.titleJournalSettings='1';panel.className='beagu-title-journal-settings';
   const note=doc.createElement('p');note.textContent='향후 칭호를 위한 발견·좋아요·방문 기록은 이 브라우저에만 저장됩니다. 계정이나 서버로 전송하지 않습니다. 공용 기기에서는 중지하거나 삭제할 수 있어요.';
   const status=doc.createElement('p');status.className='beagu-title-journal-count';status.setAttribute('role','status');
   const toggle=doc.createElement('button');toggle.type='button';const reset=doc.createElement('button');reset.type='button';reset.textContent='칭호용 기록 삭제';
   function sync(){const s=core.stats();toggle.textContent=s.enabled?'칭호용 기록 중지':'칭호용 기록 시작';status.textContent='누적 발견 학교 '+s.all.school+'개 · 좋아요 '+s.all.like+'개 · 방문 '+s.visitDays+'일 · 기념일 축하 '+s.anniversaryVisits+'회';}
   toggle.addEventListener('click',()=>{root.BeaguActivityJournal.setEnabled(!core.enabled());sync();});
   reset.addEventListener('click',()=>{if(root.confirm('이 브라우저의 칭호용 활동 기록을 삭제할까요?')){root.BeaguActivityJournal.clear();sync();}});
   host.addEventListener('toggle',()=>{if(host.open)sync();});root.addEventListener('storage',e=>{if(e.key===null||e.key.startsWith('beagu-title-journal-v1:'))sync();});
   panel.append(note,status,toggle,reset);host.append(panel);sync();
  }
 }
 function init(){visit();settings();}
 if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',init,{once:true});else init();
 doc.addEventListener('visibilitychange',visit);
}
if(typeof module==='object'&&module.exports)module.exports={journalFactory,similarReceipt,anniversaryIndex,matchAnniversary};
if(root?.document)mountJournal(root);
})(typeof window!=='undefined'?window:null);
