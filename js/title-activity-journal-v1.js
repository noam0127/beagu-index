/* Device-local title journal and first-event effects; no new network collection. */
(function(root){'use strict';
function journalFactory(storage,clock,celebrate){
 const p='beagu-title-journal-v1:',disabled=p+'disabled';
 const categories=['school','office','province','national','like','similar'];
 const idOk=(k,id)=>{
  if(typeof id!=='string'||!id.length||id.length>160)return false;
  if(k==='school'||k==='similar')return /^[A-Z0-9]{7}$/.test(id);
  if(k==='national')return id==='national';
  if(k==='office'||k==='province'){const parts=id.split('\u001f');return parts.length===2&&/^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|재외한국학교)$/.test(parts[0])&&(k==='province'?parts[1]==='':parts[1].length>0&&!/[\x00-\x1f\x7f]/.test(parts[1]));}
  if(k==='like'){const i=id.indexOf(':');return i>0&&['school','office','province','national'].includes(id.slice(0,i))&&idOk(id.slice(0,i),id.slice(i+1));}
  return false;
 };
 function day(){const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(clock()));const part=k=>parts.find(x=>x.type===k).value;return part('year')+'-'+part('month')+'-'+part('day');}
 function season(d){return Number(d.slice(0,4))-(d.slice(5,10)<'10-01'?1:0);}
 function enabled(){try{return storage().getItem(disabled)!=='1';}catch{return false;}}
 function put(k){const s=storage();if(s.getItem(k)==='1')return false;s.setItem(k,'1');return true;}
 function record(k,id){
  if(!idOk(k,id)||!enabled())return false;
  try{const d=day();const suffix=k+':'+id;const fresh=put(p+'all:'+suffix);put(p+'season:'+season(d)+':'+suffix);put(p+'day:'+d);
   if(fresh&&put(p+'first:'+k)&&k!=='similar')celebrate(k);
   return fresh;
  }catch{return false;}
 }
 function visit(){if(!enabled())return false;try{return put(p+'day:'+day());}catch{return false;}}
 function stats(){
  const all=Object.fromEntries(categories.map(k=>[k,0])),current={...all},days=[];const yr=season(day());
  try{const s=storage();for(let i=0;i<s.length;i++){const key=s.key(i);if(typeof key!=='string'||!key.startsWith(p)||s.getItem(key)!=='1')continue;const tail=key.slice(p.length);
    if(tail.startsWith('all:')){const kind=tail.slice(4).split(':')[0];if(categories.includes(kind)&&idOk(kind,tail.slice(5+kind.length)))all[kind]++;}
    else if(tail.startsWith('season:'+yr+':')){const x=tail.slice(('season:'+yr+':').length),i=x.indexOf(':'),kind=x.slice(0,i);if(categories.includes(kind)&&idOk(kind,x.slice(i+1)))current[kind]++;}
    else if(/^day:\d{4}-\d{2}-\d{2}$/.test(tail))days.push(tail.slice(4));
  }}catch{}
  const set=new Set(days),today=day();let cursor=Date.parse(today+'T00:00:00Z'),streak=0;if(!set.has(today))cursor-=86400000;
  while(set.has(new Date(cursor).toISOString().slice(0,10))){streak++;cursor-=86400000;}
  return {schema:1,enabled:enabled(),season:yr,all,current,visitDays:set.size,streak};
 }
 function setEnabled(on){try{if(on)storage().removeItem(disabled);else storage().setItem(disabled,'1');return true;}catch{return false;}}
 function clear(){try{const s=storage(),keys=[];for(let i=0;i<s.length;i++){const k=s.key(i);if(k?.startsWith(p)&&k!==disabled)keys.push(k);}keys.forEach(k=>s.removeItem(k));return true;}catch{return false;}}
 return Object.freeze({record,visit,stats,setEnabled,clear,enabled});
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
 let toast=null,timer=0;
 function celebrate(k){
  if(!doc.body||!message[k])return;
  if(toast)toast.remove();root.clearTimeout(timer);
  toast=doc.createElement('div');toast.className='beagu-first-celebration';toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');toast.setAttribute('aria-atomic','true');
  const panel=doc.createElement('div');panel.className='beagu-first-celebration-panel';
  const mark=doc.createElement('span');mark.setAttribute('aria-hidden','true');mark.className='beagu-first-celebration-icon';mark.textContent=k==='like'?'♥':'✦';
  const label=doc.createElement('strong');label.textContent=message[k];panel.append(mark,label);toast.append(panel);
  const sparks=doc.createElement('div');sparks.className='beagu-first-celebration-sparks';sparks.setAttribute('aria-hidden','true');
  for(let i=0;i<12;i++){const el=doc.createElement('i'),a=i*Math.PI/6;el.style.setProperty('--x',Math.round(Math.cos(a)*105)+'px');el.style.setProperty('--y',Math.round(Math.sin(a)*64)+'px');el.style.setProperty('--r',(i*47)+'deg');el.style.setProperty('--h',String((i*37+40)%360));sparks.append(el);}
  toast.append(sparks);doc.body.append(toast);timer=root.setTimeout(()=>{toast?.remove();toast=null;},2300);
 }
 const core=journalFactory(()=>root.localStorage,()=>Date.now(),celebrate);
 const receipt=similarReceipt(()=>root.sessionStorage,()=>Date.now(),core.enabled,core.record);
 root.BeaguActivityJournal=Object.freeze({...core,like:(k,id)=>core.record('like',k+':'+id),markSimilar:receipt.mark,consumeSimilar:receipt.consume,clear:()=>{receipt.clear();return core.clear();},setEnabled:on=>{if(!on)receipt.clear();return core.setEnabled(on);}});
 function visit(){if(root.top===root&&doc.visibilityState==='visible')core.visit();}
 function settings(){
  for(const host of doc.querySelectorAll('#beaguUnifiedSettings,.personal-feed-settings,.region-feed-settings')){
   if(host.querySelector('[data-title-journal-settings]'))continue;
   const panel=doc.createElement('div');panel.dataset.titleJournalSettings='1';panel.className='beagu-title-journal-settings';
   const note=doc.createElement('p');note.textContent='향후 칭호를 위한 발견·좋아요·방문 기록은 이 브라우저에만 저장됩니다. 계정이나 서버로 전송하지 않습니다. 공용 기기에서는 중지하거나 삭제할 수 있어요.';
   const status=doc.createElement('p');status.className='beagu-title-journal-count';status.setAttribute('role','status');
   const toggle=doc.createElement('button');toggle.type='button';const reset=doc.createElement('button');reset.type='button';reset.textContent='칭호용 기록 삭제';
   function sync(){const s=core.stats();toggle.textContent=s.enabled?'칭호용 기록 중지':'칭호용 기록 시작';status.textContent='누적 발견 학교 '+s.all.school+'개 · 좋아요 '+s.all.like+'개 · 방문 '+s.visitDays+'일';}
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
if(typeof module==='object'&&module.exports)module.exports={journalFactory,similarReceipt};
if(root?.document)mountJournal(root);
})(typeof window!=='undefined'?window:null);
