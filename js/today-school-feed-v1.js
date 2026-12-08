/* Aggregate-only visit discovery. No session, identifiers or per-person history. */
(function(){'use strict';
const host=document.getElementById('beaguTodaySchoolFeed');if(!host)return;
const list=host.querySelector('.discovery-list'),status=host.querySelector('.discovery-status'),intro=host.querySelector('.discovery-description');
const el=(tag,cls,t)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(t!==undefined)n.textContent=t;return n;};
async function load(){try{const r=await fetch(SUPABASE_URL+'/functions/v1/beagu-school-interest-v1?feed=today',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',cache:'no-store'});if(!r.ok)throw Error('FEED');const d=await r.json();if(d?.status!=='ready'||!['today','previous7'].includes(d.window)||!/^\d{4}-\d{2}-\d{2}$/.test(d.asOf)||!Array.isArray(d.rows))throw Error('FEED');
 const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);if(d.asOf!==today)throw Error('DATE');
 const seen=new Set();list.replaceChildren();for(const row of d.rows.slice(0,5)){if(!/^[A-Z0-9]{7}$/.test(row?.school_id)||typeof row.school_name!=='string'||!row.school_name.trim()||row.school_name.length>120||seen.has(row.school_id))continue;seen.add(row.school_id);const li=el('li'),a=el('a','discovery-link');a.href='school-report.html?school_id='+encodeURIComponent(row.school_id);const identity=el('span','discovery-identity');identity.append(el('strong','',row.school_name),el('small','',typeof row.region==='string'?row.region:''));a.append(identity,el('span','discovery-arrow','›'));li.append(a);list.append(li);}
 intro.textContent=d.window==='today'?'오늘 선생님들이 함께 살펴본 학교 · '+d.asOf:'최근 7일 관심 학교 · 오늘 자료가 충분히 모이면 갱신해요.';
 status.textContent=seen.size?'':'아직 충분한 방문 기록이 모이지 않았습니다.';
 }catch(_){list.replaceChildren();intro.textContent='학교별 상세 열람의 익명 집계를 바탕으로 소개해요.';status.textContent='오늘의 학교 자료를 확인하지 못했습니다.';}}
void load();
})();
