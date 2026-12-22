/* Shared Lv.0/Lv.1/Lv.2 search-result card builder.
 * One presentation, the original Lv.0 field order, and zero school-homepage links.
 * Approved tier-only data is supplied by existing server authorization; this module never fetches it.
 */
(function(){
 'use strict';
 const activationEvents=new WeakMap();
 const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100;
 function el(tag,cls,value){
  const n=document.createElement(tag);
  if(cls)n.className=cls;
  if(value!==undefined)n.textContent=String(value);
  return n;
 }
 function createReportFlag(school){
  const name=school.school_name||'학교명 없음';
  const flag=el('button','school-data-report','자료 오류 신고');
  flag.type='button';flag.setAttribute('aria-label',name+' 자료 오류 신고');flag.setAttribute('aria-haspopup','dialog');
  flag.addEventListener('click',event=>{
   event.preventDefault();event.stopPropagation();
   window.BeaguCivicReport.open(flag,name,async reason=>{
    let nonce;try{nonce=sessionStorage.getItem('beagu-civic-device-v1');if(!nonce){nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');sessionStorage.setItem('beagu-civic-device-v1',nonce);}}catch{nonce=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');}
    const res=await fetch('https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-2026-civic',{method:'POST',cache:'no-store',headers:{'content-type':'application/json','x-beagu-client':nonce},body:JSON.stringify({action:'simple_report',school_id:String(school.school_id),detail:reason})});
    if(!res.ok)throw Error('report');
   });
  });
  return flag;
 }
 // Shared by the search result and detail header. This placeholder does not
 // read the viewer tier, navigate away, or persist a school preference.
 let subscriptionTimer;
 function createSubscription(school){
  const button=el('button','school-subscribe','+ 구독');
  button.type='button';
  button.setAttribute('aria-label',String(school.school_name||'학교')+' 구독');
  const id=String(school.school_id),name=String(school.school_name||'학교');
  window.BeaguSchoolSubscription?.bind(button,id,name);
  button.addEventListener('click',async event=>{
   event.preventDefault();event.stopPropagation();
   const message=window.BeaguSchoolSubscription?await window.BeaguSchoolSubscription.toggle(id):'구독 기능을 불러오지 못했습니다. 새로고침해 주세요.';
   if(!message||!button.isConnected)return;
   let notice=document.getElementById('schoolSubscriptionNotice');
   if(!notice){
    notice=el('div');notice.id='schoolSubscriptionNotice';
    notice.setAttribute('role','status');notice.setAttribute('aria-atomic','true');
    document.body.append(notice);
   }
   notice.hidden=false;
   notice.textContent=message;
   // The authenticated home search iframe grows to its full content height.
   // Its viewport bottom can be several screens away from the active card.
   if(document.documentElement.dataset.homeSearchEmbed==='1'){
    const rect=button.getBoundingClientRect(),half=notice.offsetWidth/2;
    notice.style.top=rect.top+'px';notice.style.bottom='auto';
    notice.style.left=Math.max(half+8,rect.right-half)+'px';
   }
   clearTimeout(subscriptionTimer);
   subscriptionTimer=setTimeout(()=>{notice.hidden=true;notice.textContent='';},3000);
  });
  return button;
 }
 function addHeader(card,school,showAddress=true,feed=false){
  const name=school.school_name||'학교명 없음';
  const meta=el('div','school-meta');
  const region=String(school.sido_standard||school.sido||'').trim();
  const office=String(school.support_office||'교육지원청 정보 없음');
  meta.append(document.createTextNode(region&&!office.includes(region)?region+' · '+office:office));
  if(showAddress&&school.address){
   meta.append(el('span','school-card-address',school.address));
  }
  const nameHeading=el('div','school-name');
  const views=el('span','school-view-count');
  views.dataset.schoolViewCount='';
  views.dataset.schoolId=String(school.school_id);
  views.title='검색 + 상세조회 · 각각 하루 1회';
  views.setAttribute('role','img');
  views.setAttribute('aria-label','검색 및 상세조회 합계 확인 중');
  const eye=el('span','school-view-eye');
  eye.setAttribute('aria-hidden','true');
  views.append(eye,el('strong','school-view-number','—'));
  const right=el('div','glory-header-meta school-count-pair');
  const heart=window.BeaguSchoolLikes?.create(String(school.school_id));
  if(heart)right.append(heart);right.append(views);
  nameHeading.append(el('span','school-name-text',name));
  if(feed){
   nameHeading.append(right);card.append(nameHeading,meta);
  }else{
   const heading=el('div','school-card-heading'),actions=el('div','school-card-controls');
   actions.append(createSubscription(school),right);
   heading.append(nameHeading,meta,actions);
   card.append(heading);
  }
  return card;
 }
 // Explicit display states must not imply a review process when none is recorded.
 const STATES=Object.freeze({
  PUBLISHED:'published',RECORDED:'recorded',MISSING:'missing',REVIEW:'review',
  ABSENT:'absent',UNPUBLISHED:'unpublished',ERROR:'error',LOCKED:'locked',LOADING:'loading'
 });
 function publicState(status,failed){
  if(status==='REVIEW_PENDING')return STATES.REVIEW;
  if(status==='NO_PUBLISHED_VALUE')return STATES.MISSING;
  if(status==='VERIFIED_LEGACY_RESTORATION'||status==='EXISTING_PUBLIC_VALUE_PRESERVED')return STATES.MISSING;
  return failed?STATES.ERROR:STATES.MISSING;
 }
 // Lock surfaces open the shared participation-code dialog at the needed
 // tier. Keep the lock glyph visual-only: assistive tech hears the tier.
 function openParticipation(targetLevel){
  window.dispatchEvent(new CustomEvent('beagu:participation-open',{detail:{targetLevel}}));
 }
 function lockedValue(cls,text,label){
  const level=/Lv\.2/.test(label)?2:1;
  const n=el('button',cls,text);
  n.type='button';n.dataset.beaguLockLevel=String(level);
  n.setAttribute('aria-label',label+' · 눌러서 참여코드 입력');
  n.setAttribute('style','font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;text-align:inherit');
  if(n.addEventListener)n.addEventListener('click',event=>{event.stopPropagation();openParticipation(level);});
  return n;
 }
 function labelScore(score){
  if(score.textContent.startsWith('🔒')){score.setAttribute('role','img');score.setAttribute('aria-label',score.textContent.replace('🔒','잠금 ·'));}
  return score;
 }
 function labelFor(state,is2026=false){
  if(is2026&&state===STATES.REVIEW)return '자료 미반영';
  return ({
   [STATES.MISSING]:'자료 없음',
   [STATES.REVIEW]:'검수 중',
   [STATES.ABSENT]:'미참여',
   [STATES.UNPUBLISHED]:'참여 미확인',
   [STATES.RECORDED]:'조사 기록 있음 · 지수 없음',
   [STATES.ERROR]:'조회 실패',
   [STATES.LOCKED]:'🔒 Lv.1+ 승인 시',
   [STATES.LOADING]:'확인 중'
  })[state]||'자료 없음';
 }
 // Participation is evidence of a survey, never a numeric percentile.
 function currentState(status,id){
  if(status!==STATES.UNPUBLISHED||!id)return status;
  const certificate=window.BeaguHonorUI?.publicParticipation?.(String(id));
  // Only the complete public projection can establish nonparticipation.
  // A missing score or a negative protected-edition flag alone cannot.
  if(certificate?.complete!==true||!Array.isArray(certificate.years))return status;
  return certificate.years.includes(2026)?STATES.RECORDED:STATES.ABSENT;
 }
 function currentLabel(status,id){return labelFor(currentState(status,id),true);}
 function currentResult(result,id,tier){
  if(![1,2].includes(tier))return {status:STATES.LOCKED};
  const values=result?.values;
  if(!values||typeof values!=='object'||Array.isArray(values))return {status:STATES.ERROR};
  if(Object.hasOwn(values,id)){
   const value=values[id];
   return valid(value)?{status:STATES.PUBLISHED,value}:{status:STATES.ERROR};
  }
  const edition=result.honorParticipation2026;
  if(tier===2&&edition?.level===2&&edition.year===2026&&edition.status==='complete_batch'&&
     edition.scope==='approved_registered_edition_membership_v1'&&edition.basis==='current_approved_visible_edition'&&
     Array.isArray(edition.schools)&&edition.schools.some(s=>s?.schoolId===String(id)&&s.participated===true)){
   return {status:STATES.RECORDED};
  }
  return {status:STATES.UNPUBLISHED};
 }
 function historicalMean(publicValues=[],value2026=null){
  const values=[...publicValues.slice(0,3),value2026].filter(valid);
  // The published percentiles are decimal numbers. Sum decimal units before
  // division to avoid an extra binary rounding step at the display boundary.
  return values.length?values.reduce((a,b)=>a+Math.round(b*1e8),0)/(values.length*1e8):null;
 }
 function meanPanel(section,publicValues,current,state,hasRecords,host=section){
  const blocked=[STATES.ERROR,STATES.LOADING,STATES.LOCKED].includes(state);
  const value=blocked?null:historicalMean(publicValues,current),row=el('div','glory-score-row');
  const title='역대 평균 배구지수 (2023~2026)';
  if(host===section){section.dataset.displayYear='average';section.setAttribute('aria-label',title);}
  const heading=el('h3','percentile-heading',title);
  heading.title='2023~2026년 중 백분위가 있는 연도만 평균합니다. 0%도 포함합니다.';
  host.append(heading);
  const scoreText=value===null?(blocked?labelFor(state):hasRecords?'백분위 없음':'자료 없음'):value.toFixed(1)+'%';
  const score=state===STATES.LOCKED&&value===null?lockedValue('glory-score',scoreText,'2026 배구지수 · 레벨 1 인증 후 열람'):labelScore(el('strong','glory-score',scoreText));
  score.dataset.cardScoreState=value===null?'status':'value';score.dataset.cardScoreKind='average';row.append(score);
  const track=el('div','glory-track');
  if(value!==null){
   const fill=el('span','glory-fill');track.setAttribute('role','progressbar');track.setAttribute('aria-label',title);
   track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(value));track.setAttribute('aria-valuetext',value.toFixed(1)+'%');
   fill.style.width=value+'%';track.append(fill);
  }else{track.classList.add('glory-track-missing');track.setAttribute('aria-hidden','true');}
  row.append(track);host.append(row);
  return section;
 }
 // Only adjacent published percentiles already visible at Lv.2 can produce a delta.
 // This is a change in relative position, not an absolute change in school culture.
 function yearChange(current,previous){
  if(!valid(current)||!valid(previous))return null;
  const difference=Number((current-previous).toFixed(1));
  return difference===0?0:difference;
 }
 function changeRow(current,previous){
  const d=yearChange(current,previous),row=el('div','glory-year-change');
  row.append(el('span','glory-year-change-label','전년 대비 백분위 변화'),el('strong','glory-year-change-value',d===null?'비교 자료 없음':(d>0?'+':'')+d.toFixed(1)+'%p'));
  row.dataset.cardScoreState=d===null?'status':'value';
  row.title='2026년과 2025년의 상대적 백분위 차이입니다. 연도별 비교집단이 달라 실제 교직문화의 개선·악화와 동일하지 않습니다.';
  return row;
 }
 function percentiles({schoolId='',publicValues=[],statuses=[],publicError=false,publicLoading=false,value2026=null,
   status2026='unpublished',locked=false,viewerTier=null,recordedYears=[],meanOnly=false}={}){
  const section=el('section','percentile-panel glory-percentile');section.setAttribute('role','group');
  const recorded=new Set((Array.isArray(recordedYears)?recordedYears:[]).map(String).filter(y=>/^(2023|2024|2025)$/.test(y)));
  const historicalLabel=(year,index)=>publicError?labelFor(STATES.ERROR):publicLoading?labelFor(STATES.LOADING):recorded.has(String(year))?'조사 기록 있음':labelFor(publicState(statuses[index],false));
  const authorized=!locked&&[1,2].includes(viewerTier);
  const state=!authorized?STATES.LOCKED:[STATES.ERROR,STATES.LOADING,STATES.LOCKED].includes(status2026)?status2026:
   valid(value2026)?STATES.PUBLISHED:value2026!==null||status2026===STATES.PUBLISHED?STATES.ERROR:currentState(status2026,schoolId);
  const current=state===STATES.PUBLISHED?value2026:null;
  const meanState=publicError?STATES.ERROR:publicLoading&&state!==STATES.ERROR?STATES.LOADING:state;
  const hasRecords=recorded.size>0||state===STATES.RECORDED;
  section.dataset.currentState=state;
  section.dataset.publishedYears=[2023,2024,2025].filter((y,i)=>valid(publicValues[i])).concat(current!==null?[2026]:[]).join(',');
  if(meanOnly)return meanPanel(section,publicValues,current,meanState,hasRecords);
  if(viewerTier===1||viewerTier===2){
   const years=viewerTier===2?[2026,2025,2024,2023]:[2026];
   const values=[current,...[2,1,0].map(i=>valid(publicValues[i])?publicValues[i]:null)];
   section.dataset.displayYear=String(years.find((y,i)=>values[i]!==null)??2026);
   section.setAttribute('aria-label','배구지수 백분위와 역대 평균 (2023~2026)');
   const group=el('div','glory-four-year');
   years.forEach((year,i)=>{
    const value=values[i],row=el('div','glory-year-row');
    row.dataset.year=String(year);row.dataset.cardScoreState=value===null?'status':'value';
    row.append(el('span','glory-year-label',year===2026?'2026 배구지수':year));
    if(viewerTier===2){
     const track=el('div','glory-track');
     if(value!==null){
      const fill=el('span','glory-fill');
      fill.style.width=value+'%';
      track.setAttribute('role','progressbar');
      track.setAttribute('aria-label',year+'년 배구지수 백분위');
      track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(value));track.setAttribute('aria-valuetext',value.toFixed(1)+'%');
      track.append(fill);
     }else{track.classList.add('glory-track-missing');track.setAttribute('aria-hidden','true');}
     row.append(track);
    }
    row.append(value===null&&i===0&&state===STATES.LOCKED?lockedValue('glory-year-value',labelFor(state,true),'2026 배구지수 · 레벨 1 인증 후 열람'):el('strong','glory-year-value',value===null?(i===0?labelFor(state,true):historicalLabel(year,3-i)):value.toFixed(1)+'%'));
    group.append(row);
    if(i===0){
     meanPanel(section,publicValues,current,meanState,hasRecords,group);
     if(viewerTier===2)group.append(changeRow(current,publicValues[2]));
    }
   });
   section.append(group);
   return section;
  }
  const fallback=[2,1,0].find(i=>valid(publicValues[i])||recorded.has(String(2023+i)))??2;
  const year=2023+fallback,value=valid(publicValues[fallback])?publicValues[fallback]:null;
  section.dataset.displayYear=String(year);
  section.setAttribute('aria-label',year+' 배구지수 백분위');
  section.append(el('h3','percentile-heading',year+' 배구지수'));
  const row=el('div','glory-score-row');
  const score=labelScore(el('strong','glory-score',value===null?historicalLabel(year,fallback):value.toFixed(1)+'%'));
  score.dataset.cardScoreState=value===null?'status':'value';score.dataset.cardScoreKind='current';row.append(score);
  if(value!==null){
   const track=el('div','glory-track'),fill=el('span','glory-fill');
   track.setAttribute('role','progressbar');track.setAttribute('aria-label','배구지수 백분위');
   track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');
   track.setAttribute('aria-valuenow',String(value));track.setAttribute('aria-valuetext',value.toFixed(1)+'%');fill.style.width=value+'%';
   track.append(fill);row.append(track);
  }
  section.append(row);
  return section;
 }
 function updateRecordedYears(card,years,level=card.dataset.accessLevel){
  const footer=card.querySelector('.glory-record-years');
  if(!footer)return;
  if(Array.isArray(years))footer.dataset.knownYears=years.join(',');
  const mayShow2026=[1,2,'1','2'].includes(level);
  const panel=card.querySelector('.percentile-panel');
  const known=new Set(((footer.dataset.knownYears||'')+','+(panel?.dataset.publishedYears||'')).split(',').filter(y=>/^(2023|2024|2025|2026)$/.test(y)));
  // The public participation index and the signed score may finish in either order.
  if(mayShow2026&&panel){
   const status=currentState(panel.dataset.currentState,card.dataset.schoolId);
   if(status===STATES.RECORDED)known.add('2026');
   if(status===STATES.RECORDED||status===STATES.ABSENT){
    const label=panel.querySelector('[data-year="2026"] .glory-year-value');
    if(label)label.textContent=labelFor(status,true);
   }
  }
  const mean=panel?.querySelector('[data-card-score-kind="average"]');
  if(mean&&mean.dataset.cardScoreState==='status'&&['백분위 없음','자료 없음'].includes(mean.textContent))mean.textContent=known.size?'백분위 없음':'자료 없음';
  const merged=[...known].sort();
  const visible=merged.filter(year=>year!=='2026'||mayShow2026);
  if(!mayShow2026)footer.dataset.knownYears=(footer.dataset.knownYears||'').split(',').filter(y=>/^(2023|2024|2025)$/.test(y)).join(',');
  const badge=footer.querySelector(':scope > .beagu-honor-card-slot');
  const text=el('span','beagu-record-text','조사기록 '+(visible.length?visible.join(' · '):'확인된 기록 없음'));
  if(!mayShow2026){const lock=lockedValue('beagu-record-locked-2026','2026 · Lv.1 잠금','2026년 배구지수는 레벨 1 인증 후 확인 가능');text.append(document.createTextNode(' · '),lock);}
  footer.replaceChildren(text);if(badge)footer.append(badge);
 }
 function formatHousingPrice(value){
  if(value===null||value===undefined||value==='')return '자료 없음';
  const raw=typeof value==='number'?value:Number(String(value).replace(/[,\s]/g,'').replace(/원$/,''));
  if(!Number.isFinite(raw)||raw<=0)return '자료 없음';
  // Preserve the previous 백만원 display precision. The source stays in won.
  const millions=Math.round(raw/1e6);
  return millions ? (millions/100)+'억' : '0.01억 미만';
 }
 function addFacts(card,school,level){
  const facts=el('div','glory-facts');
  for(const [label,key,suffix] of [['학생 수','student_count',''],['교원 수','teacher_total',''],['2급 정교사 비율','junior_teacher_ratio','%'],['남교사 비율','male_teacher_ratio','%']]){
   const item=el('div','glory-fact');
   const n=school[key];
   const allowed=level>=1&&n!==null&&n!==undefined&&n!==''&&Number.isFinite(Number(n))&&Number(n)>=0&&(suffix!=='%'||Number(n)<=100);
   item.dataset.factKey=key;
   item.append(el('span','glory-fact-label',label),allowed?el('strong','glory-fact-value',Number(n).toLocaleString('ko-KR',{maximumFractionDigits:1})+suffix):level===0?lockedValue('glory-fact-value','Lv.1+',label+' · 레벨 1 인증 후 열람'):el('strong','glory-fact-value','자료 없음'));
   facts.append(item);
  }
  prependSchoolContext(facts,school,level);
  card.append(facts);
 }
 function prependSchoolContext(facts,school,level){
  const price=el('div',level===2?'glory-fact':'glory-fact glory-price-locked');
  if(level===2)price.dataset.factKey='housing_price_won';
  price.append(el('span','glory-fact-label','행정동 공시가격'),level===2?el('strong','glory-fact-value',formatHousingPrice(school.housing_price_won)):lockedValue('glory-fact-value','🔒 Lv.2+','행정동 공시가격 · 레벨 2 인증 후 열람'));
  const section=addSchoolContext(level);
  facts.append(price,section);
 }
 function addSchoolContext(level){
  const section=el('section','glory-context');section.setAttribute('role','group');section.setAttribute('aria-label','승진 가산점 및 2023년 조사 참고');
  const promotion=el('div','glory-fact glory-context-row beagu-promotion-meta');
  promotion.append(el('span','glory-fact-label glory-context-label','승진 가산점'));
  const participation=el('div','glory-fact glory-context-row');participation.dataset.beaguSeptemberParticipation='1';
  participation.append(el('span','glory-fact-label glory-context-label','0904 참여율'));
  if(level!==2){
   promotion.append(lockedValue('glory-fact-value glory-context-value','🔒 Lv.2+','승진 가산점 · 레벨 2 인증 후 열람'));
   participation.append(lockedValue('glory-fact-value glory-context-value','🔒 Lv.2+','0904 참여율 · 레벨 2 인증 후 열람'));
  }else{
   const tags=el('div','glory-context-tags');
   promotion.append(tags);
   for(const row of [participation,promotion])row.append(el('strong','glory-fact-value glory-context-value','확인 중'));
  }
  if(level===2)promotion.append(el('small','glory-context-note','개인별 가산점 인정 기준은 교육청에 확인하세요.'));
  section.append(participation,promotion);return section;
 }
 // Canonical card tree. Lv.0 opens the public report; authenticated tiers
 // toggle in-card details. All three tiers have identical visual structure.
 // The chosen sort metric is the first school fact in every search card.
 // Authorization is server-side; this presentation also denies cross-tier fields.
 function addSortPrimary(card,school,sortBy,level){
  const key=String(sortBy||'school_name').replace(/_(?:asc|desc)$/,'');
  if(level<1&&key==='beagu_percentile_2026')return;
  if(key==='school_name'||(level>=1&&key==='beagu_percentile_2025')||['student_count','male_teacher_ratio','junior_teacher_ratio'].includes(key)||(level===0&&!['address','like_count'].includes(key))||
     (['housing_price_won','game_points'].includes(key)))return;
  const numeric=(value,suffix,options={})=>{
   if(value===null||value===undefined||value===''||
      !Number.isFinite(Number(value))||Number(value)<0)return '자료 없음';
   return Number(value).toLocaleString('ko-KR',options)+suffix;
  };
  let label='',value='';
  switch(key){
   case 'address': label='주소';value=String(school.address||'').trim()||'자료 없음';break;
   case 'student_count':
    label='학생 수'+(Number.isInteger(Number(school.student_reference_year))&&
      Number(school.student_reference_year)>2000?' ('+school.student_reference_year+'년 기준)':'');
    value=numeric(school.student_count,'');break;
   case 'beagu_percentile_2025':
    label='2025 배구지수';value=numeric(school.beagu_percentile_2025,'%',{maximumFractionDigits:2});break;
   // This legacy sort key belongs to the 2023–25 ranking only.
   case 'beagu_percentile_mean':return;
   case 'beagu_percentile_2026':
    label='2026 배구지수';value=valid(school.beagu_percentile_2026)?school.beagu_percentile_2026.toFixed(1)+'%':'자료 없음';break;
   case 'like_count':
    label='좋아요 수';value=numeric(school.like_count,'회');break;
   case 'view_count':
    label='학교 조회수';value=numeric(school.view_count,'회');break;
   case 'junior_teacher_ratio':
    label='2급 정교사 비율';value=numeric(school.junior_teacher_ratio,'%',{maximumFractionDigits:2});break;
   case 'male_teacher_ratio':
    label='남교사 비율';value=numeric(school.male_teacher_ratio,'%',{maximumFractionDigits:2});break;
   case 'housing_price_won':
    label='행정동 공동주택 평균 공시가격';value=formatHousingPrice(school.housing_price_won);break;
   default:return;
  }
  const primary=el('div','school-sort-primary');
  primary.dataset.sortKey=key;
  primary.append(el('span','school-sort-primary-label',label),
                 el('strong','school-sort-primary-value',value));
  card.querySelector('.school-card-heading,.school-meta').after(primary);
 }
 function createCard(school,{level=0,percentile,sortBy='school_name',directDetail=false,compactFacts=false,feed=false}={}){
  if(!Number.isInteger(level)||level<0||level>2)throw Error('INVALID_CARD_LEVEL');
  if(!school||!/^[A-Z0-9]{7}$/.test(String(school.school_id)))throw Error('INVALID_SCHOOL_ID');
  const card=el('article','school-card school-glory-card');
  card.dataset.schoolId=String(school.school_id);
  card.dataset.accessLevel=String(level);if(compactFacts)card.dataset.compactFacts='1';
  const sortKey=String(sortBy||'school_name').replace(/_(?:asc|desc)$/,'');
  addHeader(card,school,sortKey!=='address',feed);
  addSortPrimary(card,school,sortBy,level);
  if(!percentile||!percentile.classList?.contains('percentile-panel'))throw Error('INVALID_PERCENTILE_PANEL');
  card.append(percentile,el('div','glory-record-years'));
  addFacts(card,school,level);
  const actions=el('div','school-actions glory-actions');
  const mbti=el('div',compactFacts?'glory-fact glory-mbti-slot':'glory-mbti-slot');
  const badge=el('div','beagu-mbti-badge');
  badge.append(el('span','beagu-mbti-label',compactFacts?'학교 MBTI':'학교 MBTI(응답 유형)'));
  const mbtiValue=level!==2&&compactFacts?lockedValue('beagu-mbti-text','🔒 Lv.2','학교 MBTI · 레벨 2 인증 후 열람'):el(level===2||compactFacts?'strong':'button','beagu-mbti-text',level===2?'확인 중':'🔒 Lv.2');
  if(level!==2&&!compactFacts){mbtiValue.type='button';mbtiValue.setAttribute('aria-label','학교 MBTI · Lv.2 인증 후 열람');mbtiValue.addEventListener('click',event=>{event.stopPropagation();openParticipation(2);});}
  badge.append(mbtiValue);
  mbti.append(badge);
  const open=el(level===0||directDetail?'a':'button','view-button school-name-link',String(school.school_name||'학교명 없음'));
  let detail=null;
  if(level===0||directDetail){
   open.classList.add('school-button');
   open.href='school-report.html?school_id='+encodeURIComponent(String(school.school_id));
   open.setAttribute('aria-label',String(school.school_name||'학교')+' 연도별 상세 기록 보기');
  }else{
   open.type='button';
   open.classList.add('glory-detail-trigger');
   open.setAttribute('aria-expanded','false');
   open.setAttribute('aria-label','Lv.'+level+' 연도별 상세 기록 보기');
   detail=el('section','school-detail');detail.setAttribute('role','group');
   detail.id='beagu-school-detail-'+level+'-'+String(school.school_id);
   detail.hidden=true;
   detail.setAttribute('aria-label',String(school.school_name||'학교')+' 상세정보');
   open.setAttribute('aria-controls',detail.id);
  }
  const experience=el('a','court-school-experience','트로피 받기');
  const game=level===0?'teacher-volleyball.html':'teacher-run.html';
  experience.href=game+'?school_id='+encodeURIComponent(String(school.school_id));
  experience.setAttribute('aria-label',String(school.school_name||'학교')+' 트로피 받기 · '+(level===0?'선생님배구':'험난한 교직생활'));
  const nameText=card.querySelector('.school-name-text');
  open.classList.add('school-name-text');
  nameText.replaceWith(open);
  const arrow=el('span','school-card-chevron','›');
  arrow.setAttribute('aria-hidden','true');
  open.append(arrow);
  card.classList.add('school-card-clickable');
  card.addEventListener('click',event=>{
   if(event.defaultPrevented||event.button!==0||event.target.closest('a,button,input,select,textarea,label,summary,details,[role="button"],[role="link"],[contenteditable],.school-detail'))return;
   if(window.getSelection?.()?.toString())return;
   activationEvents.set(open,event);
   try{open.click();}finally{activationEvents.delete(open);}
  });
  actions.append(mbti);
  card.append(actions);
  const points=el('div','glory-points');
  const ranked=Object.prototype.hasOwnProperty.call(school,'game_points');
  const known=Number.isSafeInteger(school.game_points)&&school.game_points>=0;
  const amount=el('strong','glory-points-value',known?school.game_points.toLocaleString('ko-KR')+' P':ranked?'자료 없음':'—');
  if(!ranked)amount.dataset.schoolGamePoints=String(school.school_id);
  const pointsLabel=el('span','glory-points-label');const trophy=el('span','','🏆');trophy.setAttribute('aria-hidden','true');pointsLabel.append(trophy,document.createTextNode(' 게임포인트'));points.append(pointsLabel,amount,experience);
  card.append(points);
  updateRecordedYears(card,[]);
  if(detail)card.append(detail);
  card.append(el('p','beagu-survey-limit',"본 수치는 익명·자발적 설문 응답을 바탕으로 산출된 인식조사 결과입니다. 응답자의 교원 신분과 실제 학교 소속이 확인되지 않았을 수 있으며, 해당 학교 전체의 교직문화를 대표하지 않습니다. 백분위와 순위는 해당 연도 산출 대상 학교 간 조사값의 상대적 위치이며, 개별 사실의 확인이나 학교·교직원의 우열을 판정한 결과가 아닙니다."));
  window.BeaguGameRankUI?.card(card);
  window.BeaguFirstParticipation?.decorate(card,String(school.school_id));
  return {card,open,detail,experience};
 }
 window.BeaguSchoolSearchCard=Object.freeze({activationEvent:(trigger,event)=>activationEvents.get(trigger)||event,addHeader,createSubscription,createReportFlag,percentiles,historicalMean,currentResult,currentState,currentLabel,yearChange,createCard,updateRecordedYears,formatHousingPrice,prependSchoolContext,STATES});
})();
