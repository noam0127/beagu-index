/**
 * v1.23.08 candidate — DO NOT INSTALL until public scope/transport approval.
 * Reuse the already matched groups from refreshBeagu2026Stats.
 * No extra source spreadsheet scans or new triggers; a rolling 24h gate
 * inside the existing worker executes the detail job at most once per day.
 */
const BEAGU_SURVEY_DETAIL_V1_REGIONS=Object.freeze(['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주']);
const BEAGU_SURVEY_DETAIL_V1_DAY=86400000;
function beaguSurveyDetailV1Due(now,lastAttempt){
  return Number.isSafeInteger(now)&&now>=0&&(lastAttempt===null||(Number.isSafeInteger(lastAttempt)&&lastAttempt>=0&&now>=lastAttempt&&now-lastAttempt>=BEAGU_SURVEY_DETAIL_V1_DAY));
}
function beaguSurveyDetailV1Build(history,groups,officialRows,eligible,now,regionFn,minPublicSchools){
  const regions=BEAGU_SURVEY_DETAIL_V1_REGIONS;
  const integer=n=>Number.isSafeInteger(n)&&n>=0;
  const maybe=n=>n===null||integer(n);
  const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(o,k));
  if(!Array.isArray(history)||history.length!==3||!integer(officialRows)||!integer(now)||!integer(minPublicSchools)||minPublicSchools<5||minPublicSchools>100||!exact(eligible,regions)||!regions.every(r=>maybe(eligible[r])))throw Error('DETAIL_INPUT_INVALID');
  const years=history.map((y,i)=>{
    if(!exact(y,['year','submissions','schools','regions'])||y.year!==2023+i||!maybe(y.submissions)||!maybe(y.schools)||(y.submissions!==null&&y.schools!==null&&y.schools>y.submissions)||!Array.isArray(y.regions)||y.regions.length!==17)throw Error('DETAIL_HISTORY_INVALID');
    const rows=y.regions.map((r,j)=>{
      if(!exact(r,['region','schools','eligible'])||r.region!==regions[j]||!maybe(r.schools)||!maybe(r.eligible)||(r.schools!==null&&r.eligible!==null&&r.schools>r.eligible))throw Error('DETAIL_HISTORY_REGION_INVALID');
      return {region:r.region,schools:r.schools,eligible:r.eligible};
    });
    if(y.schools!==null&&rows.reduce((n,r)=>n+(r.schools??0),0)>y.schools)throw Error('DETAIL_HISTORY_TOTAL_INVALID');
    return {year:y.year,submissions:y.submissions,schools:y.schools,regions:rows};
  });
  if(years.every(y=>y.submissions!==null)&&years.reduce((n,y)=>n+y.submissions,0)!==18797)throw Error('DETAIL_HISTORY_SUBMISSIONS_MISMATCH');
  const ids=new Set(),counts=Object.fromEntries(regions.map(r=>[r,0]));let matchedRows=0;
  groups.forEach(g=>{
    const id=String(g?.school?.school_id||'').trim();
    if(!id||ids.has(id)||!integer(g.rows)||g.rows<1)throw Error('DETAIL_MATCH_INVALID');
    ids.add(id);matchedRows+=g.rows;
    const region=regionFn(g.school.sido_standard);
    if(Object.prototype.hasOwnProperty.call(counts,region))counts[region]++;
  });
  if(matchedRows>officialRows||ids.size>officialRows)throw Error('DETAIL_COUNT_MISMATCH');
  const current={year:2026,submissions:officialRows,schools:ids.size,regions:regions.map(region=>{
    const n=counts[region],d=eligible[region];if(d!==null&&n>d)throw Error('DETAIL_DENOMINATOR_MISMATCH');
    return {region,schools:n,eligible:d};
  })};
  years.push(current);
  // Conservative default for candidate: if any nonzero regional school cell
  // is below the approved floor, withhold all regional school counts for
  // that year, including complementary cells (prevents simple subtraction).
  for(const y of years){
    if(y.regions.some(r=>r.schools===null||(r.schools>0&&r.schools<minPublicSchools)))for(const r of y.regions)r.schools=null;
  }
  return {schema:1,as_of:new Date(now).toISOString(),years};
}
/**
 * Proposed hook; caller must hold existing script lock.
 * The publisher is passed as a dependency until receiver is approved.
 * Attempt timestamp is written BEFORE sending, so an error cannot cause
 * retries every 15 minutes. Last good public data remain unchanged.
 */
function beaguSurveyDetailV1MaybePublish(args,props,publish,now){
  if(props.getProperty('BEAGU_SURVEY_DETAIL_V1_ENABLED')!=='true')return 'DISABLED';
  const raw=props.getProperty('BEAGU_SURVEY_DETAIL_V1_LAST_ATTEMPT');
  const last=raw===null||raw===''?null:Number(raw);
  if(!beaguSurveyDetailV1Due(now,last))return 'NOT_DUE';
  props.setProperty('BEAGU_SURVEY_DETAIL_V1_LAST_ATTEMPT',String(now));
  const history=JSON.parse(props.getProperty('BEAGU_SURVEY_DETAIL_V1_HISTORY')||'null');
  const eligible=JSON.parse(props.getProperty('BEAGU_SURVEY_DETAIL_V1_ELIGIBLE_2026')||'null');
  const threshold=Number(props.getProperty('BEAGU_SURVEY_DETAIL_V1_MIN_SCHOOLS'));
  const snapshot=beaguSurveyDetailV1Build(history,args.groups,args.officialRows,eligible,now,args.regionFn,threshold);
  if(publish(snapshot)!==true)throw Error('DETAIL_PUBLICATION_NOT_CONFIRMED');
  props.setProperty('BEAGU_SURVEY_DETAIL_V1_LAST_SUCCESS',String(now));
  return 'PUBLISHED';
}

/** Candidate transport; disabled by the existing property gate. */
function beaguSurveyDetailV1Publish(snapshot){
  const token=PropertiesService.getScriptProperties().getProperty('BEAGU_2026_INGEST_TOKEN')||'';
  if(token.length<32)throw Error('DETAIL_AUTH_NOT_CONFIGURED');
  const res=UrlFetchApp.fetch(BEAGU26.supabaseUrl+'/functions/v1/beagu-2026-public-count-ingest',{
    method:'post',contentType:'application/json',
    headers:{'X-Beagu-Ingest-Token':token,'X-Beagu-Count-Kind':'survey-detail-v1'},
    payload:JSON.stringify({kind:'SURVEY_DETAIL_V1',source_spreadsheet_id:BEAGU26.sourceId,snapshot}),
    muteHttpExceptions:true
  });
  if(res.getResponseCode()!==200)throw Error('DETAIL_HTTP_FAILED');
  return JSON.parse(res.getContentText())?.ok===true;
}
