'use strict';
// #596 HOLD: triage current ADDRESS/NATIONAL evidence without promoting any
// historical identity, legal geography, school status or comparison permission.
const id=x=>typeof x==='string'&&/^[A-Z0-9]{7}$/.test(x);
const code=x=>typeof x==='string'&&/^S[0-9]{9}$/.test(x);
const label=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=180;
const nullable=x=>x===null||label(x);
const keys=(o,ks)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const categories=['NAME_OR_STATUS_REVIEW','MISSING_PROFILE_LABEL','CHANGWON_CENTER_LABEL','INTEGRATED_GWANGJU_LABEL','NATIONAL_MINISTRY_LABEL','OTHER_LABEL_REVIEW'];
const columns=['school_id','disclosure_code','mapping_rule','profile_name','profile_region','profile_office','directory_name','directory_region','directory_office','establishment','directory_status','closed','suspended'];
function classify(r){
 if(r.profile_name!==r.directory_name||r.directory_status!=='운영'||r.closed!=='N'||r.suspended!=='N')return 'NAME_OR_STATUS_REVIEW';
 if(r.profile_region===null||r.profile_office===null)return 'MISSING_PROFILE_LABEL';
 if(r.mapping_rule==='ADDRESS'&&r.directory_region==='경상남도'&&r.profile_region.startsWith('경상남도 창원시 ')&&r.profile_office==='창원교육지원청'&&['창원교육지원청(마산센터)','창원교육지원청(진해센터)'].includes(r.directory_office))return 'CHANGWON_CENTER_LABEL';
 if(r.mapping_rule==='ADDRESS'&&r.directory_region==='전남광주통합특별시(광주)'&&r.profile_region.startsWith('전남광주통합특별시 ')&&['광산구','남구','동구','북구','서구'].includes(r.profile_region.slice('전남광주통합특별시 '.length))&&r.profile_office===r.directory_office&&['전남광주통합특별시광주동부교육지원청','전남광주통합특별시광주서부교육지원청'].includes(r.directory_office))return 'INTEGRATED_GWANGJU_LABEL';
 if(r.mapping_rule==='NATIONAL'&&r.establishment==='국립'&&r.directory_office==='교육부'&&r.profile_office!=='교육부')return 'NATIONAL_MINISTRY_LABEL';
 return 'OTHER_LABEL_REVIEW';
}
function auditCurrentNonExactProfileEvidence(input,historicalAudit=null){
 if(!keys(input,['year','expected_count','rows'])||!Number.isSafeInteger(input.year)||input.year<2026||!Number.isSafeInteger(input.expected_count)||input.expected_count<1||!Array.isArray(input.rows)||input.rows.length!==input.expected_count)throw Error('INVALID_CURRENT_EVIDENCE_SET');
 if(historicalAudit!==null&&(!historicalAudit.summary||historicalAudit.summary.current_profile_year!==input.year||typeof historicalAudit.lookup!=='function'||typeof historicalAudit.lookupCurrent!=='function'||!historicalAudit.summary.current_by_rule||historicalAudit.summary.comparison_enabled!==false))throw Error('INVALID_HISTORICAL_AUDIT_CONTEXT');
 const by_category=Object.fromEntries(categories.map(k=>[k,0])),by_rule={ADDRESS:0,NATIONAL:0},history_by_category=historicalAudit===null?null:Object.fromEntries(categories.map(k=>[k,0]));
 const ids=new Set(),codes=new Set(),results=new Map();
 let matched=0,absent=0,nameMatch=0,officeMatch=0,missingRegion=0;
 for(const r of input.rows){
  if(!keys(r,columns)||!id(r.school_id)||!code(r.disclosure_code)||!Object.hasOwn(by_rule,r.mapping_rule)||ids.has(r.school_id)||codes.has(r.disclosure_code)||!label(r.profile_name)||!nullable(r.profile_region)||!nullable(r.profile_office)||!label(r.directory_name)||!label(r.directory_region)||!label(r.directory_office)||!label(r.establishment)||!label(r.directory_status)||!['Y','N',null].includes(r.closed)||!['Y','N',null].includes(r.suspended))throw Error('INVALID_CURRENT_EVIDENCE_ROW');
  ids.add(r.school_id);codes.add(r.disclosure_code);
  const category=classify(r);by_category[category]++;by_rule[r.mapping_rule]++;
  if(r.profile_name===r.directory_name)nameMatch++;
  if(r.profile_office===r.directory_office)officeMatch++;
  if(r.profile_region===null)missingRegion++;
  let historical_status='NOT_RECHECKED';
  if(historicalAudit!==null){
   const now=historicalAudit.lookupCurrent(r.disclosure_code);
   if(!now||now.school_id!==r.school_id||now.mapping_rule!==r.mapping_rule)throw Error('CURRENT_HISTORICAL_CONTEXT_MISMATCH');
   const old=historicalAudit.lookup(r.disclosure_code);
   if(old===null){absent++;historical_status='NO_HISTORICAL_CODE_IN_SUPPLIED_AUDIT';}
   else{
    if(old.school_id!==r.school_id||old.current_mapping_rule!==r.mapping_rule||old.comparison_enabled!==false)throw Error('CURRENT_HISTORICAL_CONTEXT_MISMATCH');
    matched++;history_by_category[category]++;historical_status='CODE_MATCH_REQUIRES_HISTORICAL_REVIEW';
   }
  }
  results.set(r.disclosure_code,Object.freeze({school_id:r.school_id,category,historical_status,comparison_enabled:false}));
 }
 if(historicalAudit!==null&&(by_rule.ADDRESS!==historicalAudit.summary.current_by_rule.ADDRESS||by_rule.NATIONAL!==historicalAudit.summary.current_by_rule.NATIONAL||matched!==historicalAudit.summary.matched_by_rule.ADDRESS+historicalAudit.summary.matched_by_rule.NATIONAL))throw Error('INCOMPLETE_CURRENT_HISTORICAL_CONTEXT');
 return Object.freeze({summary:Object.freeze({year:input.year,count:ids.size,by_rule:Object.freeze(by_rule),by_category:Object.freeze(by_category),exact_name_count:nameMatch,exact_office_label_count:officeMatch,missing_profile_region_count:missingRegion,
 historical_code_matches:historicalAudit===null?null:matched,historical_code_absent:historicalAudit===null?null:absent,historical_matches_by_category:history_by_category===null?null:Object.freeze(history_by_category),
 source_authenticated:false,historical_scope_verified:false,legal_boundary_verified:false,comparison_enabled:false,production_ready:false,status:'CURRENT_LABEL_EVIDENCE_ONLY'}),lookup:official=>results.get(official)??null});
}
module.exports={auditCurrentNonExactProfileEvidence};
