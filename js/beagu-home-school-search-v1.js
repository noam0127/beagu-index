/* Home school-name search: public cards; protected detail uses existing authorization.
 * Same operating-school query and public files. No new endpoint or raw query telemetry.
 */
(()=>{
'use strict';
const form=document.querySelector('.beagu-home-school-search'),input=document.getElementById('homeSchoolSearch'),section=document.getElementById('homeSchoolResults'),cards=document.getElementById('homeSchoolCards'),status=document.getElementById('homeSchoolResultCount'),pager=document.getElementById('homeSchoolPager'),prev=document.getElementById('homeSchoolPrev'),next=document.getElementById('homeSchoolNext'),pageText=document.getElementById('homeSchoolPage');
if(!form||!input||!section||!cards||!status||!pager||!prev||!next||!pageText)return;
const frame=document.getElementById('homeSchoolProtected');if(!frame)return;
const pageSizeForViewport=()=>matchMedia("(min-width: 1600px)").matches?25:matchMedia("(min-width: 1280px)").matches?16:20;
let PAGE_SIZE=pageSizeForViewport();const ID=/^[A-Z0-9]{7}$/;
let serial=0,page=0,keyword='',activeCards=[],dataPromise=null,shownTier=0;
function clearFrame(){frame.hidden=true;frame.removeAttribute('src');frame.style.height='';}
function protectedResults(q,explicit){++serial;cards.replaceChildren();activeCards=[];pager.hidden=true;status.textContent='인증된 학교 자료를 불러오는 중…';const u=new URL('search-lv1.html',location.href);u.searchParams.set('q',q);u.searchParams.set('home_embed','1');if(explicit)u.searchParams.set('confirm','1');frame.hidden=false;frame.src=u.href;}
window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==frame.contentWindow||frame.hidden)return;const v=e.data;if(!v||typeof v!=='object')return;if(v.type==='beagu-home-search-size'&&Number.isFinite(v.height)){frame.style.height=Math.max(240,Math.min(100000,Math.ceil(v.height)))+'px';status.textContent='';}else if(v.type==='beagu-home-search-unavailable'){clearFrame();shownTier=0;void search(true,false,true);}});
const read=async path=>{const response=await fetch(path,{cache:'default'});if(!response.ok)throw Error('PUBLIC_DATA_UNAVAILABLE');return response.json();};
function data(){if(!dataPromise)dataPromise=Promise.allSettled([read('data/public-lv0-percentiles-v1.2.json?v=20261120-all-regions1').then(x=>BeaguPublic.buildIndex(x)),read('data/public-2023-2025-school-records-v2.json?v=20261120-historyfull2').then(x=>x.schoolIdsByYear)]);return dataPromise;}
const tier=()=>{const v=Number(document.getElementById('beaguLevelState')?.dataset.level);return [1,2].includes(v)?v:0;};
function links(){for(const {school,open} of activeCards){open.href=(shownTier>=1?'search-lv1.html':'school-report.html')+'?school_id='+encodeURIComponent(school.school_id);}}
function levelChanged(){links();const n=tier();if(!section.hidden&&keyword&&n!==shownTier)void search(true,false);}
window.addEventListener('beagu:level-state-updated',levelChanged);window.addEventListener('beagu:participation-authenticated',levelChanged);window.addEventListener('beagu:participation-logged-out',levelChanged);window.addEventListener('beagu:level-state-change',levelChanged);
async function find(q,p,size){
 try{const client=typeof supabaseClient!=='undefined'?supabaseClient:null;if(!client)throw Error('OFFLINE');
 const {data:rows,count,error}=await client.from('schools').select('school_id,school_name,sido,sido_standard,support_office,address,establishment,status',{count:'exact'}).eq('status','운영').ilike('school_name','%'+q+'%').order('school_name',{ascending:true,nullsFirst:false}).order('school_id',{ascending:true}).range(p*size,(p+1)*size-1);
 if(error||!Array.isArray(rows)||!Number.isSafeInteger(count))throw Error('SEARCH_UNAVAILABLE');return {rows,total:count,fallback:false};}
 catch{const d=await read('data/public-compare-school-directory-v1.json?v=20261122-directory1');if(!Array.isArray(d.rows))throw Error('DIRECTORY_UNAVAILABLE');const needle=q.toLocaleLowerCase('ko');const all=d.rows.filter(x=>Array.isArray(x)&&ID.test(x[0])&&typeof x[1]==='string'&&x[1].toLocaleLowerCase('ko').includes(needle)).sort((a,b)=>a[1].localeCompare(b[1],'ko')||a[0].localeCompare(b[0]));return {rows:all.slice(p*size,(p+1)*size).map(([school_id,school_name,sido_standard,support_office,establishment])=>({school_id,school_name,sido_standard,support_office,establishment})),total:all.length,fallback:true};}
}
function render(list,index,records,failed){
 cards.replaceChildren();activeCards=[];
 for(const school of list){if(!ID.test(String(school.school_id)))continue;
 const row=index.get(String(school.school_id));const {card,open}=BeaguSchoolSearchCard.createCard(school,{level:0,percentile:BeaguSchoolSearchCard.percentiles({publicValues:BeaguPublic.values(row),statuses:row?.statuses||[],publicError:failed,locked:true,viewerTier:0}),sortBy:'school_name'});
 BeaguSchoolSearchCard.updateRecordedYears(card,['2023','2024','2025'].filter(y=>Array.isArray(records?.[y])&&records[y].includes(String(school.school_id))));
 const old=card.querySelector('.glory-facts');if(old){const host=document.createElement('section');host.className='public-official-basics';old.replaceWith(host);BeaguPublicSchoolBasics2026.render(host,null);}
 open.addEventListener('click',event=>window.BeaguSearchTelemetry?.selected(String(school.school_id),0,'search',BeaguSchoolSearchCard.activationEvent(open,event)));
 activeCards.push({school,open,card});cards.append(card);}
 links();
 const gen=serial,items=activeCards.slice();
 void Promise.all(Array.from({length:Math.ceil(items.length/20)},(_,i)=>BeaguPublicSchoolBasics2026.load(items.slice(i*20,(i+1)*20).map(x=>String(x.school.school_id))))).then(parts=>Object.assign(Object.create(null),...parts)).then(profiles=>{if(gen===serial)for(const {card,school} of items){const host=card.querySelector('.public-official-basics');if(host&&card.isConnected)BeaguPublicSchoolBasics2026.render(host,profiles[school.school_id]);}}).catch(()=>{if(gen===serial)for(const {card} of items){const host=card.querySelector('.public-official-basics');if(host&&card.isConnected)BeaguPublicSchoolBasics2026.render(host,null,true);}});
 try{Promise.resolve(window.BeaguSchoolLikes?.refreshCards(cards)).catch(()=>{});Promise.resolve(window.BeaguSchoolViewCounts?.refreshCards(cards)).catch(()=>{});Promise.resolve(window.BeaguSchoolGamePoints?.refreshCards(cards)).catch(()=>{});}catch{}
}
async function search(reset,explicit=false,forcePublic=false){
 if(reset){PAGE_SIZE=pageSizeForViewport();page=0;keyword=input.value.trim().slice(0,80);}
 const gen=++serial;cards.replaceChildren();activeCards=[];pager.hidden=true;clearFrame();shownTier=forcePublic?0:tier();
 if(!keyword){section.hidden=true;return;}
 section.hidden=false;if(shownTier>=1){protectedResults(keyword,explicit);return;}status.textContent='학교를 찾는 중…';
 try{const size=PAGE_SIZE;const result=await find(keyword,page,size);if(gen!==serial)return;const {rows,total,fallback}=result;status.textContent='검색 결과 '+total.toLocaleString('ko-KR')+'개'+(fallback?' · 공개 학교 목록 기준':'');if(!total){status.textContent+=' · 검색 결과가 없습니다.';return;}
 if(explicit&&!fallback&&total===1&&rows.length===1&&ID.test(String(rows[0].school_id)))window.BeaguSearchTelemetry?.searchConfirmed(String(rows[0].school_id),0,'search');
 render(rows,new Map(),null,false);
 const pages=Math.ceil(total/size);pager.hidden=pages<=1;prev.disabled=page===0;next.disabled=page+1>=pages;pageText.textContent=(page+1)+' / '+pages+' 페이지';
 const [pct,rec]=await data();if(gen!==serial)return;render(rows,pct.status==='fulfilled'?pct.value:new Map(),rec.status==='fulfilled'?rec.value:null,pct.status!=='fulfilled');
 }catch{if(gen===serial){status.textContent='학교 검색에 실패했습니다. 다시 검색해 주세요.';cards.replaceChildren();}}
}
form.addEventListener('submit',event=>{event.preventDefault();void search(true,event.isTrusted);});
input.addEventListener('input',()=>{++serial;activeCards=[];cards.replaceChildren();clearFrame();pager.hidden=true;section.hidden=true;keyword='';});
prev.addEventListener('click',()=>{if(page>0){page--;void search(false);}});next.addEventListener('click',()=>{if(!next.disabled){page++;void search(false);}});
const initial=(new URLSearchParams(location.search).get('q')||'').trim().slice(0,80);if(initial){input.value=initial;void search(true);}
})();
