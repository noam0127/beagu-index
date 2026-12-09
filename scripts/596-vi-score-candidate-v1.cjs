'use strict';
// Offline, synthetic-only rehearsal. No raw responses, DB client, route, or release authorization.
// Source definitions checked against verified 2026 catalog on 2026-12-10; actual stored
// release precision/format and approval policy remain unverified (eligible row count zero).
const {buildProtectedViScoreRehearsal}=require('./596-protected-domain-candidate-v1.cjs');
const definitionVersion='2026 수정5 VI13 v1.2; Forms 원문 대조 2026-10-30';
const qids=Object.freeze(Array.from({length:13},(_,i)=>'Q'+String(i+1).padStart(2,'0')));
const reverse=new Set(['Q02','Q03','Q04','Q05','Q08']);
const mapping=q=>q==='Q12'?[100,100,50,0,null]:q==='Q13'?[100,100,25,0,null]:reverse.has(q)?[100,75,50,25,0,null]:[0,25,50,75,100,null];
function definition(q){
 if(!qids.includes(q))throw Error('UNSUPPORTED_VI_DEFINITION');
 return {survey_year:2026,question_id:q,version:definitionVersion,unit:'점',direction:q==='Q12'||q==='Q13'?'범주형 환산':reverse.has(q)?'역방향':'정방향',option_scores:mapping(q),minimum:0,maximum:100,required_level:1};
}
const keys=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
function validateMeta(meta,manifest){
 if(!keys(meta,['definition','as_of','release_version','source_kind','score_basis'])||!date(meta.as_of)||meta.as_of<'2026-10-30'||meta.release_version!==manifest.edition||meta.source_kind!=='SYNTHETIC_APPROVED_SCORE_FIXTURE'||meta.score_basis!=='SCHOOL_VALID_SCORED_RESPONSES_MEAN')throw Error('INVALID_VI_METADATA');
 const q=manifest.metric?.slice(9),d=definition(q);
 if(!keys(meta.definition,Object.keys(d))||Object.keys(d).some(k=>JSON.stringify(meta.definition[k])!==JSON.stringify(d[k])))throw Error('VI_DEFINITION_MISMATCH');
 return {definition:d,as_of:meta.as_of,release_version:meta.release_version,source_kind:meta.source_kind,score_basis:meta.score_basis};
}
function buildViCandidate({manifest,values,metadata,review}){
 if(manifest?.year!==2026||typeof manifest.metric!=='string'||!/^vi_score:Q(0[1-9]|1[0-3])$/.test(manifest.metric))throw Error('UNSUPPORTED_VI_PLAN');
 if(!keys(review,['manifest','values','metadata']))throw Error('VI_REVIEW_REQUIRED');
 const m=validateMeta(metadata,manifest),rm=validateMeta(review.metadata,review.manifest);
 if(JSON.stringify(m)!==JSON.stringify(rm))throw Error('VI_REVIEW_MISMATCH');
 const core=buildProtectedViScoreRehearsal({manifest,values,review:{manifest:review.manifest,values:review.values}});
 // Canonical normalized tenths are a fixture format only; the production format is not established.
 return Object.freeze({list(scope){return {...core.list(scope),source_kind:m.source_kind,definition:definition(m.definition.question_id),as_of:m.as_of,score_basis:m.score_basis,denominator:'VALID_SCHOOLS_NOT_RESPONDENTS',production_ready:false};}});
}
module.exports={buildViCandidate,definition,qids};
