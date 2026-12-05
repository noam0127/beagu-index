/* v1.28.01 R2: offline administrator-only structural review of the existing private aggregate.
 * Never import into browser code or invoke as an API. No I/O, DB changes, publication, or raw data output.
 * It does not verify cell privacy from summarized means; the existing source builder and an atomic
 * current-scope check are still required before any separately approved publication. Do not persist a draft publicly.
 */
export function reviewRegisteredEvidence({payload,activeEdition,eligibleSchoolIds,catalog}={}){
 const types=['INTJ','INTP','ENTJ','ENTP','INFJ','INFP','ENFJ','ENFP','ISTJ','ISFJ','ESTJ','ESFJ','ISTP','ISFP','ESTP','ESFP'];
 const core=new Set(['Q01','Q04','Q05','Q06','Q07','Q10','Q11','Q49_1','Q49_2']);
 const excluded=new Set(['Q19','Q20','Q31','Q50','Q51']);
 const idOk=x=>typeof x==='string'&&/^[A-Z0-9]{7}$/.test(x);
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
 const setOfIds=x=>Array.isArray(x)&&x.every(idOk)&&new Set(x).size===x.length?new Set(x):null;
 const inRange=(x,a,b)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const issues=new Set(),add=x=>issues.add(x);
 const a=payload?.privateAggregate;
 if(!obj(payload)||!obj(a)||!obj(payload.schools)||!obj(a.aggregates)){
  return {status:'blocked',publicationAllowed:false,issues:['MISSING_REGISTERED_AGGREGATE'],checkedTypes:0};
 }
 const count=a.schoolCount;
 if(typeof activeEdition!=='string'||!/^2026:[1-9]\d*:[1-9]\d*$/.test(activeEdition)||payload.edition!==activeEdition||a.edition!==activeEdition||a.year!==2026||a.source!=='registered_2026_edited_sheet'||!day(a.asOf)||a.asOf!==payload.asOf||!int(count,1,1000000)||Number(activeEdition.split(':')[2])!==count||Object.keys(payload.schools).length!==count)add('EDITION_MISMATCH');
 if(a.publication!=='BLOCKED_PENDING_REVIEW')add('UNRECOGNIZED_PUBLICATION_STATE');
 const scope=setOfIds(a.scope),current=setOfIds(eligibleSchoolIds);
 if(!scope||scope.size>count||[...scope].some(id=>!Object.hasOwn(payload.schools,id)))add('INVALID_SCOPE');
 // The current eligible scope must come from the same trusted withdrawal/hold-aware snapshot.
 // This offline review cannot prove the origin or atomicity of an injected scope.
 if(!current)add('CURRENT_AUTHORIZED_SCOPE_UNAVAILABLE');
 else if(!scope||current.size!==scope.size||[...current].some(id=>!scope.has(id)))add('SCOPE_CHANGED_REBUILD_REQUIRED');
 const counts=Object.fromEntries(types.map(t=>[t,0]));
 for(const id of scope??[]){
  const s=payload.schools[id];
  if(s?.status==='published'&&types.includes(s.type))counts[s.type]++;
  else if(s?.status!=='not_published')add('INVALID_CLASSIFICATION');
 }
 const classified=Object.values(counts).reduce((n,v)=>n+v,0);
 const suppressed=new Set(types.filter(t=>counts[t]<10));
 if(types.filter(t=>counts[t]>0&&counts[t]<10).length===1){
  const extra=types.filter(t=>counts[t]>=10).sort((x,y)=>counts[x]-counts[y])[0];if(extra)suppressed.add(extra);
 }
 if(!obj(catalog))add('OFFICIAL_QUESTION_CATALOG_REQUIRED');
 const hasLabel=(label,options)=>typeof label==='string'&&Array.isArray(options)&&options.includes(label)&&label.length<=200&&!/^기타(?:$|\s|[:(])/.test(label)&&!/[<>\r\n]/.test(label)&&!/잘\s*모르|판단.{0,8}어렵|해당\s*없|담임교사가 아니다|대상 학생이 없다|자동차로 출근하지 않는다|미정/.test(label);
 let checkedTypes=0;
 for(const [type,t] of Object.entries(a.aggregates)){
  if(!types.includes(type)||suppressed.has(type)||!obj(t)||t.type!==type||t.status!=='published'||t.year!==2026||t.edition!==activeEdition||t.asOf!==a.asOf||t.schools!==counts[type]||t.classifiedSchools!==classified||!obj(t.metrics)||!Array.isArray(t.questions)){add('TYPE_OR_DENOMINATOR_MISMATCH');continue;}
  checkedTypes++;
  for(const [key,m] of Object.entries(t.metrics)){
   if(!core.has(key)||!int(m?.schools,10,t.schools)||!inRange(m.mean,1,5)||!inRange(m.overall,1,5))add('INVALID_METRIC');
  }
  const seen=new Set();
  for(const q of t.questions){
   const key=q?.questionId, row=q?.row, c=catalog?.[key], dedupe=String(key)+':'+String(row);
   const options=c?.kind==='grid'?c.columns:c?.options;
   const validRow=c?.kind==='grid'?Array.isArray(c.rows)&&int(row,0,c.rows.length-1):row===-1;
   const multi=c?.kind==='multi'||key==='Q45';
   if(typeof key!=='string'||!/^Q(?:0[1-9]|[1-4]\d)$/.test(key)||excluded.has(key)||!c||c.kind==='time'||!validRow||seen.has(dedupe)||!int(q.schools,10,t.schools)||q.kind!==(multi?'school_weighted_selection_rate':'school_weighted_choice_rate')||!Array.isArray(q.choices)||!q.choices.length){add('INVALID_QUESTION');continue;}
   seen.add(dedupe);
   const labels=new Set();
   for(const choice of q.choices){
    if(!hasLabel(choice?.label,options)||labels.has(choice.label)||!inRange(choice.mean,0,100)||!inRange(choice.overall,0,100))add('INVALID_CHOICE');
    labels.add(choice?.label);
   }
  }
 }
 // This is a review helper, never a publication or authorization mechanism.
 // No values, IDs, labels, private records, or calculated results are returned.
 return {status:'blocked',publicationAllowed:false,structuralReviewPassed:issues.size===0,issues:[...issues].sort(),checkedTypes};
}
