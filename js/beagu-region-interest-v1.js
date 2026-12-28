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
let loadedAt=0,request=0,lastToken='',pending=null,rows=[],limit=10;
const rankingDay=()=>Math.floor((Date.now()+32400000)/86400000);
let activeDay=rankingDay();
function resetDay(){
 const next=rankingDay();if(next===activeDay)return false;
 activeDay=next;++request;pending=null;rows=[];loadedAt=0;return true;
}
const verifiedToken=()=>{try{const level=document.getElementById('beaguLevelState')?.dataset.level;return level==='1'||level==='2'?localStorage.getItem('beagu-level-session-v1')||localStorage.getItem('beagu-member-login-session-v2')||'':'';}catch(_){return '';}};
const visible=()=>!panel.hidden&&!document.hidden;
const el=(tag,cls,value)=>{const n=document.createElement(tag);n.className=cls;if(value!==undefined)n.textContent=value;return n;};
function render(animate=false){
 const changed=resetDay();
 list.replaceChildren();
 if(changed||!rows.length){status.hidden=false;status.textContent='오늘 집계된 지역 선택 기록이 아직 없습니다.';}
 rows.forEach((r,i)=>{const item=el('li','beagu-interest-item');if(animate&&!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches){item.classList.add('beagu-rank-arrival');item.style.setProperty('--beagu-rank-delay',String(i*60)+'ms');}
 const body=el('button','beagu-interest-link');body.type='button';const label=r.region+' '+short(r.region,r.office);body.setAttribute('aria-label',label+' 학교 조회');
 body.append(el('span','beagu-interest-rank',String(i+1)),el('strong','beagu-interest-school',label));
 const mark=window.BeaguRankingSnapshot?.rankMeta(r,!!lastToken&&lastToken===verifiedToken());if(mark){const tag=el('span','beagu-interest-change '+mark.kind,mark.text);tag.setAttribute('aria-label',mark.label);body.append(tag);body.setAttribute('aria-label',label+' 학교 조회 · '+mark.label);}
 body.addEventListener('click',event=>{if(!Array.from(region.options).some(o=>o.value===r.region)){status.hidden=false;status.textContent='해당 시도를 조회할 수 없습니다.';return;}region.value=r.region;region.dispatchEvent(new CustomEvent('change',{bubbles:true,detail:{rankingOffice:r.office,onSelected:event.isTrusted?()=>recordSelection(r.region,r.office):undefined}}));});item.append(body);list.append(item);});
}
async function load(force=false){
 if(resetDay())render();
 const token=verifiedToken();
 if(!visible()||(!force&&token===lastToken&&Date.now()-loadedAt<2700000)||pending?.token===token)return;
 const entry={token};pending=entry;const seq=++request;
 try{
  const snapshot=window.BeaguRankingSnapshot?await window.BeaguRankingSnapshot.read(token):null;
  const result=snapshot?{data:snapshot.regions,limit:10}:await readRegionRanking(client);
  if(resetDay()){render();if(visible())void load(true);return;}
  if(seq!==request||!visible()||token!==verifiedToken())return;
  if(!Array.isArray(result.data))throw Error('unavailable');
  limit=result.limit;
  rows=result.data.filter(r=>r&&typeof r.region==='string'&&r.region.length>0&&r.region.length<=24&&typeof r.office==='string'&&r.office.length>0&&r.office.length<=120).slice(0,limit).map(r=>({region:r.region,office:r.office,is_new:snapshot!==null&&r.is_new===true,...(snapshot&&token&&Number.isInteger(r.rank_shift)?{rank_shift:r.rank_shift}:{})}));
  const title=root.querySelector('#beaguRegionInterestTitle');
  if(title){let label=title.querySelector('.beagu-region-ranking-limit');if(!label){label=el('span','beagu-region-ranking-limit');title.append(label);}label.textContent=' TOP'+limit;}
  lastToken=token;loadedAt=Date.now();render(true);
  status.hidden=rows.length>0;status.textContent=rows.length?'':'오늘 집계된 지역 선택 기록이 아직 없습니다.';
 }catch(_){if(resetDay()){render();if(visible())void load(true);return;}if(seq===request){rows=[];list.replaceChildren();status.hidden=false;status.textContent='급상승 지역을 불러오지 못했습니다.';}}
 finally{if(pending===entry)pending=null;}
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
setInterval(()=>{if(visible())void load(true);},2700000);
window.BeaguRankingSnapshot?.scheduleDayReset(()=>{if(resetDay())render();if(visible())void load(true);});
window.addEventListener('focus',()=>{if(visible())void load();});
window.addEventListener('pageshow',e=>{if(e.persisted&&visible())void load(true);});
document.addEventListener('visibilitychange',()=>{if(visible())void load()});
function authChanged(){if(verifiedToken()===lastToken)return;render(false);if(visible())void load(true);}
window.addEventListener('beagu:level-state-updated',authChanged);window.addEventListener('beagu:level-state-change',authChanged);
mode();
})();
