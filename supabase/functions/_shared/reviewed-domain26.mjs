// Narrow projection for the authenticated school detail route only.
// R4 values are approved by the owner after review; the school detail shows them
// without the 24-hour post-approval delay (same direction as #940).
import {buildDomainComparison} from './domain-rank-v1.mjs';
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

function approvedItem(row){
 if(!keys.includes(row?.key)||row.access_level!==1||row.status!=='APPROVED'||
    typeof row.value!=='string'||
    !/^(100[.]0|[0-9]{1,2}[.][0-9])$/.test(row.value))return false;
 const [label,meaning,topic,items,scale]=definitions[row.key],s=row.scoring;
 return row.label===label&&row.meaning===meaning&&row.topic===topic&&
  row.direction==='높을수록 해당 항목의 교사 부담 증가'&&s?.formula===formula&&s.weights==='equal_block'&&
  s.require_all===true&&s.release_version===version&&/^[0-9a-f]{64}$/.test(s.matrix_sha256)&&
  same(s.items,items)&&same(s.scale,scale)&&same(s.q22_rows,row.key==='D26R4_03'?[2,3]:[])&&
  same(s.blocks,row.key==='D26R4_04'?[[21],[23,24],[38]]:items.map(i=>[Number(i.slice(1))]));
}
export async function readDomains26(admin,id,level,digest){
 if(![1,2].includes(level)||!/^[A-Z0-9]{7}$/.test(id)||!/^[a-f0-9]{64}$/.test(digest))return null;
 const {data,error}=await admin.rpc('beagu_domain50_member_read',{p_school:id,p_level:level,p_token_hash:digest});
 if(error||data?.year!==2026||data.school!==id||data.level!==level||data.edition!==version||data.formula!==formula||
    !Array.isArray(data.items)||data.items.length>8||new Set(data.items.map(i=>i?.key)).size!==data.items.length)return null;
 const checked=data.items.filter(approvedItem);
 if(!checked.length||new Set(checked.map(i=>i.scoring.matrix_sha256)).size!==1)return null;
 // No unreviewed comparisons, evidence, sample counts or other input fields.
 const items=checked.map(r=>({key:r.key,value:Number(r.value),status:'APPROVED'}));
 // Server-held five-band percentile for each approved score. Optional: when the
 // rank read fails the absolute score is still returned with no comparison.
 const ranked=await Promise.resolve(admin.rpc('beagu_domain2026_rank_read_v1',{p_school_id:id})).catch(()=>null);
 const rankItems=ranked?.data?.school_id===id&&ranked?.data?.items&&typeof ranked.data.items==='object'&&!Array.isArray(ranked.data.items)?ranked.data.items:null;
 if(rankItems){
  for(const item of items){
   const label=definitions[item.key]?.[0],rank=rankItems[item.key];
   if(!label||!rank)continue;
   // 2-1(2026-12-24 석담님 결정): 2026 분야별 지수 등급 비교는 Lv.1부터 연다(점수 access_level=1과 같음).
   const comparison=buildDomainComparison({year:2026,edition:formula,school:id,label,value:item.value,level:1,sizeYear:2026,rank});
   if(comparison)item.comparison=comparison;
  }
 }
 return {year:2026,school_id:id,access_level:1,formula,status:'APPROVED',items};
}
