import fs from 'node:fs';
import {verifyGapReview} from '../scripts/audit-official-snapshot-gap-review.mjs';
function testGapReview(l,d,b){
 let n=0;const check=(v,m)=>{if(!v)throw Error(m);n++};const reject=(f,m)=>{let bad=false;try{f()}catch{bad=true}check(bad,m)};
 const result=verifyGapReview(l,d,b);check(result.total===58,"total");check(result.reviewed===6&&result.pending===52,"review");check(result.closure===3&&result.opening===2&&result.context===1,"kind");
 const i=l.rows.findIndex(x=>x.review!==null), mutate=x=>({...l,rows:l.rows.map((v,j)=>i===j?{...v,...x}:v)});
 reject(()=>verifyGapReview(mutate({schoolCode:"9999999"}),d,b),"unknown");
 reject(()=>verifyGapReview(mutate({schoolName:"다른 학교"}),d,b),"name mismatch");
 reject(()=>verifyGapReview(mutate({schoolIdentityVerified:true}),d,b),"unverified identity");
 reject(()=>verifyGapReview(mutate({missingReasonConfirmed:true}),d,b),"reason");
 reject(()=>verifyGapReview(mutate({reportEligible:true}),d,b),"publish");
 reject(()=>verifyGapReview(mutate({observation:0}),d,b),"zero");
 reject(()=>verifyGapReview({...l,rows:l.rows.slice(1)},d,b),"missing");
 reject(()=>verifyGapReview({...l,rows:[...l.rows.slice(1),l.rows[1]]},d,b),"duplicate");
 reject(()=>verifyGapReview(mutate({review:{...l.rows[i].review,refs:["UNKNOWN"]}}),d,b),"source");
 reject(()=>verifyGapReview(mutate({review:{...l.rows[i].review,eventDate:"2026-02-30",kind:"new-opening-candidate"}}),d,b),"bad date");
 reject(()=>verifyGapReview(mutate({review:{...l.rows[i].review,kind:"confirmed-closure"}}),d,b),"claim");
 return n;
}
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));console.log('gap review: '+testGapReview(read('docs/research/official-snapshot-gap-review-20261212.json'),read('data/public-compare-school-directory-v1.json'),read('data/public-school-basics-2026-v1.json'))+' cases passed');
