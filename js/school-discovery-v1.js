/* Nationwide school discovery; public snapshot + verified Lv.2 type matches. */
(function(){'use strict';
function validNumber(n,min,max){return typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max;}
function recommendSize(id,directory,basics,limit=5){const target=basics.get(id)?.student_count;if(!validNumber(target,0,100000))return {target:null,rows:[]};const rows=[];for(const school of directory.values()){if(school.id===id)continue;const n=basics.get(school.id)?.student_count;if(validNumber(n,0,100000))rows.push({...school,value:n,difference:Math.abs(n-target)});}rows.sort((a,b)=>a.difference-b.difference||a.id.localeCompare(b.id));return {target,rows:rows.slice(0,limit)};}
function recommendPct(id,directory,index,preferred,limit=5){const target=index.get(id)?.percentiles;const years=[2025,2024,2023];if(years.includes(preferred))years.unshift(preferred);const year=years.find(y=>validNumber(target?.[y-2023],0,100));if(!year)return {year:null,target:null,rows:[]};const v=target[year-2023],rows=[];for(const school of directory.values()){if(school.id===id)continue;const n=index.get(school.id)?.percentiles?.[year-2023];if(validNumber(n,0,100))rows.push({...school,value:n,difference:Math.abs(n-v)});}rows.sort((a,b)=>a.difference-b.difference||a.id.localeCompare(b.id));return {year,target:v,rows:rows.slice(0,limit)};}
function directoryIndex(body){if(body?.schema_version!==2||body.source!=="public.schools"||!Array.isArray(body.rows)||body.count!==body.rows.length||body.count<6000||body.count>15000||!Number.isFinite(Date.parse(body.generated_at)))throw Error("DIRECTORY_INVALID");const map=new Map();for(const row of body.rows){if(!Array.isArray(row)||row.length!==5||!/^[A-Z0-9]{7}$/.test(row[0])||map.has(row[0])||typeof row[1]!=="string"||!row[1].trim())throw Error("DIRECTORY_INVALID");map.set(row[0],{id:row[0],name:row[1],region:typeof row[2]==="string"?row[2]:"",office:typeof row[3]==="string"?row[3]:""});}return {map,asOf:body.generated_at.slice(0,10)};}

const API=Object.freeze({recommendSize,recommendPct,directoryIndex});
if(typeof module==='object'&&module.exports){module.exports=API;return;}
const root=window,host=document.getElementById('reportSimilarSchools');
if(!host)return;
const idOk=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
const typeOk=t=>typeof t==='string'&&/^[EI][SN][TF][JP]$/.test(t);
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const modes=[['size','비슷한 규모'],['mbti','비슷한 유형'],['pct','비슷한 배구지수']];
let ctx=null,mode='size',school='',serial=0,key='',pendingDirectory=null,sourceContext;
const tabs=el('div','discovery-tabs'),description=el('p','discovery-description'),list=el('ul','discovery-list'),status=el('p','discovery-status');status.setAttribute('role','status');list.setAttribute('aria-label','전국 추천 학교');
const buttons=modes.map(([value,label])=>{const b=el('button','',label);b.type='button';b.addEventListener('click',()=>{mode=value;key='';refresh();});tabs.append(b);return b;});
host.append(el('h3','','닮은 학교 찾아보기'),el('p','discovery-intro','전국에서 이 학교와 닮은 곳을 자동으로 찾아요.'),tabs,description,list,status);
function assets(){if(!pendingDirectory)pendingDirectory=Promise.all([fetch('data/public-compare-school-directory-v1.json?v=20261122-directory1',{cache:'default'}).then(r=>{if(!r.ok)throw Error('DIRECTORY');return r.json();}).then(directoryIndex),root.BeaguPublicSchoolBasics2026.index()]).catch(e=>{pendingDirectory=null;throw e;});return pendingDirectory;}
function fmt(v){return v.toLocaleString('ko-KR',{maximumFractionDigits:2});}
function paint(rows,kind){list.replaceChildren();for(const row of rows){const li=el('li','');const a=el('a','discovery-link');a.href='school-report.html?school_id='+encodeURIComponent(row.id);const detail=el('span','discovery-identity');detail.append(el('strong','',row.name),el('small','',[row.region,row.office].filter(Boolean).join(' · ')));const val=kind==='size'?fmt(row.value)+'명 · '+fmt(row.difference)+'명 차이':kind==='pct'?fmt(row.value)+'백분위 · '+fmt(row.difference)+'p 차이':row.type;a.append(detail,el('span','discovery-value',val),el('span','discovery-arrow','›'));li.append(a);list.append(li);}status.textContent=rows.length?'':'확인된 추천 학교가 없습니다.';}
function verified(c){try{return c?.level===2&&/^[a-f0-9]{64}$/.test(c.token)&&localStorage.getItem('beagu-level-session-v1')===c.token&&!document.hidden;}catch{return false;}}
function contextNow(){return typeof sourceContext==='function'?sourceContext():ctx;}
function invalidate(){serial++;key='';if(mode==='mbti'){list.replaceChildren();description.textContent='학교문화 유형은 Lv.2에서 확인할 수 있어요.';status.textContent='';}}
async function refresh(){
 const c=contextNow();ctx=c;if(!c||c.demo||!idOk(c.id)){invalidate();host.hidden=true;return;}
 if(school!==c.id){school=c.id;mode='size';key='';serial++;}
 host.hidden=false;buttons.forEach((b,i)=>{const v=modes[i][0];b.textContent=modes[i][1]+(v==='mbti'&&!verified(c)?' 🔒':'');b.setAttribute('aria-pressed',String(v===mode));});
 const selectedMode=mode;
 const stamp=JSON.stringify([c.id,mode,mode==='pct'?c.year:null,mode==='pct'?c.index?.size:null,mode==='mbti'?c.level:null,mode==='mbti'?c.token:null,mode==='mbti'?c.generation:null]);
 if(stamp===key)return;key=stamp;const seq=++serial;
 list.replaceChildren();description.textContent='';status.textContent='학교를 찾는 중…';
 if(mode==='mbti'&&!verified(c)){description.textContent='Lv.2에서 같은 학교문화 유형의 학교를 볼 수 있어요.';status.textContent='';return;}
 const current=()=>{const now=contextNow();return seq===serial&&mode===selectedMode&&now?.id===c.id&&!now.demo&&(selectedMode!=='mbti'||(verified(now)&&now.token===c.token&&now.generation===c.generation));};
 try{
  const [directory,basics]=await assets();if(!current())return;
  if(selectedMode==='size'){const result=recommendSize(c.id,directory.map,basics);description.textContent=result.target===null?'2026 학교알리미 학생 수 자료가 없습니다.':'2026 학생 수 '+fmt(result.target)+'명과 가까운 학교 · 전국 명부 '+directory.asOf;paint(result.rows,'size');return;}
  if(selectedMode==='pct'){const result=recommendPct(c.id,directory.map,c.index instanceof Map?c.index:new Map(),c.year);description.textContent=result.year===null?'공개된 과거 백분위가 없습니다.':result.year+'년 공개 '+fmt(result.target)+'백분위와 가까운 학교 · 동일 연도만 비교 (2026년 비교 미지원)';paint(result.rows,'pct');return;}
  const response=await fetch(SUPABASE_URL+'/functions/v1/beagu-school-culture-v1',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Beagu-Session':c.token},body:JSON.stringify({action:'similar',schoolId:c.id})});
  if(!response.ok)throw Error('MBTI');const value=await response.json();if(!current())return;
  if(value?.status!=='ready'||value.level!==2||value.schoolId!==c.id||!typeOk(value.type)||!/^2026:[1-9]\d*:[1-9]\d*$/.test(value.edition)||!Array.isArray(value.matches)){description.textContent='현재 공개된 유형을 확인하지 못했습니다.';status.textContent='';return;}
  const seen=new Set([c.id]),rows=[];for(const row of value.matches.slice(0,5)){if(!idOk(row?.schoolId)||seen.has(row.schoolId)||row.type!==value.type||!directory.map.has(row.schoolId))continue;seen.add(row.schoolId);rows.push({...directory.map.get(row.schoolId),type:value.type});}
  description.textContent='2026 학교문화 유형 '+value.type+' · 같은 유형의 확인된 학교 (참고용)';paint(rows,'mbti');
 }catch(_){if(current()){list.replaceChildren();status.textContent='추천 자료를 확인하지 못했습니다. 다시 탭을 선택해 주세요.';key='';}}
}
root.BeaguSchoolDiscovery=Object.freeze({update(readContext){sourceContext=readContext;void refresh();},invalidate});
for(const event of ['beagu:participation-logged-out','beagu:level-state-change','pagehide'])root.addEventListener(event,invalidate);
root.addEventListener('beagu:level-state-updated',e=>{if(e.detail?.status==='error'||[0,1].includes(Number(e.detail?.level)))invalidate();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)invalidate();else if(sourceContext)void refresh();});
root.addEventListener('pageshow',()=>{if(sourceContext)void refresh();});

})();
