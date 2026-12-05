// Server-only adapter for existing VI13 and full-question aggregate sources. No operational activation.
const fail=s=>{throw Error('OPEN_COURT_MATRIX_'+s)};
const idOK=x=>typeof x==='string'&&/^[A-Z0-9]{7}$/.test(x);
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
export function buildOpenCourtMatrix({questionSnapshot,vi13,mbtiComplete,qaCounts,directory,basics,catalog,validateEditedSnapshot,now=Date.now()}){
 // Both aggregate streams must be computed from the same private raw-sheet read.
 // Neither QA staging nor VI13 alone can recreate all questions or MBTI complete cases.
 const stamp=questionSnapshot?.snapshot_at,t=questionSnapshot?.totals;
 if(!Number.isFinite(Date.parse(stamp))||Date.parse(stamp)>now+60000||now-Date.parse(stamp)>3600000||vi13?.generatedAt!==stamp||!Array.isArray(questionSnapshot.schools)||!Array.isArray(vi13.rows)||!Array.isArray(mbtiComplete)||!Array.isArray(qaCounts)||!(directory instanceof Map)||!(basics instanceof Map)||typeof validateEditedSnapshot!=='function'||!t)fail('SOURCE');
 const unique=(rows,name)=>{const m=new Map();for(const r of rows){if(!idOK(r?.school_id)||m.has(r.school_id))fail(name);m.set(r.school_id,r)}return m};
 const v=unique(vi13.rows,'VI13_IDS'),m=unique(mbtiComplete,'MBTI_IDS'),qa=unique(qaCounts,'QA_IDS'),qs=unique(questionSnapshot.schools,'QUESTION_IDS');
 if(!qs.size||qs.size>7000||[...v.keys(),...m.keys(),...qa.keys()].some(id=>!qs.has(id)))fail('SOURCE_COHORT');
 const header=['school_id','sido','support_office','school_name','establishment','address','student_count_2026','teacher_total_2026','male_teacher_ratio_pct','junior_teacher_ratio_pct','matched_response_count','vi13_observation_count','vi13_sum_units','vi13_respect_mean','vertical_percentile','mbti','mbti_complete_count','q14_valid_count','q15_valid_count','q16_valid_count','q17_valid_count','q14_score_sum','q15_score_sum','q16_score_sum','q17_score_sum','type_conflict_count','unknown_option_cells',...Array.from({length:50},(_,i)=>'Q'+String(i+1).padStart(2,'0')),'duplicate_suspect_count','mandatory_missing_count'];
 const rows=[],totals={schools:0,matched:0,eligible:0,viObs:0,invalid:0,mbti:0,typeConflict:0,unknown_option_cells:0,duplicate_suspect_rows:0,mandatory_missing_rows:0,schools_needing_row_or_choice_review:0};
 for(const [id,s] of [...qs].sort((a,b)=>a[0].localeCompare(b[0]))){
  const n=s.school_response_rows,b=basics.get(id),d=directory.get(id),x=v.get(id),mc=m.get(id),audit=qa.get(id);
  if(!int(n,1,50000)||!d||d.status!=='운영'||d.school_kind!=='초등학교'||!Array.isArray(b)||b[0]!==id||!int(b[2],1,10000)||!mc||!audit||!Array.isArray(s.questions))fail('SCHOOL_SOURCE');
  const obs=x?.observations??0,units=x?.sum_units??0;
  if(!int(obs,0,n)||!int(units,0,36036000*obs)||!int(mc.complete,0,n)||!int(audit.typeConflict,0,n)||!int(audit.unknown,0,n*108)||!int(audit.duplicateSuspect,0,n)||!int(audit.mandatoryMissing,0,n))fail('COUNTS');
  const questions=new Map();for(const q of s.questions){const key=q.id+':'+q.row;if(questions.has(key))fail('QUESTION_DUPLICATE');questions.set(key,q)}
  const fields=[],qCounts=[],qSums=[];
  for(let i=1;i<=50;i++){
   const qid='Q'+String(i).padStart(2,'0'),def=catalog[qid];if(!def)fail('CATALOG');
   const groups=[];for(let j=0;j<(def.kind==='grid'?def.rows.length:1);j++){
    const q=questions.get(qid+':'+(def.kind==='grid'?j:-1));if(!q||!int(q.valid,0,n)||!Array.isArray(q.counts))fail('QUESTION_SOURCE');
    if(i>=14&&i<=17){const c=q.counts.slice(0,5);qCounts.push(c.reduce((a,b)=>a+b,0));qSums.push(c.reduce((a,b,k)=>a+(k-2)*b,0))}
    groups.push(def.kind==='time'?{n:q.valid,sum:q.minutes_sum}:{n:q.valid,c:q.counts});
   }
   fields.push(qid==='Q31'?null:JSON.stringify(groups));
  }
  if(qCounts.some(n=>n<mc.complete))fail('MBTI_COMPLETE');
  // Match the existing matrix validator; complete-case threshold remains its current contract.
  // The source adapter never infers complete cases from marginal counts.
  let type=null;if(mc.complete>=1&&qCounts.every(c=>c>=1)){const a=qSums.map((sum,i)=>Math.round(1000*sum/qCounts[i])/1000);if(a.every(x=>Math.abs(x)>=.5))type=(a[0]>0?'E':'I')+(a[2]>0?'S':'N')+(a[1]>0?'T':'F')+(a[3]>0?'P':'J')}
  const ratio=z=>Math.round(z*10000/b[2])/100;
  const row=[id,d.sido_standard,d.support_office,d.school_name,d.establishment,d.address,b[1],b[2],ratio(b[3]),ratio(b[4]),n,obs,units,obs?Math.round(10*units/(360360*obs))/10:null,null,type,mc.complete,...qCounts,...qSums,audit.typeConflict,audit.unknown,...fields,audit.duplicateSuspect,audit.mandatoryMissing];
  rows.push(row);totals.schools++;totals.matched+=n;totals.eligible+=obs>0?1:0;totals.viObs+=obs;totals.invalid+=n-obs;totals.mbti+=type?1:0;totals.typeConflict+=audit.typeConflict;totals.unknown_option_cells+=audit.unknown;totals.duplicate_suspect_rows+=audit.duplicateSuspect;totals.mandatory_missing_rows+=audit.mandatoryMissing;totals.schools_needing_row_or_choice_review+=(audit.typeConflict||audit.unknown||audit.duplicateSuspect||audit.mandatoryMissing)?1:0;
 }
 const compare=(a,b)=>{const d=BigInt(b[12])*BigInt(a[11])-BigInt(a[12])*BigInt(b[11]);return d>0n?1:d<0n?-1:0};
 const ranked=rows.filter(r=>r[11]>0).sort(compare);let rank=0;for(let i=0;i<ranked.length;i++){if(i===0||compare(ranked[i-1],ranked[i])!==0)rank=i;ranked[i][14]=ranked.length>1?Math.round(1000*rank/(ranked.length-1))/10:0}
 if(!int(t.official_rows,0,50000)||!int(t.prelaunch_rows,0,50000)||!int(t.undated_rows,0,50000)||!int(t.unmatched_rows,0,t.official_rows)||t.official_rows!==totals.matched+t.unmatched_rows||t.source_rows!==t.official_rows+t.prelaunch_rows+t.undated_rows)fail('TOTALS');
 const submitted=t.official_rows+t.prelaunch_rows;
 const metadata=[['key','value'],...Object.entries({schema_version:'BEAGU_2026_EDITED_V1',survey_year:2026,vi13_method:'VERTICAL_EXACT_VI13_MIN9_A4_P2_R1_V1',status:'PRIVATE_VALIDATION_ONLY',publication:'NOT_REGISTERED',...totals,submitted,official:t.official_rows,pre:t.prelaunch_rows,unmatched:t.unmatched_rows,source_end_row:submitted+1,undated_rows:t.undated_rows,generated_at:stamp})];
 const matrix=[header,...rows];validateEditedSnapshot(matrix,metadata,catalog,basics,{mbtiMinComplete:1});
 return {matrix,metadata,generatedAt:stamp};
}
