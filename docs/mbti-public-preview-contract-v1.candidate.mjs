/* DEV-0723 R2, non-runtime review candidate. No server adapter or grant is enabled. */
function isId(v){return typeof v==='string'&&/^[A-Z0-9]{7}$/.test(v)}
function isType(v){return typeof v==='string'&&/^[EI][SN][TF][JP]$/.test(v)}
function plain(v){return v!==null&&typeof v==='object'&&!Array.isArray(v)}
function keys(v,list){return plain(v)&&Object.keys(v).length===list.length&&list.every(k=>Object.hasOwn(v,k))}
export function parsePreviewRequest(input){
 if(!keys(input,['action','query'])||input.action!=='preview'||typeof input.query!=='string'||input.query.length>60||/[\u0000-\u001f\u007f]/.test(input.query))return null;
 const query=input.query.normalize('NFKC').trim().replace(/\s+/g,' ');
 if(query.replace(/\s/g,'').length<2||query.length>60)return null;
 return {query};
}

export function projectApprovedPreview(source){
 // The source adapter must be an atomic, authoritative search bound to current edition and hold/revocation rules.
 // Missing or unverified information MUST NOT become 'unregistered'.
 if(!plain(source)||source.current!==true||!Array.isArray(source.rows)||source.rows.length>12)return null;
 const seen=new Set(),rows=[];
 for(const row of source.rows){
  if(!plain(row)||!isId(row.schoolId)||seen.has(row.schoolId))return null;
  seen.add(row.schoolId);
  let state='unavailable',type=null;
  if(row.current===true&&row.previewApproved===true&&row.revoked===false&&row.held===false){
   if(row.state==='published'&&isType(row.type)&&row.source==='registered_2026_edited_sheet'){state='published';type=row.type}
   else if(row.state==='unregistered'&&row.source==='verified_missing_review'&&row.missingVerified===true){state='unregistered'}
  }else if(row.current===true&&row.publicHoldStatusApproved===true&&row.state==='withheld'){state='withheld'}
  rows.push({schoolId:row.schoolId,state,type});
 }
 return {status:'ready',contract:'mbti-preview/v1',rows};
}

export async function handlePublicPreview({body,admit,lookup}={}){
 const input=parsePreviewRequest(body);
 if(!input)return {httpStatus:400,body:{status:'invalid_request'}};
 // admit is supplied by the server runtime, not by client inputs. No default permit.
 if(typeof admit!=='function'||typeof lookup!=='function')return {httpStatus:503,body:{status:'unavailable'}};
 try{
  if(await admit()!==true)return {httpStatus:429,body:{status:'retry_later'}};
  const safe=projectApprovedPreview(await lookup({query:input.query,limit:12}));
  return safe?{httpStatus:200,body:safe}:{httpStatus:503,body:{status:'unavailable'}};
 }catch{return {httpStatus:503,body:{status:'unavailable'}}}
}
