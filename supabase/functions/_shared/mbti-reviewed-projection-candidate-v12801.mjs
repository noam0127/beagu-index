/* R6 REVIEW ONLY, not imported into the live RPC/API or browser. No IO, no storage.
 * A synthetic approval is NOT real approval. Current registered payloads always remain blocked.
 * Proposed decision state requires separately approved owner-MFA persistence and atomic reader.
 */
export function projectReviewedAggregateCandidate({snapshot,approval,catalog}={}){
 const blocked=()=>({status:'blocked'});
 const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const exact=(o,ks)=>obj(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
 const typeOk=t=>typeof t==='string'&&/^[EI][SN][TF][JP]$/.test(t);
 const idOk=s=>typeof s==='string'&&/^[A-Z0-9]{7}$/.test(s);
 const count=(n,lo,hi)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
 const range=(n,lo,hi)=>typeof n==='number'&&Number.isFinite(n)&&n>=lo&&n<=hi;
 const plain=s=>typeof s==='string'&&s.length>0&&s.length<=200&&!/[<>\r\n]/.test(s);
 const label=s=>plain(s)&&!/^기타(?:$|\s|[:(])/.test(s)&&!/잘\s*모르|판단.{0,8}어렵|해당\s*없|미정/.test(s);
 const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
 // Hypothetical future trusted server inputs only: never use request JSON here.
 // The database reader must obtain these together with a live Lv.2 session,
 // current scope, approved content digest, and latest non-revoked owner decision
 // in ONE snapshot. This helper cannot establish their provenance.
 try{
  if(!snapshot||snapshot.level!==2||snapshot.sessionCurrent!==true||snapshot.scopeVerified!==true||!obj(snapshot.payload)||!obj(catalog))return blocked();
  const p=snapshot.payload,a=p.privateAggregate,edition=snapshot.edition,digest=snapshot.contentDigest;
  if(typeof edition!=='string'||!/^2026:[1-9]\d*:[1-9]\d*$/.test(edition)||p.edition!==edition||!obj(a)||a.edition!==edition||a.year!==2026||a.source!=='registered_2026_edited_sheet'||!date(a.asOf)||a.asOf!==p.asOf||!obj(p.schools)||!obj(a.aggregates))return blocked();
  // Existing registered BLOCKED_PENDING_REVIEW state remains locked.
  // REVIEWED_FOR_LV2 is a proposed state, not an existing database policy.
  if(a.publication!=='REVIEWED_FOR_LV2'||typeof digest!=='string'||!/^[a-f0-9]{64}$/.test(digest))return blocked();
  if(!exact(approval,['decision','edition','contentDigest','level','ownerMfaVerified','consentReviewed','smallCellReviewed','differencingReviewed','allowedTypes'])||approval.decision!=='APPROVED'||approval.edition!==edition||approval.contentDigest!==digest||approval.level!==2||approval.ownerMfaVerified!==true||approval.consentReviewed!==true||approval.smallCellReviewed!==true||approval.differencingReviewed!==true||!obj(approval.allowedTypes))return blocked();
  const max=Number(edition.split(':')[2]);
  const scope=a.scope,live=snapshot.eligibleSchoolIds;
  if(!count(max,1,7000)||a.schoolCount!==max||Object.keys(p.schools).length!==max||!Array.isArray(scope)||!Array.isArray(live)||scope.length!==live.length||scope.length>max||!scope.every(idOk)||!live.every(idOk)||new Set(scope).size!==scope.length||new Set(live).size!==live.length)return blocked();
  const scopeSet=new Set(scope);if(live.some(id=>!scopeSet.has(id)))return blocked();
  const counts=Object.create(null);let classified=0;
  for(const id of scope){if(!Object.hasOwn(p.schools,id))return blocked();const row=p.schools[id];if(row?.status==='published'&&typeOk(row.type)){counts[row.type]=(counts[row.type]||0)+1;classified++;}else if(row?.status!=='not_published')return blocked();}
  if(!count(classified,10,max))return blocked();
  const small=Object.keys(counts).filter(t=>counts[t]<10);
  const chosen=Object.keys(approval.allowedTypes);
  if(chosen.length>16||chosen.some(t=>!typeOk(t)||!count(counts[t],10,classified)||scope.length-counts[t]<10))return blocked();
  if(small.length===1&&chosen.length===Object.keys(counts).length-1)return blocked();
  const types=Object.create(null);
  for(const t of chosen){
   const permit=approval.allowedTypes[t],g=a.aggregates[t];
   if(!exact(permit,['satisfaction','retention','features'])||typeof permit.satisfaction!=='boolean'||typeof permit.retention!=='boolean'||!Array.isArray(permit.features)||permit.features.length>12||!obj(g)||g.status!=='published'||g.type!==t||g.year!==2026||g.edition!==edition||g.asOf!==a.asOf||g.schools!==counts[t]||g.classifiedSchools!==classified||!obj(g.metrics)||!Array.isArray(g.questions))return blocked();
   const metric=(key,allowed)=>{
    if(!allowed||!Object.hasOwn(g.metrics,key))return null;
    const m=g.metrics[key];if(!exact(m,['schools','mean','overall'])||!count(m.schools,10,g.schools)||!range(m.mean,1,5)||!range(m.overall,1,5))throw Error('metric');
    return {schools:m.schools,mean:m.mean};
   };
   const features=[],seen=new Set();
   for(const f of permit.features){
    if(!exact(f,['questionId','row','choice'])||typeof f.questionId!=='string'||!/^Q(?:0[1-9]|[1-4]\d)$/.test(f.questionId)||['Q19','Q20','Q31','Q50','Q51'].includes(f.questionId)||!count(f.row,-1,100)||!label(f.choice)||!Object.hasOwn(catalog,f.questionId))return blocked();
    const c=catalog[f.questionId],key=JSON.stringify([f.questionId,f.row,f.choice]);
    if(seen.has(key)||!c||c.kind==='time')return blocked();seen.add(key);
    // Catalog adapter provides an official label per exact question/row and options;
    // never substitute arbitrary source text, research, or raw response labels.
    const entry=c.rows?.[String(f.row)];
    if(!entry||!plain(entry.question)||!Array.isArray(entry.options)||!entry.options.includes(f.choice)||!['school_weighted_choice_rate','school_weighted_selection_rate'].includes(entry.kind))return blocked();
    const matches=g.questions.filter(q=>q?.questionId===f.questionId&&q.row===f.row);
    if(matches.length!==1)return blocked();
    const q=matches[0];if(q.kind!==entry.kind||!count(q.schools,10,g.schools)||!Array.isArray(q.choices))return blocked();
    const matchesChoice=q.choices.filter(x=>x?.label===f.choice);
    if(matchesChoice.length!==1)return blocked();
    const v=matchesChoice[0];if(!range(v.mean,0,100)||!range(v.overall,0,100))return blocked();
    features.push({questionId:f.questionId,row:f.row,question:entry.question,choice:f.choice,kind:entry.kind,schools:q.schools,mean:v.mean,overall:v.overall});
   }
   types[t]={schools:g.schools,satisfaction:metric('Q49_1',permit.satisfaction),retention:metric('Q49_2',permit.retention),features};
  }
  return {status:'ready',level:2,edition,asOf:a.asOf,source:a.source,classifiedSchools:classified,types};
 }catch(_){return blocked();}
}
