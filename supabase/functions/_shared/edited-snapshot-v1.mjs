// v1.12.09 private snapshot contract; pure validation only, no live writes or publish authority.
export function parseEditedSheetUrl(value){
 let url;try{url=new URL(String(value))}catch{throw Error("INVALID_SHEET_URL")}
 if(url.protocol!=="https:"||url.hostname!=="docs.google.com"||url.username||url.password||url.port)throw Error("INVALID_SHEET_URL");
 const m=/^\/spreadsheets\/d\/([A-Za-z0-9_-]{20,128})(?:\/edit)?\/?$/.exec(url.pathname);
 if(!m)throw Error("INVALID_SHEET_URL");return m[1];
}
function classifyEditedMbti(complete,qCounts,qSums,minimum=1){
 if(!Number.isSafeInteger(complete)||complete<minimum||!Array.isArray(qCounts)||qCounts.length!==4||!Array.isArray(qSums)||qSums.length!==4||!qCounts.every((v,i)=>Number.isSafeInteger(v)&&v>=minimum&&v>=complete&&Number.isSafeInteger(qSums[i])&&Math.abs(qSums[i])<=2*v))return null;
 const a=qSums.map((v,i)=>Math.round(1000*v/qCounts[i])/1000);
 return a.every(v=>Math.abs(v)>=.5)?(a[0]>0?"E":"I")+(a[2]>0?"S":"N")+(a[1]>0?"T":"F")+(a[3]>0?"P":"J"):null;
}
function validateEditedSnapshotForMinimum(matrix,metaRows,catalog,certifiedBasics,minimum){
 const fail=reason=>{throw Error("EDITED_SNAPSHOT_"+reason)};
 const ok=(v,reason)=>{if(!v)fail(reason)};
 const int=(v,max=50000)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
 const blank=v=>v===null||v===undefined||v==="";
 const qids=Array.from({length:50},(_,i)=>"Q"+String(i+1).padStart(2,"0"));
 const header=["school_id","sido","support_office","school_name","establishment","address","student_count_2026","teacher_total_2026","male_teacher_ratio_pct","junior_teacher_ratio_pct","matched_response_count","vi13_observation_count","vi13_sum_units","vi13_respect_mean","vertical_percentile","mbti","mbti_complete_count","q14_valid_count","q15_valid_count","q16_valid_count","q17_valid_count","q14_score_sum","q15_score_sum","q16_score_sum","q17_score_sum","type_conflict_count","unknown_option_cells",...qids,"duplicate_suspect_count","mandatory_missing_count"];
 ok(Array.isArray(matrix)&&matrix.length>1&&matrix.length<=10001&&JSON.stringify(matrix[0])===JSON.stringify(header),"HEADER");
 ok(Array.isArray(metaRows)&&JSON.stringify(metaRows[0])===JSON.stringify(["key","value"]),"META");
 const meta=new Map();for(const r of metaRows.slice(1)){ok(Array.isArray(r)&&r.length===2&&typeof r[0]==="string"&&!meta.has(r[0]),"META");meta.set(r[0],r[1]);}
 ok(meta.get("schema_version")==="BEAGU_2026_EDITED_V1"&&meta.get("survey_year")===2026&&meta.get("vi13_method")==="VERTICAL_EXACT_VI13_MIN9_A4_P2_R1_V1","VERSION");
 ok(meta.get("status")==="PRIVATE_VALIDATION_ONLY"&&meta.get("publication")==="NOT_REGISTERED","STATE");
 ok(certifiedBasics instanceof Map&&certifiedBasics.size>0,"BASICS_SOURCE");
 const rows=[],seen=new Set();let matched=0,observations=0,mbti=0,typeConflict=0,unknown=0,duplicates=0,missing=0,review=0;
 const ratio=(n,t)=>Math.round(n*10000/t)/100;
 for(const r of matrix.slice(1)){
  ok(Array.isArray(r)&&r.length===header.length,"ROW_WIDTH");
  const [id,sido,office,name,establishment,address,students,teachers,male,junior,n,obs,units,mean,pct,type,complete]=r;
  ok(typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id)&&!seen.has(id),"SCHOOL_ID");seen.add(id);
  for(const v of [sido,office,name,establishment,address])ok(typeof v==="string"&&v.trim()===v&&v.length>0&&v.length<=250&&!/^[=+@]/.test(v)&&!(/[\r\n\t]/.test(v)),"SCHOOL_FIELD");
  const b=certifiedBasics.get(id);ok(Array.isArray(b)&&b.length===5&&b[0]===id&&int(b[1],100000)&&int(b[2],10000)&&b[2]>0&&int(b[3],b[2])&&int(b[4],b[2]),"BASICS_ID");
  ok(students===b[1]&&teachers===b[2]&&male===ratio(b[3],b[2])&&junior===ratio(b[4],b[2]),"BASICS_MISMATCH");
  ok(int(n)&&n>0&&int(obs,n)&&int(units,36036000*obs),"VI13_UNITS");
  ok(obs?mean===Math.round(10*units/(360360*obs))/10&&typeof pct==="number"&&pct>=0&&pct<=100:units===0&&blank(mean)&&blank(pct),"VI13_MEAN");
  ok(int(complete,n),"MBTI_COMPLETE");
  const qCounts=r.slice(17,21),qSums=r.slice(21,25);
  ok(qCounts.every(v=>int(v,n)&&v>=complete)&&qSums.every((v,i)=>Number.isSafeInteger(v)&&Math.abs(v)<=2*qCounts[i]),"MBTI_AXES");
  const conflict=r[25],unrecognized=r[26],dup=r[77],mandatory=r[78];
  ok(int(conflict,n)&&int(unrecognized,n*108)&&int(dup,n)&&int(mandatory,n),"QA_COUNTS");
  for(let i=0;i<qids.length;i++){
   const k=qids[i],v=r[27+i];if(k==="Q31"){ok(blank(v),"PROTECTED");continue}
   const c=catalog[k];ok(c&&typeof v==="string"&&v.length<=40000,"QUESTION");
   let groups;try{groups=JSON.parse(v)}catch{fail("JSON")}
   ok(Array.isArray(groups)&&groups.length===(c.kind==="grid"?c.rows.length:1),"QUESTION_ROWS");
   const options=c.kind==="grid"?c.columns:c.options;
   for(const g of groups){ok(g&&Object.getPrototypeOf(g)===Object.prototype&&int(g.n,n),"QUESTION_N");
    if(c.kind==="time"){ok(Object.keys(g).sort().join(",")==="n,sum"&&int(g.sum,g.n*1439),"TIME");continue}
    ok(Object.keys(g).sort().join(",")==="c,n"&&Array.isArray(g.c)&&g.c.length===options.length&&g.c.every((v,j)=>int(v,g.n)&&(options[j]!=="기타"||v===0)),"CHOICES");
    const total=g.c.reduce((a,b)=>a+b,0);ok(c.kind==="multi"||k==="Q45"?total>=g.n:total===g.n,"CHOICE_SUM");
   }
   if(i>=13&&i<=16){const counts=groups[0].c.slice(0,5);ok(counts.reduce((a,b)=>a+b,0)===qCounts[i-13]&&counts.reduce((a,b,j)=>a+(j-2)*b,0)===qSums[i-13],"MBTI_RECONCILIATION")}
  }
  const expectedType=classifyEditedMbti(complete,qCounts,qSums,minimum);
  ok(expectedType?type===expectedType:blank(type),"MBTI_TYPE");
  rows.push({id,obs,units,pct,requiresReview:!!(conflict||unrecognized||dup||mandatory)});
  matched+=n;observations+=obs;mbti+=expectedType?1:0;typeConflict+=conflict;unknown+=unrecognized;duplicates+=dup;missing+=mandatory;review+=conflict||unrecognized||dup||mandatory?1:0;
 }
 const ranked=rows.filter(r=>r.obs>0).sort((a,b)=>{const d=BigInt(b.units)*BigInt(a.obs)-BigInt(a.units)*BigInt(b.obs);return d>0n?1:d<0n?-1:0});
 let rank=0;for(let i=0;i<ranked.length;i++){if(i===0||BigInt(ranked[i].units)*BigInt(ranked[i-1].obs)!==BigInt(ranked[i-1].units)*BigInt(ranked[i].obs))rank=i;
  ok(ranked[i].pct===(ranked.length>1?Math.round(1000*rank/(ranked.length-1))/10:0),"PERCENTILE")}
 const result={schools:rows.length,matched,eligible:ranked.length,viObs:observations,invalid:matched-observations,mbti,typeConflict,unknown_option_cells:unknown,duplicate_suspect_rows:duplicates,mandatory_missing_rows:missing,schools_needing_row_or_choice_review:review};
 for(const [k,v] of Object.entries(result))ok(meta.get(k)===v,"TOTAL_"+k);
 ok(int(meta.get("submitted"))&&int(meta.get("official"))&&int(meta.get("pre"))&&int(meta.get("unmatched"))&&meta.get("submitted")===meta.get("official")+meta.get("pre")&&meta.get("official")===matched+meta.get("unmatched")&&meta.get("source_end_row")===meta.get("submitted")+1,"NATIONAL_TOTALS");
 return {status:"STRUCTURAL_PASS_PRIVATE_ONLY",...result,publicationAuthorized:false};
}

export function validateEditedSnapshot(matrix,metaRows,catalog,certifiedBasics){
 return validateEditedSnapshotForMinimum(matrix,metaRows,catalog,certifiedBasics,1);
}
// Offline preparation only: validate the original, preserve all unrelated cells,
// replace P and the MBTI total, and validate again. Registration never invokes it.
export function prepareEditedMbtiMinimumOne(matrix,metaRows,catalog,certifiedBasics){
 let old;
 try{old=validateEditedSnapshot(matrix,metaRows,catalog,certifiedBasics);}
 catch{old=validateEditedSnapshotForMinimum(matrix,metaRows,catalog,certifiedBasics,5);}
 const next=matrix.map((r,i)=>{const copy=r.slice();if(i)copy[15]=classifyEditedMbti(copy[16],copy.slice(17,21),copy.slice(21,25));return copy;});
 const total=next.slice(1).filter(r=>r[15]!==null).length;
 const meta=metaRows.map(r=>r[0]==='mbti'?[r[0],total]:r.slice());
 const verification=validateEditedSnapshot(next,meta,catalog,certifiedBasics);
 return {matrix:next,metadata:meta,verification,previousMbti:old.mbti};
}
