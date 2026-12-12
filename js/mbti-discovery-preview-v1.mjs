/* DEV-0723 R2: validate the minimal public response; no client authorization. */
function isId(v){return typeof v==='string'&&/^[A-Z0-9]{7}$/.test(v)}
function isType(v){return typeof v==='string'&&/^[EI][SN][TF][JP]$/.test(v)}
function plain(v){return v!==null&&typeof v==='object'&&!Array.isArray(v)}
function keys(v,list){return plain(v)&&Object.keys(v).length===list.length&&list.every(k=>Object.hasOwn(v,k))}
export function parsePublicPreview(body,ids){
 const result=new Map();
 if(!keys(body,['status','contract','rows'])||body.status!=='ready'||body.contract!=='mbti-preview/v1'||!Array.isArray(body.rows)||body.rows.length>12)return null;
 const wanted=new Set(ids),seen=new Set();
 for(const r of body.rows){
  if(!keys(r,['schoolId','state','type'])||!isId(r.schoolId)||seen.has(r.schoolId)||!['published','unregistered','withheld','unavailable'].includes(r.state)||(r.state==='published'?!isType(r.type):r.type!==null))return null;
  seen.add(r.schoolId);if(wanted.has(r.schoolId))result.set(r.schoolId,{state:r.state,type:r.type});
 }
 return result;
}

export function questionnaireItems(catalog){
 const result=[];
 for(const key of ['Q14','Q15','Q16','Q17']){
  const q=catalog?.[key];if(!q||q.kind!=='choice'||typeof q.question!=='string'||!q.question.trim()||typeof q.description!=='string'||!q.description.trim()||!Array.isArray(q.options)||q.options.length!==6||!q.options.every(x=>typeof x==='string'&&x.trim())||new Set(q.options).size!==6)return null;
  result.push({key,question:q.question,description:q.description,options:[...q.options]});
 }
 return result;
}
