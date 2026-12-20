/* Server-only candidate. Build once from the exact validated registered matrix.
 * Never import into a public browser bundle. No DB, network, or Sheets writes. */
const TYPES=Object.freeze(['INTJ','INTP','ENTJ','ENTP','INFJ','INFP','ENFJ','ENFP','ISTJ','ISFJ','ESTJ','ESFJ','ISTP','ISFP','ESTP','ESFP']);
const isType=t=>TYPES.includes(t), idOk=x=>typeof x==='string'&&/^[A-Z0-9]{7}$/.test(x);
const banned=new Set(['Q19','Q20','Q31','Q50','Q51']); // time values remain in existing safe school API; no time distributions from means
const core=new Set(['Q01','Q04','Q05','Q06','Q07','Q10','Q11','Q49_1','Q49_2']);
const reverse=new Set(['Q02','Q03','Q04','Q05','Q08']);
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const round=v=>Math.round(v*10000)/10000;
const invariant=(v,why)=>{if(!v)throw Error('MBTI_EDITION_'+why)};
const blank=v=>v===null||v===undefined||v==='';
const safeDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const safeEdition=s=>typeof s==='string'&&/^2026:[1-9]\d*:[1-9]\d*$/.test(s);
const policyOf=p=>({aggregateEnabled:p?.aggregateEnabled===true,minSchools:Math.max(10,Number.isSafeInteger(p?.minSchools)?p.minSchools:10),minCell:Math.max(5,Number.isSafeInteger(p?.minCell)?p.minCell:5)});
const isNonAnswerFallback=v=>/잘\s*모르|판단.{0,8}어렵|해당\s*없|담임교사가 아니다|대상 학생이 없다|자동차로 출근하지 않는다|미정/.test(v);
const allowedLabel=(v,isNonAnswer)=>typeof v==='string'&&v.length>0&&v.length<=200&&v!=='기타'&&!/^기타(?:\s|[:(])/.test(v)&&!isNonAnswer(v)&&!/[<>\r\n]/.test(v);
const noneLabels=new Set(['하나도 없음','위 업무 중 교사가 담당하는 업무가 없다','위 항목에 해당하는 행사·활동이 없다','교직원 스포츠활동을 운영하지 않는다','이용 가능한 비품·통신시설 없음']);
const metricKey=(id,row)=>id==='Q49'?`Q49_${row+1}`:id;
// Count both suppression conditions in one pass. Carry the group sum into
// the rest in original school order to preserve the exact rounding of mean([...aa,...bb]).
function choiceStats(indices,values,sum=0){
 let positive=0,belowOne=0;
 for(const i of indices){
  const value=values[i];
  if(value>0)positive++;
  if(value<1)belowOne++;
  sum+=value;
 }
 return {positive,belowOne,sum};
}
export function buildEditedMbti({matrix,metadata,catalog,basics,projectEditedSnapshot,isNonAnswer2026=isNonAnswerFallback,asOf,edition,eligibleSchoolIds,policy}={}){
 invariant(typeof projectEditedSnapshot==='function'&&typeof isNonAnswer2026==='function','VALIDATOR_REQUIRED');
 invariant(safeDate(asOf)&&safeEdition(edition),'VERSION');
 // Production injection MUST be the existing official validator/projector, not a browser request.
 const {rows,verification}=projectEditedSnapshot(matrix,metadata,catalog,basics);
 invariant(verification?.status==='STRUCTURAL_PASS_PRIVATE_ONLY'&&Array.isArray(rows)&&rows.length===matrix.length-1&&verification.schools===rows.length,'VALIDATION');
 const header=matrix[0];invariant(header?.[0]==='school_id'&&header[15]==='mbti'&&header[16]==='mbti_complete_count'&&header[27]==='Q01'&&header[75]==='Q49','HEADER');
 invariant(Number(edition.split(':')[2])===rows.length,'EDITION_COUNT');
 const sourceIds=new Set(rows.map(r=>r.school_id));invariant(sourceIds.size===rows.length&&[...sourceIds].every(idOk),'IDS');
 invariant(Array.isArray(eligibleSchoolIds)&&new Set(eligibleSchoolIds).size===eligibleSchoolIds.length&&eligibleSchoolIds.every(id=>sourceIds.has(id)),'SCOPE');
 const scope=new Set(eligibleSchoolIds),p=policyOf(policy),schools=Object.create(null),records=[];let count=0;
 // Per registration only. The projector has already validated every cell.
 const definitions=[];
 for(let i=1;i<=49;i++){
  const q='Q'+String(i).padStart(2,'0');if(banned.has(q))continue;
  const c=catalog[q];if(!c||c.kind==='time')continue;
  const options=c.kind==='grid'?c.columns:c.options;if(!Array.isArray(options))continue;
  const multi=c.kind==='multi'||q==='Q45';
  const valid=options.map((v,k)=>({v,k})).filter(o=>allowedLabel(o.v,isNonAnswer2026)&&!(multi&&noneLabels.has(o.v)));
  definitions.push({i,q,c,options,multi,valid,cells:new Map()});
 }
 for(const r of matrix.slice(1)){
  const sid=r[0],type=r[15];invariant(sourceIds.has(sid)&&!Object.hasOwn(schools,sid),'DUPLICATE');
  // Trust only the exact validated MBTI cell. Never classify from survey modes or private research.
  invariant(blank(type)||isType(type),'TYPE');
  if(!blank(type))count++;
  if(blank(type)){schools[sid]={status:'not_published'};}else{
   const axes=['Q14','Q15','Q16','Q17'].map((key,i)=>({key,value:Math.round(1000*r[21+i]/r[17+i])/1000}));
   invariant(axes.every(a=>Number.isFinite(a.value)&&Math.abs(a.value)>=.5&&Math.abs(a.value)<=2),'AXES');
   const a=axes.map(x=>x.value);invariant(type===(a[0]>0?'E':'I')+(a[2]>0?'S':'N')+(a[1]>0?'T':'F')+(a[3]>0?'P':'J'),'TYPE_RECONCILIATION');
   schools[sid]={status:'published',type,axes};
  }
  if(!scope.has(sid))continue;
  const scores=Object.create(null),choices=Object.create(null);
  for(const {i,q,c,options,multi,valid,cells} of definitions){
   const raw=r[26+i],cached=cells.get(raw);
   if(cached){Object.assign(scores,cached.scores);Object.assign(choices,cached.choices);continue;}
   const groups=JSON.parse(raw);
   const cell={scores:Object.create(null),choices:Object.create(null)};
   groups.forEach((g,j)=>{
    if(!g.n||!Array.isArray(g.c)||g.c.length!==options.length)return;
    const key=q+':'+(c.kind==='grid'?j:-1);
    // Counts are private. For multi, marginals cannot resolve simultaneous none/positive; omit absence and no-answer options, use registered row denominator.
    const denom=multi?g.n:valid.reduce((s,o)=>s+g.c[o.k],0);if(!denom)return;
    cell.choices[key]={questionId:q,row:c.kind==='grid'?j:-1,multi,values:Object.fromEntries(valid.map(o=>[o.v,g.c[o.k]/denom]))};
    const m=metricKey(q,j);if(core.has(m)&&options.length>=5&&valid.slice(0,5).length===5&&valid.slice(0,5).every((o,k)=>o.k===k)){
     const n=g.c.slice(0,5).reduce((s,v)=>s+v,0);if(n)cell.scores[m]=g.c.slice(0,5).reduce((s,v,k)=>s+v*(reverse.has(q)?5-k:k+1),0)/n;
    }
   });
   // Bound retained cells per question. Their derived values are only read below.
   if(cells.size<128)cells.set(raw,cell);
   Object.assign(scores,cell.scores);Object.assign(choices,cell.choices);
  }
  records.push({type:schools[sid].type??null,scores,choices});
 }
 invariant(count===verification.mbti,'TYPE_TOTAL');
 const classifiedSchools=records.filter(x=>isType(x.type)).length;
 const counts=Object.fromEntries(TYPES.map(t=>[t,records.filter(x=>x.type===t).length]));
 const suppressed=new Set(TYPES.filter(t=>counts[t]<p.minSchools));
 // Complementary suppression when only one small nonzero type could be inferred from total.
 const smallNonzero=TYPES.filter(t=>counts[t]>0&&counts[t]<p.minSchools);
 if(smallNonzero.length===1){const extra=TYPES.filter(t=>counts[t]>=p.minSchools).sort((a,b)=>counts[a]-counts[b])[0];if(extra)suppressed.add(extra)}
 const aggregates=Object.create(null),series=new Map();
 if(p.aggregateEnabled)for(const type of TYPES){
  if(suppressed.has(type))continue;
  const group=records.filter(x=>x.type===type),rest=records.filter(x=>x.type!==type);
  const metrics=Object.create(null),questions=[];
  for(const key of core){const a=group.map(x=>x.scores[key]).filter(Number.isFinite),b=rest.map(x=>x.scores[key]).filter(Number.isFinite);if(a.length>=p.minSchools&&b.length>=p.minSchools&&new Set(a).size>1&&new Set(b).size>1)metrics[key]={schools:a.length,mean:round(mean(a)),overall:round(mean([...a,...b]))};}
  const keys=new Set(group.flatMap(r=>Object.keys(r.choices)));
  for(const key of keys){
   // A question/row has one fixed set of labels. Read all schools once per
   // key, including unclassified schools, then partition in the same order.
   if(!series.has(key)){
    const active=records.filter(r=>r.choices[key]),cells=active.map(r=>r.choices[key]);
    const first=cells[0],labels=Object.keys(first.values);
    if(!labels.length||cells.some(x=>labels.some(v=>!Object.hasOwn(x.values,v)))){series.set(key,null);continue;}
    series.set(key,{first,types:active.map(r=>r.type),columns:labels.map(label=>({label,values:cells.map(x=>x.values[label])}))});
   }
   const columnSet=series.get(key);if(!columnSet)continue;
   const {first,types,columns}=columnSet,a=[],b=[];
   for(let i=0;i<types.length;i++)(types[i]===type?a:b).push(i);
   if(a.length<p.minSchools||b.length<p.minSchools)continue;
   const choices=[];let unsafe=false;
   for(const {label,values} of columns){const aa=choiceStats(a,values),bb=choiceStats(b,values,aa.sum);
    // No exact zero/universal/rare cells; suppress whole row to avoid residual inference.
    if([aa,bb].some(v=>v.positive<p.minCell||v.belowOne<p.minCell)){unsafe=true;break;}
    choices.push({label,mean:round(aa.sum/a.length*100),overall:round(bb.sum/(a.length+b.length)*100)});
   }
   if(!unsafe)questions.push({questionId:first.questionId,row:first.row,kind:first.multi?'school_weighted_selection_rate':'school_weighted_choice_rate',schools:a.length,choices});
  }
  aggregates[type]={status:'published',year:2026,edition,asOf,type,schools:group.length,classifiedSchools,metrics,questions};
 }
 return {edition,asOf,year:2026,source:'registered_2026_edited_sheet',schoolCount:rows.length,schools,eligibleSchoolIds:[...scope].sort(),aggregates,policy:p};
}
export {TYPES};

// Registration prepares a private payload before the DB allocates its new edition
// start ID. It is deliberately unreadable until the existing publish transaction
// binds the actual start/count and atomically stores the payload.
export function prepareEditedMbti(input){
 const n=input?.matrix?.length-1;
 invariant(Number.isSafeInteger(n)&&n>0,'EDITION_COUNT');
 const draft=buildEditedMbti({...input,edition:`2026:1:${n}`});
 draft.edition=null;for(const a of Object.values(draft.aggregates))a.edition=null;
 draft.pending=true;return draft;
}
export function bindPublishedEdition(draft,{start,schoolCount}={}){
 invariant(draft?.pending===true&&draft.edition===null&&Number.isSafeInteger(start)&&start>0&&schoolCount===draft.schoolCount,'BIND');
 const result=structuredClone(draft);result.edition=`2026:${start}:${schoolCount}`;delete result.pending;
 for(const a of Object.values(result.aggregates))a.edition=result.edition;
 return result;
}

// Existing admin projection remains unchanged; validate the matrix exactly once.
// The transactional publisher consumes rows and draft together, never either alone.
export function prepareEditedRegistration(input){
 invariant(typeof input?.projectEditedSnapshot==='function','VALIDATOR_REQUIRED');
 const projection=input.projectEditedSnapshot(input.matrix,input.metadata,input.catalog,input.basics);
 const draft=prepareEditedMbti({...input,projectEditedSnapshot:()=>projection});
 return {rows:projection.rows,verification:projection.verification,mbtiDraft:draft};
}
