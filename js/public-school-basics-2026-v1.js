(function(){
 'use strict';
 const fields=[['학생 수','student_count','명'],['교원 수','teacher_total','명'],['남교사 비율','male_teacher_ratio','%'],['2급 정교사 비율','second_grade_teacher_ratio','%']];
 const metricKeys=new Set(['student_count','male_teacher_ratio','junior_teacher_ratio','beagu_percentile_2025']);
 const integer=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
 function parseIndex(data){
  if(data?.version!=='schoolinfo-2026-certified-v1'||data.source_year!==2026||!Array.isArray(data.rows)||data.rows.length!==6277)throw Error('INVALID_OFFICIAL_BASICS');
  const out=new Map();
  for(const row of data.rows){
   if(!Array.isArray(row)||row.length!==5)throw Error('INVALID_OFFICIAL_ROW');
   const [id,n,t,m,s]=row;
   if(typeof id!=='string'||!/^[A-Z0-9]{7}$/.test(id)||out.has(id)||!integer(n,100000)||!integer(t,10000)||t===0||!integer(m,t)||!integer(s,t))throw Error('INVALID_OFFICIAL_ROW');
   out.set(id,Object.freeze({source_year:2026,student_count:n,teacher_total:t,male_teacher_ratio:Math.round(m*10000/t)/100,second_grade_teacher_ratio:Math.round(s*10000/t)/100}));
  }
  return out;
 }
 // Rank the exact 2026 displayed values within the current domestic province directory.
 const provinces=new Set('서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' '));
 function careerBands(profiles,directory){
  const groups=new Map(),out=new Map();
  for(const [id,p] of profiles){const region=directory.get(id)?.region,v=p?.second_grade_teacher_ratio;
   if(!provinces.has(region)||p.source_year!==2026||typeof v!=='number'||!Number.isFinite(v)||v<0||v>100)continue;
   if(!groups.has(region))groups.set(region,[]);groups.get(region).push([id,v]);
  }
  for(const rows of groups.values()){
   if(rows.length<10)continue;rows.sort((a,b)=>a[1]-b[1]);
   const k=Math.ceil(rows.length/10),low=rows[k-1][1],high=rows[rows.length-k][1];
   if(low>=high)continue;
   for(const [id,v] of rows)if(v>=high||v<=low)out.set(id,v>=high?'upper':'lower');
  }
  return out;
 }
 let directoryPending;
 function readDirectory(){
  if(!directoryPending)directoryPending=(window.BeaguUnifiedDiscovery?.directory?
   window.BeaguUnifiedDiscovery.directory().then(d=>d.directory):
   fetch('data/public-compare-school-directory-v1.json?v=20261122-directory1',{cache:'default'}).then(r=>{if(!r.ok)throw Error('DIRECTORY');return r.json();}).then(d=>{
    if(d.schema_version!==2||d.source!=='public.schools'||!Array.isArray(d.rows)||d.count!==d.rows.length)throw Error('DIRECTORY');
    const out=new Map();for(const row of d.rows){if(!Array.isArray(row)||!/^[A-Z0-9]{7}$/.test(row[0])||out.has(row[0]))throw Error('DIRECTORY_ROW');out.set(row[0],{region:row[2]});}return out;
   })).catch(e=>{directoryPending=null;throw e;});
  return directoryPending;
 }
 function markCareerBand(item,valueNode,profile,shownValue,year){
  // Re-rendering or replacing a public value must also remove its old marker.
  item.querySelector?.('.beagu-career-note')?.remove?.();
  valueNode.classList?.remove?.('beagu-career-highlight');
  const band=profile?.career_band;
  if(year!==2026||profile?.source_year!==2026||typeof shownValue!=='number'||shownValue!==profile.second_grade_teacher_ratio||!['upper','lower'].includes(band))return false;
  valueNode.classList?.add('beagu-career-highlight');
  const note=document.createElement('small');note.className='beagu-career-note';
  note.textContent=band==='upper'?'경력교사 기피학교 추정':'경력교사 선호학교 추정';
  note.title='2026년 확인된 시도 내 '+(band==='upper'?'상위':'하위')+' 10% 경계 동점 포함. 교원 자격 비율은 실제 경력이나 전보 선호를 직접 측정하지 않습니다.';
  note.setAttribute?.('aria-label',note.textContent+' · '+note.title);
  item.append(note);return true;
 }
 let pending;
 function index(){
  if(!pending)pending=fetch('data/public-school-basics-2026-v1.json?v=11118-static1',{cache:'default'}).then(r=>{if(!r.ok)throw Error('OFFICIAL_BASICS_UNAVAILABLE');return r.json()}).then(parseIndex).then(async profiles=>{try{const bands=careerBands(profiles,await readDirectory());for(const [id,band] of bands)profiles.set(id,Object.freeze({...profiles.get(id),career_band:band}));}catch(_){/* Public basics stay available if the optional ranking directory fails. */}return profiles;}).catch(e=>{pending=null;throw e});
  return pending;
 }
 async function load(ids){
  if(!Array.isArray(ids)||!ids.length||ids.length>20||ids.some(id=>!/^[A-Z0-9]{7}$/.test(id)))return {};
  const source=await index(),out=Object.create(null);
  for(const id of ids)if(source.has(id))out[id]=source.get(id);
  return out;
 }
 function rank(rows,sort,direction,basics,publicIndex){
  if(!metricKeys.has(sort)||!['asc','desc'].includes(direction))throw Error('INVALID_SORT');
  const mean=school=>{
   const values=window.BeaguPublic.values(publicIndex.get(String(school.school_id))).filter(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100);
   return values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
  };
  const key=school=>{
   const p=basics.get(String(school.school_id));
   if(sort==='beagu_percentile_2025')return mean(school);
   return p?.[sort==='junior_teacher_ratio'?'second_grade_teacher_ratio':sort]??null;
  };
  return rows.map(s=>({...s,staticFactsOnly:true,rankValue:key(s)})).sort((a,b)=>{
   const x=a.rankValue,y=b.rankValue;
   if(x===null&&y!==null)return 1;if(y===null&&x!==null)return -1;
   if(x!==null&&y!==null&&x!==y)return direction==='asc'?x-y:y-x;
   return String(a.school_name).localeCompare(String(b.school_name),'ko')||String(a.school_id).localeCompare(String(b.school_id));
  });
 }
 function render(host,profile,failed=false,loading=false,schoolId=null){
  if(!host)return;
  const compactSlot=host.closest?.('.school-card[data-compact-facts="1"]')?.querySelector?.('.glory-mbti-slot');
  const title=document.createElement('h3');title.className='official-school-basics-2026';title.textContent='2026 학교 기본정보';
  const facts=document.createElement('div');facts.className='glory-facts';
  for(const [label,key,unit] of fields){
   const item=document.createElement('div');item.className='glory-fact';item.dataset.factKey=key;
   const name=document.createElement('span');name.className='glory-fact-label';name.textContent=label;
   const val=document.createElement('strong');val.className='glory-fact-value';
   const n=profile?.source_year===2026?profile[key]:null,valid=typeof n==='number'&&Number.isFinite(n)&&n>=0&&(unit!=='%'||n<=100);
   val.textContent=valid?n.toLocaleString('ko-KR',{maximumFractionDigits:2})+unit:failed?'조회 실패':loading?'확인 중':'자료 없음';
   if(valid)window.BeaguPublicMetricCompare?.linkValue(val,schoolId||host.closest('.school-card')?.dataset.schoolId,key,2026,n);
   item.append(name,val);if(key==='second_grade_teacher_ratio'&&valid)markCareerBand(item,val,profile,n,2026);facts.append(item);
  }
  // The public search renderer replaces its fact grid on every refresh. Only recreate locked rows, never read protected values.
  if(host.classList.contains('public-official-basics')&&host.closest('.school-card')?.dataset.accessLevel==='0')window.BeaguSchoolSearchCard?.prependSchoolContext(facts,{},0);
  if(compactSlot){const price=facts.querySelector('[data-fact-key="housing_price_won"],.glory-price-locked');if(price)price.after(compactSlot);else facts.append(compactSlot);}
  const historical=host.id==='reportPublicBasics2026'?host.querySelector('.beagu-historical-mean'):null;
  if(historical)facts.append(historical);
  host.replaceChildren(title,facts);
 }
 window.BeaguPublicSchoolBasics2026=Object.freeze({load,render,index,parseIndex,rank,metricKeys,careerBands,markCareerBand});
})();
