// Server-only. Never derive a score from responses or accept a browser-supplied metric.
import {reviewedComparison} from './reviewed-domain-rank.mjs';
import {releaseMetrics} from './release-policy.mjs';
const formula='2026-DOMAIN-Q50-BURDEN-R4';
const version='2026:3847:1188';
const up=[0,25,50,75,100,null],down=[100,75,50,25,0,null];
const definitions={
 D26R4_01:['교직관행','기존 관행을 따르라는 압력','교육활동',['Q05'],[up]],
 D26R4_02:['교직원 문화','참여·발언·비공식 업무 압력','조직문화',['Q01','Q04','Q13'],[down,up,[0,0,75,100,null,null]]],
 D26R4_03:['복무관행','휴가 사용과 근무 배정의 제약','복무',['Q02','Q03','Q12','Q22'],[up,up,[0,0,50,100,null,null],down]],
 D26R4_04:['업무부하','근무 외 연락·담임 업무·휴식 제약','업무',['Q21','Q23','Q24','Q38'],[up,[0,100/3,200/3,100,null,null],[0,100/3,200/3,100,null,null],[0,100,0,100,null,null]]],
 D26R4_05:['조직운영','업무 배정의 불공정과 이의 제기 제약','조직문화',['Q06','Q07','Q08','Q09'],[down,down,up,down]],
 D26R4_06:['체험학습 관행','횟수·숙박체험·수련활동 부담','교육활동',['Q34','Q35'],[[0,100/3,200/3,100,null,null],[7,8,9,10,11]]],
 D26R4_07:['학교환경','시설 부족과 급식 부담','시설',['Q39','Q40','Q41','Q42'],[[0,50,100,100,null,null],[100,0,null],[0,0,100,null],[0,0,100,100,null]]],
 D26R4_08:['학생·학부모 문화','민원·학생지도 시 공동 지원 부족','교육활동',['Q10','Q11'],[down,down]]
};
const keys=Object.keys(definitions);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function definitionOK(d){
 const k=d.question_id,s=d.scoring;
 if(!keys.includes(k)||!s||s.formula!==formula||d.source_ref!==formula)return false;
 const [label,focus,,items,scale]=definitions[k];
 return d.survey_year===2026&&d.verified===true&&!!d.verification_evidence?.trim()&&
  d.unit==='점'&&d.minimum===0&&d.maximum===100&&d.label===label&&d.meaning===focus&&
  d.direction==='높을수록 해당 항목의 교사 부담 증가'&&s.weights==='equal_block'&&same(s.blocks,k==='D26R4_04'?[[21],[23,24],[38]]:items.map(i=>[Number(i.slice(1))]))&&s.require_all===true&&
  s.release_version===version&&/^[0-9a-f]{64}$/.test(s.matrix_sha256)&&
  same(s.items,items)&&same(s.scale,scale)&&same(s.q22_rows,k==='D26R4_03'?[2,3]:[]);
}
export function approved26(records,catalog,id){
 const verified=catalog.filter(definitionOK);
 const defs=new Map(verified.map(d=>[d.question_id,d]));
 if(defs.size!==verified.length||new Set(verified.map(d=>d.scoring.matrix_sha256)).size!==1)return [];
 const rows=records.filter(r=>{
  const d=defs.get(r.question_id);
  return d&&r.school_id===id&&r.survey_year===2026&&r.release_version===version&&
   r.source_ref===formula+':'+d.scoring.matrix_sha256&&r.label===d.label&&r.topic===definitions[r.question_id][2]&&
   Number.isSafeInteger(r.teacher_count)&&r.teacher_count>=10&&Number.isSafeInteger(r.n_valid)&&r.n_valid>=1&&
   r.quality_status==='REVIEWED'&&r.approval_evidence?.trim()&&r.approved_by?.trim();
 });
 if(new Set(rows.map(r=>r.question_id)).size!==rows.length)return [];
 // Use the existing review, access and 24-hour delay. Emit no input cells or denominators.
 return releaseMetrics(rows,verified,2,false).map(m=>({key:m.key,value:m.value,status:'APPROVED'}));
}

export async function readDomains26(admin,id,level,scope,finalRow,visible){
 if(level!==2||scope!=='latest'||!finalRow||!visible||!/^[A-Z0-9]{7}$/.test(id))return null;
 const rows=await admin.from('beagu_release_metrics_v2')
   .select('school_id,survey_year,question_id,label,access_level,source_ref,value,topic,n_valid,teacher_count,quality_status,release_version,approval_status,privacy_status,identity_reviewed,question_reviewed,small_cell_reviewed,differencing_reviewed,approved_at,approved_by,approval_evidence')
   .eq('school_id',id).eq('survey_year',2026).eq('access_level',2).eq('release_version',version)
   .eq('approval_status','APPROVED').in('question_id',keys);
 if(rows.error||!rows.data?.length)return null;
 const [catalog,extent]=await Promise.all([
   admin.from('beagu_metric_catalog').select('*').eq('survey_year',2026).eq('verified',true).in('question_id',keys),
   admin.from('beagu_edited_school_rows').select('source_row',{count:'exact'}).eq('survey_year',2026)
     .eq('source_tab','2026 최종 편집본').eq('release_status','APPROVED').order('source_row',{ascending:true}).limit(1)
 ]);
 if(catalog.error||extent.error||extent.count!==1188||extent.data?.[0]?.source_row!==3847)return null;
 const items=approved26(rows.data,catalog.data||[],id);
 if(!items.length)return null;
 const current=await admin.rpc('beagu_2026_edited_read_v1',{p_ids:[id],p_level:2});
 if(current.error||current.data?.active!==true||JSON.stringify(current.data.schools?.[id])!==JSON.stringify(finalRow))return null;
 // The live protected snapshot must include its own review for each comparison.
 // When only the approved absolute score exists, the other columns remain blank.
 for(const item of items){
  const c=reviewedComparison(finalRow.domainComparisons?.[item.key],2026,id,definitions[item.key][0],item.value);
  if(c)item.comparison=c;
 }
 return {year:2026,school_id:id,access_level:2,formula,status:'APPROVED',items};
}
