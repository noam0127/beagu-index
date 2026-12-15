(function(){
 'use strict';
 const fields=[['학생 수','student_count','명'],['교원 수','teacher_total','명'],['2급 정교사 비율','second_grade_teacher_ratio','%'],['남교사 비율','male_teacher_ratio','%']];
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
 let pending;
 function index(){
  if(!pending)pending=fetch('data/public-school-basics-2026-v1.json?v=11118-static1',{cache:'default'}).then(r=>{if(!r.ok)throw Error('OFFICIAL_BASICS_UNAVAILABLE');return r.json()}).then(parseIndex).catch(e=>{pending=null;throw e});
  return pending;
 }
 // Compare the exact displayed 2026 public ratio against the complete domestic
 // province snapshot. Boundaries include ties; neither qualifications nor
 // their ratios measure actual seniority or transfer preferences.
 const provinces=new Set(['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주']);
 const idOK=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
 const ratioOK=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100;
 function teacherDeciles(directory,basics){
  if(directory?.schema_version!==2||directory.source!=='public.schools'||!Array.isArray(directory.rows)||directory.count!==directory.rows.length)throw Error('INVALID_DIRECTORY');
  const seen=new Set(),groups=new Map(),ranks=new Map();
  let joined=0;
  for(const row of directory.rows){
   if(!Array.isArray(row)||row.length!==5||!idOK(row[0])||seen.has(row[0]))throw Error('INVALID_DIRECTORY_ROW');
   const [id,,region]=row;seen.add(id);
   if(!provinces.has(region))continue;
   if(!groups.has(region))groups.set(region,[]);
   const profile=basics.get(id),v=profile?.source_year===2026?profile.second_grade_teacher_ratio:null;
   if(ratioOK(v)){groups.get(region).push([id,v]);joined++;}
  }
  if(groups.size!==17||joined!==basics.size)throw Error('INCOMPLETE_PROVINCE_JOIN');
  for(const [region,rows] of groups){
   const n=rows.length,k=Math.ceil(n/10);
   if(n<10)continue;
   const values=rows.map(r=>r[1]).sort((a,b)=>a-b),lo=values[k-1],hi=values[n-k];
   if(lo>=hi)continue;
   const lowCount=values.filter(v=>v<=lo).length,highCount=values.filter(v=>v>=hi).length;
   for(const [id,v] of rows){
    const tail=v<=lo?'low':v>=hi?'high':null;
    if(tail)ranks.set(id,Object.freeze({region,value:v,tail,count:tail==='low'?lowCount:highCount,n,boundary:tail==='low'?lo:hi}));
   }
  }
  return ranks;
 }
 let decilesPending;
 const paintGeneration=new WeakMap();
 function decileIndex(){
  if(!decilesPending){
   const directory=window.BeaguUnifiedDiscovery?.publicSchoolDirectory?.() ??
    fetch('data/public-compare-school-directory-v1.json?v=20261122-directory1',{cache:'default'}).then(r=>{if(!r.ok)throw Error('DIRECTORY_UNAVAILABLE');return r.json()});
   decilesPending=Promise.all([index(),directory]).then(([b,d])=>teacherDeciles(d,b)).catch(e=>{decilesPending=null;throw e;});
  }
  return decilesPending;
 }
 function decorateTeacherDecile(item,val,id,value){
  if(!item||!val||!idOK(id))return;
  const generation={};paintGeneration.set(item,generation);
  item.querySelector?.('.glory-decile-note')?.remove();
  if(!ratioOK(value))return;
  const initial=val.textContent;
  void decileIndex().then(ranks=>{
   const r=ranks.get(id);
   if(!r||r.value!==value||paintGeneration.get(item)!==generation||!item.isConnected||!item.contains(val)||val.textContent!==initial)return;
   const target=val.querySelector('button')||val;
   if(target.querySelector('mark'))return;
   const mark=document.createElement('mark');mark.textContent=target.textContent;
   mark.style.backgroundColor='#fff19a';mark.style.color='#26220a';mark.style.padding='0 .15em';mark.style.borderRadius='2px';
   target.replaceChildren(mark);
   const note=document.createElement('small');note.className='glory-decile-note';note.style.display='block';note.style.fontSize='11px';note.style.lineHeight='1.4';note.style.whiteSpace='normal';
   const side=r.tail==='low'?'하위':'상위',share=(r.count*100/r.n).toLocaleString('ko-KR',{maximumFractionDigits:1});
   note.textContent=r.region+' '+side+' 10% 기준 · 동률 포함 '+share+'%';
   note.title='2026 초등 정교사 자격 구성 비교 ('+r.count+'/'+r.n+'개교). 실제 근무 경력이나 전보 선호를 측정한 값이 아닙니다.';
   mark.title=note.textContent+' · '+note.title;mark.tabIndex=0;mark.setAttribute('aria-label',mark.textContent+' · '+mark.title);
  }).catch(()=>{}); // Preserve the original public value on every unavailable/mismatched snapshot.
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
   item.append(name,val);facts.append(item);
   if(key==='second_grade_teacher_ratio'&&valid)decorateTeacherDecile(item,val,schoolId||host.closest?.('.school-card')?.dataset.schoolId,n);
  }
  // The public search renderer replaces its fact grid on every refresh. Only recreate locked rows, never read protected values.
  if(host.classList.contains('public-official-basics')&&host.closest('.school-card')?.dataset.accessLevel==='0')window.BeaguSchoolSearchCard?.prependSchoolContext(facts,{},0);
  if(compactSlot){const price=facts.querySelector('[data-fact-key="housing_price_won"],.glory-price-locked');if(price)price.after(compactSlot);else facts.append(compactSlot);}
  const historical=host.id==='reportPublicBasics2026'?host.querySelector('.beagu-historical-mean'):null;
  if(historical)facts.append(historical);
  host.replaceChildren(title,facts);
 }
 window.BeaguPublicSchoolBasics2026=Object.freeze({load,render,index,parseIndex,rank,metricKeys,teacherDeciles,decorateTeacherDecile});
})();
