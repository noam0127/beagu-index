/* DEV-0747 development directory and preflight; school IDs must be revalidated against authoritative live data server-side before any real submission. */
function normalize(value){return typeof value==='string'?value.normalize('NFKC').trim().toLocaleLowerCase('ko-KR').replace(/\s+/g,''):'';}

export function parseSchoolDirectory(payload){
 if(!payload||payload.schema_version!==2||payload.source!=='public.schools'||!Array.isArray(payload.rows)||!Number.isInteger(payload.count)||payload.count!==payload.rows.length||payload.count<1||payload.count>15000||typeof payload.generated_at!=='string'||!Number.isFinite(Date.parse(payload.generated_at)))throw Error('invalid_directory');
 const seen=new Set(),records=[];
 for(const row of payload.rows){
  if(!Array.isArray(row)||row.length!==5||typeof row[0]!=='string'||!/^[A-Z0-9]{7}$/.test(row[0])||typeof row[1]!=='string'||!row[1].trim()||typeof row[2]!=='string'||!row[2].trim()||row.slice(3).some(v=>v!==null&&typeof v!=='string')||seen.has(row[0]))throw Error('invalid_school_record');
  const [id,name,region,office,establishment]=row;seen.add(id);
  records.push(Object.freeze({id,name,region,office:office??'',establishment:establishment??''}));
 }
 return Object.freeze({generatedAt:payload.generated_at,records:Object.freeze(records)});
}

export function findSchool(directory,id){
 if(typeof id!=='string'||!/^[A-Z0-9]{7}$/.test(id))return null;
 return directory?.records?.find(s=>s.id===id)??null;
}

export function searchSchools(directory,query,region='',limit=20){
 if(typeof query!=='string'||query.length>100||typeof region!=='string'||!Number.isInteger(limit)||limit<1||limit>50)return [];
 const terms=query.trim().split(/\s+/).map(normalize).filter(Boolean);
 if(terms.length===0||terms.join('').length<2)return [];
 const q=terms.join(''), matches=[];
 for(const s of directory?.records??[]){
  if(region&&s.region!==region)continue;
  const name=normalize(s.name),id=normalize(s.id),fields=[name,id,normalize(s.region),normalize(s.office),normalize(s.establishment)];
  const exact=id===q?0:name===q?1:name.startsWith(q)?2:name.includes(q)?3:4;
  if(exact<4||terms.every(t=>fields.some(f=>f.includes(t))))matches.push({s,exact});
 }
 return matches.sort((a,b)=>a.exact-b.exact||a.s.name.localeCompare(b.s.name,'ko')||a.s.region.localeCompare(b.s.region,'ko')||a.s.office.localeCompare(b.s.office,'ko')||a.s.id.localeCompare(b.s.id)).slice(0,limit).map(x=>x.s);
}

export function schoolSelectionState(directory,selectedId){
 if(!directory)return {ok:false,code:'directory_unavailable'};
 if(!selectedId)return {ok:false,code:'school_required'};
 const school=findSchool(directory,selectedId);
 return school?{ok:true,schoolId:school.id,directoryGeneratedAt:directory.generatedAt}:{ok:false,code:'unknown_school'};
}

export function regularSubmissionPreflight({directory,selectedId,answerErrors={},unverifiedCount=50,sourceSettingsVerified=false}={}){
 const state=schoolSelectionState(directory,selectedId);
 const issues=[];
 if(!state.ok)issues.push(state.code);
 if(!answerErrors||typeof answerErrors!=='object'||Array.isArray(answerErrors)||Object.keys(answerErrors).length)issues.push('invalid_answer_format');
 if(sourceSettingsVerified!==true||unverifiedCount!==0)issues.push('source_settings_unverified');
 // Development-only. This result can never authorize a real submission.
 issues.push('preview_only');
 return {canSubmit:false,schoolValidated:state.ok,issues};
}
