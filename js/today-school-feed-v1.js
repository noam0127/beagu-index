/* Aggregate-only visit discovery. No session, identifiers or per-person history. */
(function(){'use strict';
const host=document.getElementById('beaguTodaySchoolFeed');if(!host)return;
const list=host.querySelector('.discovery-list'),status=host.querySelector('.discovery-status'),intro=host.querySelector('.discovery-description');
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n;};
let serial=0,pending=null,loadedAt=0,loadedDay='';
const day=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
async function load(){
 const now=day();if(document.hidden)return;
 if(loadedDay&&loadedDay!==now){list.replaceChildren();status.textContent='오늘의 학교를 확인하는 중입니다.';intro.textContent='학교별 상세 열람의 익명 집계를 바탕으로 소개해요.';}
 if(pending?.day===now)return pending.read;
 if(loadedDay===now&&Date.now()-loadedAt<2700000)return;
 const seq=++serial,requestedAt=Date.now();
 const read=(async()=>{try{const r=await fetch(SUPABASE_URL+'/functions/v1/beagu-school-interest-v1?feed=today',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',cache:'no-store'});if(!r.ok)throw Error('FEED');const d=await r.json();if(d?.status!=='ready'||!['today','previous7'].includes(d.window)||!/^\d{4}-\d{2}-\d{2}$/.test(d.asOf)||!Array.isArray(d.rows))throw Error('FEED');
 if(seq!==serial)return;if(d.asOf!==now||day()!==now)throw Error('DATE');
 const seen=new Set();list.replaceChildren();for(const row of d.rows.slice(0,5)){if(!/^[A-Z0-9]{7}$/.test(row?.school_id)||typeof row.school_name!=='string'||!row.school_name.trim()||row.school_name.length>120||seen.has(row.school_id))continue;seen.add(row.school_id);const li=el('li'),a=el('a','discovery-link');a.href='school-report.html?school_id='+encodeURIComponent(row.school_id);const identity=el('span','discovery-identity');identity.append(el('strong','',row.school_name),el('small','',typeof row.region==='string'?row.region:''));a.append(identity,el('span','discovery-arrow','›'));li.append(a);list.append(li);}
 intro.textContent=d.window==='today'?'오늘 선생님들이 함께 살펴본 학교 · '+d.asOf:'최근 7일 관심 학교 · 오늘 자료가 충분히 모이면 갱신해요.';
 status.textContent=seen.size?'':'아직 충분한 방문 기록이 모이지 않았습니다.';
 loadedDay=now;loadedAt=requestedAt;
 }catch(_){if(seq!==serial)return;list.replaceChildren();intro.textContent='학교별 상세 열람의 익명 집계를 바탕으로 소개해요.';status.textContent='오늘의 학교 자료를 확인하지 못했습니다.';loadedDay='';loadedAt=0;}})();
 pending={day:now,read};try{await read;}finally{if(pending?.read===read)pending=null;}
}
function schedule(){const next=new Date(Date.now()+9*3600000);const untilMidnight=Date.UTC(next.getUTCFullYear(),next.getUTCMonth(),next.getUTCDate()+1)-next.getTime();setTimeout(()=>{void load();schedule();},Math.max(1000,Math.min(2700000,untilMidnight+100)));}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void load();});
window.addEventListener('pageshow',()=>void load());
void load();schedule();
})();
