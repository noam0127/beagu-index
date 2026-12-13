import {featureVector,domainCodes} from '../lib/school-worldcup-integrated-types-v1.mjs';
let checks=0;const ok=(v,m)=>{if(!v)throw Error(m);checks++};
const v=featureVector("공개수업, 공개수업, 다문화 학생, 학년 배정, 휴게실 부족");ok(v.state==="matched","matched");ok(Math.abs(v.v.reduce((a,b)=>a+b,0)-1)<1e-9,"normalized");ok(v.ids.length===new Set(v.ids).size,"distinct codes");ok(featureVector("없음").state==="nonanswer","nonanswer");ok(featureVector("").state==="blank","blank");ok(featureVector("다문화 학생").state==="matched","residual across all comments");ok(featureVector("알쏭달쏭").state==="unmatched","unknown");ok(Object.values(domainCodes).flat().length===133,"133");
console.log("PASS",checks);
