/* Public TOP10 contains labels only. On an older backend, retain TOP5 for compatibility. */
(()=>{
'use strict';
async function readRegionRanking(client){
 const primary=await client.rpc('beagu_region_interest_top10_v1');
 if(!primary.error)return {data:primary.data,limit:10};
 // Only an absent RPC permits fallback; authentication or transport errors fail closed.
 if(!['PGRST202','42883'].includes(primary.error.code))throw Error('unavailable');
 const legacy=await client.rpc('beagu_region_interest_top5_v1');
 if(legacy.error)throw Error('unavailable');
 return {data:legacy.data,limit:5};
}
if(typeof module==='object'&&module.exports){module.exports={readRegionRanking};return;}
const root=document.getElementById('beaguRegionInterest'),schoolRank=document.getElementById('beaguInterest'),panel=document.getElementById('regionPanel'),region=document.getElementById('regionSelect'),office=document.getElementById('officeSelect');
if(!root||!panel||!region||!office)return;
const list=root.querySelector('[data-region-interest-list]'),status=root.querySelector('[data-region-interest-status]');
if(!list||!status)return;
const client=typeof supabaseClient!=='undefined'?supabaseClient:window.supabaseClient;
if(!client)return;
const short=(r,o)=>{
 if(r==='경남'){if(o==='창원교육지원청')return '창원(본청)';if(o==='창원교육지원청(마산센터)')return '마산센터';if(o==='창원교육지원청(진해센터)')return '진해센터';}
 if(r==='세종'&&o==='세종특별자치시교육청')return '세종교육청';
 const name=o.replace(/^(전남광주통합특별시|강원특별자치도|전북특별자치도|제주특별자치도|세종특별자치시|서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|강원도|경기도|충청북도|충청남도|전라북도|전라남도|경상북도|경상남도|제주도)/,'').replace(/교육지원청$/,'');
 return name||o;
};
let loadedAt=0,request=0,lastToken='';
const token=()=>{try{return sessionStorage.getItem('beagu-level-session-v1')||'';}catch(_){return '';}};
const verifiedToken=()=>{const level=document.getElementById('beaguLevelState')?.dataset.level;const t=token();return (level==='1'||level==='2')&&/^[a-f0-9]{64}$/.test(t)?t:'';};
async function readForLevel(t){if(t){try{const res=await fetch('https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-region-interest-v2',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Beagu-Session':t},body:'{}',signal:AbortSignal.timeout(5000)});if(res.ok){const j=await res.json();if(Array.isArray(j.rising))return {data:j.rising,limit:10,metrics:true};}}catch(_){/* public label-only fallback */}}return readRegionRanking(client);}
const validCount=x=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
const validGrowth=x=>typeof x==='number'&&Number.isSafeInteger(x);
const visible=()=>!panel.hidden&&!document.hidden;
const el=(tag,cls,value)=>{const n=document.createElement(tag);n.className=cls;if(value!==undefined)n.textContent=value;return n;};
async function load(force=false){
 const t=verifiedToken();
 if(!visible()||(!force&&t===lastToken&&Date.now()-loadedAt<900000))return;
 const seq=++request;
 try{
  const {data,limit,metrics}=await readForLevel(t);
  if(seq!==request||!visible()||t!==verifiedToken())return;
  if(!Array.isArray(data))throw Error('unavailable');
  const rows=data.filter(r=>r&&typeof r.region==='string'&&r.region.length>0&&r.region.length<=24&&typeof r.office==='string'&&r.office.length>0&&r.office.length<=120).slice(0,limit);
  const title=root.querySelector('#beaguRegionInterestTitle');
  if(title){
   let label=title.querySelector('.beagu-region-ranking-limit');
   if(!label){label=el('span','beagu-region-ranking-limit');title.append(label);}
   label.textContent=' TOP'+limit;
  }
  list.replaceChildren();
  rows.forEach((r,i)=>{const item=el('li','beagu-interest-item');if(!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches){item.classList.add('beagu-rank-arrival');item.style.setProperty('--beagu-rank-delay',String(i*60)+'ms');}const body=el('button','beagu-interest-link');body.type='button';const label=r.region+' '+short(r.region,r.office);body.setAttribute('aria-label',label+' 학교 조회');
  body.append(el('span','beagu-interest-rank',String(i+1)),el('strong','beagu-interest-school',label));
  if(metrics&&t&&validCount(r.selections)&&validGrowth(r.growth)){const n=r.growth;body.append(el('span','beagu-interest-number','최근 '+r.selections.toLocaleString('ko-KR')+'회 · '+(n>0?'↑ +':n<0?'↓ -':'→ ')+Math.abs(n).toLocaleString('ko-KR')+'회'));}
  body.addEventListener('click',event=>{if(!Array.from(region.options).some(o=>o.value===r.region)){status.hidden=false;status.textContent='해당 시도를 조회할 수 없습니다.';return;}region.value=r.region;region.dispatchEvent(new CustomEvent('change',{bubbles:true,detail:{rankingOffice:r.office,onSelected:event.isTrusted?()=>recordSelection(r.region,r.office):undefined}}));});item.append(body);list.append(item);});
  status.hidden=rows.length>0;status.textContent=rows.length?'':'아직 집계된 지역 선택 기록이 없습니다.';loadedAt=Date.now();lastToken=t;
 }catch(_){if(seq===request){list.replaceChildren();status.hidden=false;status.textContent='급상승 지역을 불러오지 못했습니다.';}}
}
function mode(){root.hidden=panel.hidden;if(schoolRank)schoolRank.hidden=!panel.hidden;if(visible())void load();}
function recordSelection(selectedRegion,selectedOffice){
 if(panel.hidden||office.disabled||region.value!==selectedRegion||office.value!==selectedOffice||!selectedRegion||!selectedOffice)return;
 const v=window.beaguVisitor;if(!/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(String(v||'')))return;
 // A real office selection completes the pair. No calls on province-only changes, pagination or rerenders.
 void Promise.resolve(client.rpc('beagu_record_region_interest_v1',{p_region:selectedRegion,p_office:selectedOffice,p_visitor:v})).catch(()=>{});
}
office.addEventListener('change',e=>{if(e.isTrusted)recordSelection(region.value,office.value);});
new MutationObserver(mode).observe(panel,{attributes:true,attributeFilter:['hidden']});
setInterval(()=>{if(visible())void load(true);},900000);
document.addEventListener('visibilitychange',()=>{if(visible())void load()});
function authChanged(){if(verifiedToken()===lastToken)return;++request;loadedAt=0;list.querySelectorAll('.beagu-interest-number').forEach(n=>n.remove());if(visible())void load(true);}
window.addEventListener('beagu:level-state-updated',authChanged);window.addEventListener('beagu:level-state-change',authChanged);
mode();
})();
