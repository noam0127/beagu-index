// Read-only, authenticated admin diagnostic. Existing tables/RPC only.
const idOK=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
const stamp=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))?x:null;
export function summarizeOpenCourtStatus({vi13,editionRows,questionCount,questionAt,qaCount,qaAt,enabled,scopeConfigured,now=Date.now()}){
 const auto=Array.isArray(vi13)&&Array.isArray(vi13[0])&&vi13[0][0]==='VI13_SYNC_V1'&&Array.isArray(vi13[1])?vi13.slice(2):null;
 const ids=auto?new Set(auto.map(r=>String(r?.[0]??'')).filter(idOK)):null;
 const validAuto=ids&&ids.size===auto.length&&Number(vi13[0][2])===ids.size;
 const edited=Array.isArray(editionRows)?new Map(editionRows.filter(r=>idOK(r?.school_id)).map(r=>[r.school_id,r])):null;
 const validEdition=edited&&edited.size===editionRows.length;
 const both=validAuto&&validEdition?[...ids].filter(id=>edited.has(id)).length:null;
 const editionAt=validEdition?[...edited.values()].map(r=>stamp(r.reviewed_at)||stamp(r.imported_at)).filter(Boolean).sort().at(-1)||null:null;
 const vi13At=validAuto?stamp(vi13[0][1]):null;
 const count=x=>Number.isSafeInteger(x)&&x>=0?x:null;
 const lag=(x,ms)=>x===null||now-Date.parse(x)>ms;
 const reasons=[];
 if(enabled!==true)reasons.push('AUTO_DISABLED');
 if(scopeConfigured!==true)reasons.push('SCOPE_CONFIG_MISSING');
 if(!validAuto)reasons.push('VI13_UNAVAILABLE');
 else if(lag(vi13At,2*3600000))reasons.push('VI13_DELAYED');
 if(questionCount===null||lag(stamp(questionAt),2*3600000))reasons.push('QUESTION_SOURCE_DELAYED');
 if(!validEdition)reasons.push('EDITION_UNAVAILABLE');
 if(both!==null&&ids.size>both)reasons.push('EDITION_NOT_SYNCED');
 return {version:2,checkedAt:new Date(now).toISOString(),automaticEnabled:enabled===true,scopeConfigured:scopeConfigured===true,
  collected:validAuto?ids.size:null,registered:validEdition?edited.size:null,automatic:validEdition?[...edited.values()].filter(r=>r.reviewed_by==='AUTO:PUBLICATION_POLICY_V2').length:null,
  overlap:both,autoOnly:both===null?null:ids.size-both,editionOnly:both===null?null:edited.size-both,
  coverage:both===null||ids.size===0?null:Math.round(10000*both/ids.size)/100,
  vi13At,editionAt,questionCount:count(questionCount),questionAt:stamp(questionAt),qaCount:count(qaCount),qaAt:stamp(qaAt),reasons};
}
export async function readOpenCourtStatus(db,{enabled,scopeConfigured,now=Date.now()}){
 // Read counts/IDs only; never return raw responses, source cell values or credentials.
 const editionRows=[];
 let editionOK=true;
 for(let i=0;i<7000;i+=500){
  const {data,error}=await db.from('beagu_edited_school_rows').select('school_id,reviewed_by,reviewed_at,imported_at').eq('survey_year',2026).eq('source_tab','2026 최종 편집본').eq('release_status','APPROVED').order('source_row').range(i,i+499);
  if(error||!Array.isArray(data)){editionOK=false;break;}
  editionRows.push(...data);if(data.length<500)break;
  if(i===6500)editionOK=false;
 }
 const [v,q,qa]=await Promise.all([
  db.rpc('beagu_2026_vi13_sheet_read_v1'),
  db.from('beagu_2026_results_snapshot').select('source_snapshot_at',{count:'exact'}).order('source_snapshot_at',{ascending:false}).limit(1),
  db.from('beagu_2026_qa_ingest_staging').select('updated_at',{count:'exact'}).eq('survey_year',2026).order('updated_at',{ascending:false}).limit(1)
 ]);
 return summarizeOpenCourtStatus({vi13:v.error?null:v.data,editionRows:editionOK?editionRows:null,questionCount:q.error?null:q.count,questionAt:q.error?null:q.data?.[0]?.source_snapshot_at,qaCount:qa.error?null:qa.count,qaAt:qa.error?null:qa.data?.[0]?.updated_at,enabled,scopeConfigured,now});
}
