/* v1.28.01 R4: dormant presentation adapter; no API calls or actual data.
 * Do NOT load or connect until a separately reviewed server-side aggregate response exists.
 * Browser checks are defense in depth only, never authorization. Research uses a separate contract.
 */
export function buildEvidenceView(response,context){
 const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const exact=(v,keys)=>obj(v)&&Object.keys(v).every(k=>keys.includes(k))&&keys.every(k=>Object.hasOwn(v,k));
 const typeOk=t=>typeof t==='string'&&/^[EI][SN][TF][JP]$/.test(t);
 const editionOk=e=>typeof e==='string'&&/^2026:[1-9]\d*:[1-9]\d*$/.test(e);
 const count=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 const number=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
 const plain=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max&&!/[<>\r\n]/.test(v);
 const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 const locked=()=>({status:'locked',cards:{}});
 // Presentation only. The trusted server must enforce session, publication,
 // exact scope, source-cell privacy and withdrawal atomically BEFORE returning data.
 if(context?.level!==2||context?.current!==true||!editionOk(context.edition))return locked();
 if(!exact(response,['status','level','edition','asOf','source','classifiedSchools','types'])||response.status!=='ready'||response.level!==2||response.source!=='registered_2026_edited_sheet'||response.edition!==context.edition||!date(response.asOf)||!obj(response.types))return locked();
 const max=Number(response.edition.split(':')[2]),n=response.classifiedSchools;
 if(!count(max,1,1000000)||!count(n,10,max)||Object.keys(response.types).length>16)return locked();
 const cards={};let total=0;
 for(const [type,row] of Object.entries(response.types)){
  if(!typeOk(type)||!exact(row,['schools','satisfaction','retention','features'])||!count(row.schools,10,n)||!Array.isArray(row.features)||row.features.length>12)return locked();
  total+=row.schools;if(total>n)return locked();
  const formatMetric=m=>m===null?null:exact(m,['mean','schools'])&&count(m.schools,10,row.schools)&&number(m.mean,1,5)?{value:m.mean.toFixed(2)+' / 5',schools:m.schools}:undefined;
  const satisfaction=formatMetric(row.satisfaction),retention=formatMetric(row.retention);
  if(satisfaction===undefined||retention===undefined)return locked();
  const features=[],seen=new Set();
  for(const f of row.features){
   if(!exact(f,['questionId','row','question','choice','kind','schools','mean','overall'])||typeof f.questionId!=='string'||!/^Q(?:0[1-9]|[1-4]\d)$/.test(f.questionId)||['Q19','Q20','Q31','Q50','Q51'].includes(f.questionId)||!count(f.row,-1,100)||!plain(f.question,200)||!plain(f.choice,200)||/^기타(?:$|\s|[:(])/.test(f.choice)||/잘\s*모르|판단.{0,8}어렵|해당\s*없/.test(f.choice)||!['school_weighted_choice_rate','school_weighted_selection_rate'].includes(f.kind)||!count(f.schools,10,row.schools)||!number(f.mean,0,100)||!number(f.overall,0,100))return locked();
   const k=JSON.stringify([f.questionId,f.row,f.choice]);if(seen.has(k))return locked();seen.add(k);
   features.push({question:f.question,choice:f.choice,kind:f.kind==='school_weighted_selection_rate'?'복수선택률':'선택지 비율',schools:f.schools,value:f.mean.toFixed(1)+'%',comparison:f.overall.toFixed(1)+'%'});
  }
  cards[type]={schools:row.schools,share:(row.schools/n*100).toFixed(1)+'%',satisfaction,retention,features};
 }
 return {status:'ready',edition:response.edition,asOf:response.asOf,cards};
}
