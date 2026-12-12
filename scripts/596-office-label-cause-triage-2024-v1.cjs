'use strict';
// Offline aggregate triage only. Never assign an office or authorize a comparison.
function classify2024OfficeEvidence(input){
 if(input?.year!==2024||!Array.isArray(input.pairs)||!Array.isArray(input.missing)||!Number.isSafeInteger(input.same)||input.same<0||!Number.isSafeInteger(input.cohort)||input.cohort<=0)throw Error('INVALID_EVIDENCE');
 const validText=x=>typeof x==='string'&&x.length>0&&x.trim()===x;
 const count=x=>Number.isSafeInteger(x)&&x>0;
 const mergerNames=['순천','목포','여수','나주','광양','완도','장흥','무안','영광','해남','영암','진도','담양','화순','강진','함평','구례','고흥','보성','신안','곡성','장성'];
 const merger=new Map([...mergerNames.map(n=>['전라남도'+n+'교육지원청','전남광주통합특별시'+n+'교육지원청']),...['동부','서부'].map(n=>['광주광역시'+n+'교육지원청','전남광주통합특별시광주'+n+'교육지원청'])]);
 const centerLabels=['창원교육지원청','창원교육지원청(마산센터)','창원교육지원청(진해센터)'];
 const districts=['성산구','마산회원구','마산합포구','진해구','의창구'].map(x=>'경상남도 창원시 '+x);
 const result={same:input.same,merger_label_candidate:0,center_label_candidate:0,changwon_missing_candidate:0,other_mismatch:0,other_missing:0};
 const seen=new Set();
 for(const row of input.pairs){
  if(!Array.isArray(row)||row.length!==3||!validText(row[0])||!validText(row[1])||row[0]===row[1]||!count(row[2]))throw Error('INVALID_PAIR');
  const [old,now,n]=row,k=JSON.stringify([old,now]);if(seen.has(k))throw Error('DUPLICATE_PAIR');seen.add(k);
  if(merger.get(old)===now)result.merger_label_candidate+=n;
  else if(old===centerLabels[0]&&centerLabels.slice(1).includes(now))result.center_label_candidate+=n;
  else result.other_mismatch+=n;
 }
 seen.clear();
 for(const row of input.missing){
  if(!Array.isArray(row)||row.length!==4||!row.slice(0,3).every(validText)||!count(row[3]))throw Error('INVALID_MISSING');
  const [province,region,now,n]=row,k=JSON.stringify([province,region,now]);if(seen.has(k))throw Error('DUPLICATE_MISSING');seen.add(k);
  if(province==='경상남도교육청'&&districts.includes(region)&&centerLabels.includes(now))result.changwon_missing_candidate+=n;
  else result.other_missing+=n;
 }
 if(Object.values(result).reduce((a,b)=>a+b,0)!==input.cohort)throw Error('COHORT_MISMATCH');
 return Object.freeze({...result,source_authenticated:false,identity_verified:false,historical_scope_verified:false,comparison_enabled:false,production_ready:false});
}
module.exports={classify2024OfficeEvidence};
