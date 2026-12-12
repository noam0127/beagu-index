/* Nationwide school discovery; public snapshot + verified Lv.2 type matches. */
(function(){'use strict';
function validNumber(n,min,max){return typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max;}
function recommendSize(id,directory,basics,limit=5){const target=basics.get(id)?.student_count;if(!validNumber(target,0,100000))return {target:null,rows:[]};const rows=[];for(const school of directory.values()){if(school.id===id)continue;const n=basics.get(school.id)?.student_count;if(validNumber(n,0,100000))rows.push({...school,value:n,difference:Math.abs(n-target)});}rows.sort((a,b)=>a.difference-b.difference||a.id.localeCompare(b.id));return {target,rows:rows.slice(0,limit)};}
function recommendPct(id,directory,index,preferred,limit=5){const target=index.get(id)?.percentiles;const years=[2025,2024,2023];if(years.includes(preferred))years.unshift(preferred);const year=years.find(y=>validNumber(target?.[y-2023],0,100));if(!year)return {year:null,target:null,rows:[]};const v=target[year-2023],rows=[];for(const school of directory.values()){if(school.id===id)continue;const n=index.get(school.id)?.percentiles?.[year-2023];if(validNumber(n,0,100))rows.push({...school,value:n,difference:Math.abs(n-v)});}rows.sort((a,b)=>a.difference-b.difference||a.id.localeCompare(b.id));return {year,target:v,rows:rows.slice(0,limit)};}
function directoryIndex(body){if(body?.schema_version!==2||body.source!=="public.schools"||!Array.isArray(body.rows)||body.count!==body.rows.length||body.count<6000||body.count>15000||!Number.isFinite(Date.parse(body.generated_at)))throw Error("DIRECTORY_INVALID");const map=new Map();for(const row of body.rows){if(!Array.isArray(row)||row.length!==5||!/^[A-Z0-9]{7}$/.test(row[0])||map.has(row[0])||typeof row[1]!=="string"||!row[1].trim())throw Error("DIRECTORY_INVALID");map.set(row[0],{id:row[0],name:row[1],region:typeof row[2]==="string"?row[2]:"",office:typeof row[3]==="string"?row[3]:""});}return {map,asOf:body.generated_at.slice(0,10)};}

function minLevel(mode){return mode==='size'?0:mode==='history'?1:mode==='current'||mode==='mbti'?2:Infinity;}
function modeAllowed(mode,level){return [0,1,2].includes(level)&&level>=minLevel(mode);}
function historicalScore(index,id,year){const p=index.get(id)?.percentiles;if(!Array.isArray(p))return null;const entries=[2023,2024,2025].filter(y=>(year==='mean'||Number(year)===y)&&validNumber(p[y-2023],0,100));if(!entries.length)return null;return {value:entries.reduce((s,y)=>s+p[y-2023],0)/entries.length,years:entries};}
function recommendHistorical(id,directory,index,year='mean',limit=5){const target=historicalScore(index,id,year);if(!target)return {target:null,rows:[]};const rows=[];for(const school of directory.values()){if(school.id===id)continue;const score=historicalScore(index,school.id,year);if(score)rows.push({...school,...score,difference:Math.abs(score.value-target.value)});}rows.sort((a,b)=>a.difference-b.difference||b.years.length-a.years.length||a.id.localeCompare(b.id));return {target,rows:rows.slice(0,limit)};}
const API=Object.freeze({recommendSize,recommendPct,directoryIndex,minLevel,modeAllowed,historicalScore,recommendHistorical});
if(typeof module==='object'&&module.exports){module.exports=API;return;}
const root=window,host=document.getElementById('reportSimilarSchools');
if(!host)return;
const idOk=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
const typeOk=t=>typeof t==='string'&&/^[EI][SN][TF][JP]$/.test(t);
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const modes=[['size','규모'],['history','역대지수'],['current','현재지수'],['mbti','유형']];
let ctx=null,mode='size',school='',serial=0,key='',pendingDirectory=null,sourceContext,historyYear='mean',invalidated=false;
let deck=[],deckIndex=-1,deckCurrent=null;
const tabs=el('div','discovery-tabs'),description=el('p','discovery-description'),list=el('ul','discovery-list'),status=el('p','discovery-status');status.setAttribute('role','status');list.setAttribute('aria-label','전국 추천 학교');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','닮은 학교 비교 기준');tabs.setAttribute('data-detail-rail','filter');
const buttons=modes.map(([value,label])=>{const b=el('button','',label);b.type='button';b.addEventListener('click',()=>{mode=value;key='';refresh();});tabs.append(b);return b;});
const historyChoice=el('label','discovery-year'),yearSelect=el('select','');historyChoice.append(el('span','','비교 연도'));yearSelect.setAttribute('aria-label','역대지수 비교 연도');for(const [v,label] of [['mean','2023~2025 평균'],['2023','2023년'],['2024','2024년'],['2025','2025년']]){const option=el('option','',label);option.value=v;yearSelect.append(option);}yearSelect.addEventListener('change',()=>{historyYear=yearSelect.value;key='';refresh();});historyChoice.append(yearSelect);historyChoice.hidden=true;
const upgrade=el('button','discovery-upgrade','');upgrade.type='button';upgrade.hidden=true;
upgrade.addEventListener('click',()=>{const needed=minLevel(mode);if(!modeAllowed(mode,verifiedLevel(contextNow()))&&[1,2].includes(needed))document.getElementById('tier'+needed)?.click();});
const discover=el('button','discovery-reveal','새로운 학교 발견하기');discover.type='button';discover.hidden=true;
const progress=el('p','discovery-progress','');progress.setAttribute('aria-live','polite');progress.hidden=true;
function clearDeck(){deck=[];deckIndex=-1;deckCurrent=null;list.replaceChildren();list.hidden=true;discover.hidden=true;progress.hidden=true;progress.textContent='';}
function showNext(){
 if(!deck.length||!deckCurrent?.()){clearDeck();return;}
 deckIndex=(deckIndex+1)%deck.length;list.hidden=false;deck.forEach((li,i)=>{li.hidden=i!==deckIndex;});
 progress.hidden=false;progress.textContent=(deckIndex+1)+' / '+deck.length+'번째 추천 학교';
 discover.textContent=deckIndex===deck.length-1?'처음부터 다시 보기':'다음 학교 발견하기';
 discover.hidden=deck.length===1;
}
discover.addEventListener('click',showNext);
host.append(el('p','discovery-kicker','✦ 학교 탐험'),el('h3','','이 학교도 궁금하실걸요?'),el('p','discovery-intro','비슷한 특징을 가진 학교를 하나씩 발견해 보세요.'),tabs,historyChoice,description,list,progress,discover,status,upgrade);
clearDeck();
root.BeaguDetailRails?.mount(tabs);
function directoryAsset(){if(!pendingDirectory)pendingDirectory=fetch('data/public-compare-school-directory-v1.json?v=20261122-directory1',{cache:'default'}).then(r=>{if(!r.ok)throw Error('DIRECTORY');return r.json();}).then(directoryIndex).catch(e=>{pendingDirectory=null;throw e;});return pendingDirectory;}
function assets(kind){return Promise.all([directoryAsset(),kind==='size'?root.BeaguPublicSchoolBasics2026.index():Promise.resolve(null)]);}
function fmt(v){return v.toLocaleString('ko-KR',{maximumFractionDigits:2});}
function paint(rows,kind,current){
 clearDeck();deckCurrent=current;
 for(const row of rows){
  const li=el('li','');li.hidden=true;const a=el('a','discovery-link');a.href='school-report.html?school_id='+encodeURIComponent(row.id);
  a.addEventListener('click',e=>{if(!current()){e.preventDefault?.();clearDeck();return;}if(e.isTrusted===true&&e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey)root.BeaguActivityJournal?.markSimilar(row.id);});
  const detail=el('span','discovery-identity');detail.append(el('strong','',row.name),el('small','',[row.region,row.office].filter(Boolean).join(' · ')));
  const val=kind==='size'?fmt(row.value)+'명 · '+fmt(row.difference)+'명 차이':(kind==='history'||kind==='current')?fmt(row.value)+'백분위 · '+fmt(row.difference)+'p 차이'+(kind==='history'&&historyYear==='mean'?' · '+row.years.join('/'):''):row.type;
  a.append(detail,el('span','discovery-value',val),el('span','discovery-arrow','›'));li.append(a);list.append(li);deck.push(li);
 }
 discover.textContent='새로운 학교 발견하기';discover.hidden=!deck.length;status.textContent=deck.length?'':'확인된 추천 학교가 없습니다.';
}
function verifiedLevel(c){try{return !invalidated&&[1,2].includes(c?.level)&&/^[a-f0-9]{64}$/.test(c.token)&&localStorage.getItem('beagu-level-session-v1')===c.token&&!document.hidden?c.level:0;}catch{return 0;}}
function contextNow(){return typeof sourceContext==='function'?sourceContext():ctx;}
function suspend(){serial++;key='';upgrade.hidden=true;buttons.forEach((b,i)=>{b.textContent=modes[i][1]+(minLevel(modes[i][0])>0?' 🔒':'');});if(mode!=='size'){clearDeck();description.textContent='인증 상태를 다시 확인해 주세요.';status.textContent='';historyChoice.hidden=true;}}
function invalidate(){invalidated=true;suspend();}
async function refresh(){
 const c=contextNow();ctx=c;if(!c||c.demo||!idOk(c.id)){invalidate();host.hidden=true;return;}
 if(school!==c.id){school=c.id;mode='size';historyYear='mean';yearSelect.value=historyYear;key='';serial++;}
 const level=verifiedLevel(c);
 host.hidden=false;buttons.forEach((b,i)=>{const v=modes[i][0];b.textContent=modes[i][1]+(!modeAllowed(v,level)?' 🔒':'');b.setAttribute('aria-pressed',String(v===mode));});
 historyChoice.hidden=mode!=='history'||!modeAllowed(mode,level);
 root.BeaguDetailRails?.sync(tabs);
 const selectedMode=mode,selectedYear=historyYear;
 const stamp=JSON.stringify([c.id,mode,level,mode==='history'?selectedYear:null,mode==='history'?c.index?.size:null,mode!=='size'?c.token:null,mode!=='size'?c.generation:null]);
 if(stamp===key)return;key=stamp;const seq=++serial;upgrade.hidden=true;
 clearDeck();description.textContent='';status.textContent='학교를 찾는 중…';
 if(!modeAllowed(mode,level)){description.textContent='🔒 Lv.'+minLevel(mode)+' 전용';upgrade.textContent=minLevel(mode)===1?'Lv.1 인증':'Lv.2 참여';upgrade.hidden=false;status.textContent='';return;}
 const current=()=>{const now=contextNow();return seq===serial&&mode===selectedMode&&historyYear===selectedYear&&now?.id===c.id&&!now.demo&&modeAllowed(selectedMode,verifiedLevel(now))&&(selectedMode==='size'||(now.token===c.token&&now.generation===c.generation));};
 try{
  const [directory,basics]=await assets(selectedMode);if(!current())return;
  if(selectedMode==='size'){const result=recommendSize(c.id,directory.map,basics);description.textContent=result.target===null?'2026 학교알리미 학생 수 자료가 없습니다.':'학교알리미 2026 · '+fmt(result.target)+'명 · 명부 '+directory.asOf;paint(result.rows,'size',current);return;}
  if(selectedMode==='history'){const result=recommendHistorical(c.id,directory.map,c.index instanceof Map?c.index:new Map(),selectedYear);description.textContent=result.target===null?'선택한 기간의 공개 백분위가 없습니다.':(selectedYear==='mean'?'2023~2025 평균 ('+result.target.years.join('/')+'년) · 학교별 포함 연도 다름':selectedYear+'년 · 동일 연도 비교')+' · '+fmt(result.target.value)+'백분위 기준';paint(result.rows,'history',current);return;}
  if(selectedMode==='current'){
   const response=await fetch(SUPABASE_URL+'/functions/v1/beagu-school-culture-v1',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Beagu-Session':c.token},body:JSON.stringify({action:'similar-current',schoolId:c.id})});
   if(!response.ok)throw Error('CURRENT');const value=await response.json();if(!current())return;
   if(value?.status!=='ready'||value.level!==2||value.schoolId!==c.id||value.year!==2026||!validNumber(value.target,0,100)||!Array.isArray(value.matches)){description.textContent='현재 공개된 2026년 배구지수를 확인하지 못했습니다.';status.textContent='';return;}
   const seen=new Set([c.id]),rows=[];for(const row of value.matches.slice(0,5)){if(!idOk(row?.schoolId)||seen.has(row.schoolId)||!validNumber(row.value,0,100)||!directory.map.has(row.schoolId))continue;seen.add(row.schoolId);rows.push({...directory.map.get(row.schoolId),value:row.value,difference:Math.abs(row.value-value.target)});}
   rows.sort((a,b)=>a.difference-b.difference||a.id.localeCompare(b.id));description.textContent='2026년 '+fmt(value.target)+'백분위 기준 · 동일 연도 비교';paint(rows,'current',current);return;
  }
  const response=await fetch(SUPABASE_URL+'/functions/v1/beagu-school-culture-v1',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Beagu-Session':c.token},body:JSON.stringify({action:'similar',schoolId:c.id})});
  if(!response.ok)throw Error('MBTI');const value=await response.json();if(!current())return;
  if(value?.status!=='ready'||value.level!==2||value.schoolId!==c.id||!typeOk(value.type)||!/^2026:[1-9]\d*:[1-9]\d*$/.test(value.edition)||!Array.isArray(value.matches)){description.textContent='현재 공개된 유형을 확인하지 못했습니다.';status.textContent='';return;}
  const seen=new Set([c.id]),rows=[];for(const row of value.matches.slice(0,5)){if(!idOk(row?.schoolId)||seen.has(row.schoolId)||row.type!==value.type||!directory.map.has(row.schoolId))continue;seen.add(row.schoolId);rows.push({...directory.map.get(row.schoolId),type:value.type});}
  description.textContent='2026 학교문화 유형 '+value.type+' · 같은 유형의 확인된 학교 (참고용)';paint(rows,'mbti',current);
 }catch(_){if(current()){clearDeck();status.textContent='추천 자료를 확인하지 못했습니다. 다시 탭을 선택해 주세요.';key='';}}
}
root.BeaguSchoolDiscovery=Object.freeze({update(readContext){sourceContext=readContext;invalidated=false;void refresh();},invalidate});
for(const event of ['beagu:participation-logged-out','beagu:level-state-change'])root.addEventListener(event,invalidate);
root.addEventListener('pagehide',suspend);
root.addEventListener('beagu:level-state-updated',e=>{const c=contextNow(),level=Number(e.detail?.level);if(e.detail?.status==='error'||level===0||([1,2].includes(level)&&level<(c?.level||0)))invalidate();});
root.addEventListener('storage',e=>{if(e.key==='beagu-level-session-v1'||e.key===null){invalidate();if(sourceContext)void refresh();}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();else if(sourceContext)void refresh();});
root.addEventListener('pageshow',()=>{if(sourceContext)void refresh();});

})();
