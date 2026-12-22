import fs from 'node:fs';
import {auditBranchCampus} from '../scripts/audit-official-branch-campus-review.mjs';
function checks(l,g,d){let n=0;const ok=(v,m)=>{if(!v)throw Error(m);n++};const reject=(f,m)=>{let b=false;try{f()}catch{b=true}ok(b,m)};
 const a=auditBranchCampus(l,g,d);ok(a.total===27,"count");ok(a.uniqueNameCandidates===27,"candidate count");ok(a.reviewed===7,"source rows");ok(a.conflicts===1,"conflict");ok(a.pausedLabels===5,"paused");ok(a.confirmedParents===0&&a.merged===0&&a.reportEligible===0,"no promotion");
 const x=l.rows.find(x=>x.schoolCode==="8712017");ok(x.parentNameCandidates.join()==="8712016","same office disambiguation");const m=l.rows.find(x=>x.schoolCode==="9299125");ok(m.review.status==="소속 표기 불일치"&&m.verifiedParentCode===null,"mara conflict");
 const change=(code,patch)=>({...l,rows:l.rows.map(x=>x.schoolCode===code?{...x,...patch}:x)});
 reject(()=>auditBranchCampus(change(x.schoolCode,{parentNameCandidates:["8572013"]}),g,d),"wrong office");
 reject(()=>auditBranchCampus(change(m.schoolCode,{verifiedParentCode:m.parentNameCandidates[0]}),g,d),"unverified parent");
 reject(()=>auditBranchCampus(change(m.schoolCode,{aggregation:"merged"}),g,d),"merge");
 reject(()=>auditBranchCampus(change(m.schoolCode,{observation:0}),g,d),"zero");
 reject(()=>auditBranchCampus(change(m.schoolCode,{reportEligible:true}),g,d),"publication");
 reject(()=>auditBranchCampus(change(m.schoolCode,{review:{...m.review,refs:["missing"]}}),g,d),"source");
 reject(()=>auditBranchCampus({...l,rows:l.rows.slice(1)},g,d),"omission");
 reject(()=>auditBranchCampus({...l,rows:[...l.rows.slice(1),l.rows[1]]},g,d),"duplicate");
 return n;
}
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));console.log('branch campus review: '+checks(read('docs/research/official-branch-campus-review-20261212.json'),read('docs/research/official-snapshot-gap-review-20261212.json'),read('data/public-compare-school-directory-v1.json'))+' cases passed');
