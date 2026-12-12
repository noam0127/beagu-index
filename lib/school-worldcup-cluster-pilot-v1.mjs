// Research-only exploratory clustering, with aggregate diagnostics only.
// Not a validated scale, final cluster model, school ranking or approved catalog.
import {province,schoolTuple} from "./school-worldcup-school-identity-v1.mjs";
import {parseSurveyOffice} from "./school-worldcup-school-profile-audit-v1.mjs";
const regions=["경기","서울","부산","경남","인천","경북","대구","충남","전남권(구 전라남도)","전북","충북","강원","대전","광주권(구 광주광역시)","울산","제주","세종","재외한국학교","기타·지역 분류 어려움"];
const header=["B01. 학교가 있는 지역을 선택해 주세요.",...regions.map(x=>"B02. 학교의 관할 교육지원청을 선택해 주세요. ("+x+")"),"B03. 학교의 공식 명칭을 입력해 주세요.","B04. 학교 유형을 선택해 주세요.","B05. 다른 시도교육청 소속 학교에서 근무한 경험이 있습니까?","Q01. 교직원 친목·체육·회식에 참여하지 않겠다는 선택이 자연스럽게 받아들여진다.","Q02. 연가·조퇴를 사용할 때 관리자에게 직접 찾아가 보고해야 한다.","Q03. 병가 사용 시 정해진 복무 절차 외의 허락을 받거나 사용 자제를 요구받는다.","Q04. 관리자나 다수와 다른 의견을 말하면 불이익이나 관계상의 압박이 걱정된다.","Q05. 수업·평가·학급 운영에서 전문적 판단보다 기존 관행을 따르도록 요구받는다.","Q06. 업무·보직 배정 기준이 구성원에게 공유되어 있다.","Q07. 업무·보직 배정 기준이 사람에 따라 달라지지 않고 일관되게 적용된다.","Q08. 신규·전입·저연차라는 이유만으로 특정 업무(학년·교과 교육과정 계획 포함)를 우선 맡긴다.","Q09. 업무 배정이나 학교 운영 결정에 이의를 제기하면 조정·재검토를 받을 수 있다.","Q10. 심각한 학부모 민원·갈등이 생기면 관리자 등 학교 차원에서 함께 대응한다.","Q11. 교사 혼자 감당하기 어려운 학생지도 문제가 생기면 관리자 등이 함께 대응한다."];
const norm=x=>String(x??"").normalize("NFC").trim().replace(/\s+/gu," ");
const region=x=>x===regions[8]?"전남":x===regions[13]?"광주":province(x);
const ordinal=new Map([["① 전혀 그렇지 않다",0],["② 그렇지 않다",.25],["③ 보통이다",.5],["④ 그렇다",.75],["⑤ 매우 그렇다",1]]);
const reverse=new Set([1,2,3,4,7]);
const domains=[[0,3,4],[1,2],[5,6,7,8],[9,10]];
function score(i,v){const x=ordinal.get(norm(v));return x===undefined?null:reverse.has(i)?1-x:x}
const dist2=(a,b)=>a.reduce((s,x,i)=>s+(x-b[i])**2,0);
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
function rng(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
function shuffled(n,random){const a=Array.from({length:n},(_,i)=>i);for(let i=n-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function nearest(x,centers){let best=0,d=Infinity;for(let i=0;i<centers.length;i++){const e=dist2(x,centers[i]);if(e<d){d=e;best=i}}return best}
function fit(xs,k,seed){
 const random=rng(seed),n=xs.length,d=xs[0].length;
 const centers=[xs[Math.floor(random()*n)].slice()];const costs=Array(n).fill(Infinity);
 while(centers.length<k){let total=0;const last=centers.at(-1);for(let i=0;i<n;i++){costs[i]=Math.min(costs[i],dist2(xs[i],last));total+=costs[i]}if(total<=0)return null;let t=random()*total,chosen=-1;for(let i=0;i<n;i++){if(costs[i]<=0)continue;t-=costs[i];if(t<=0){chosen=i;break}}if(chosen<0)chosen=costs.findLastIndex(x=>x>0);centers.push(xs[chosen].slice())}
 let prev=null;
 for(let it=0;it<60;it++){
  const labels=xs.map(x=>nearest(x,centers)),size=Array(k).fill(0),sums=Array.from({length:k},()=>Array(d).fill(0));
  for(let i=0;i<n;i++){const c=labels[i];size[c]++;for(let j=0;j<d;j++)sums[c][j]+=xs[i][j]}
  if(size.some(x=>x===0))return null;
  if(prev&&labels.every((v,i)=>v===prev[i]))return centers;
  for(let c=0;c<k;c++)centers[c]=sums[c].map(v=>v/size[c]);
  prev=labels;
 }
 return null;
}
const pairs=n=>n*(n-1)/2;
function adjustedRand(a,b){
 if(a.length!==b.length||a.length<2)throw Error("INVALID_LABELS");
 const rows=new Map(),cols=new Map(),cells=new Map();
 for(let i=0;i<a.length;i++){rows.set(a[i],(rows.get(a[i])??0)+1);cols.set(b[i],(cols.get(b[i])??0)+1);const k=a[i]+":"+b[i];cells.set(k,(cells.get(k)??0)+1)}
 const sum=m=>[...m.values()].reduce((s,x)=>s+pairs(x),0);
 const total=pairs(a.length),ra=sum(rows),cb=sum(cols),expected=ra*cb/total,denom=(ra+cb)/2-expected;
 return denom===0?(sum(cells)===ra&&ra===cb?1:0):(sum(cells)-expected)/denom;
}
function silhouette(xs,labels,k){
 const sizes=Array(k).fill(0);labels.forEach(c=>sizes[c]++);
 if(sizes.some(x=>!x))return null;
 let total=0;
 for(let i=0;i<xs.length;i++){
  const own=labels[i];if(sizes[own]<2)continue;
  const sums=Array(k).fill(0);
  for(let j=0;j<xs.length;j++)if(i!==j)sums[labels[j]]+=Math.sqrt(dist2(xs[i],xs[j]));
  const a=sums[own]/(sizes[own]-1);
  let b=Infinity;for(let c=0;c<k;c++)if(c!==own)b=Math.min(b,sums[c]/sizes[c]);
  total+=Math.max(a,b)>0?(b-a)/Math.max(a,b):0;
 }
 return total/xs.length;
}
function diagnostics(xs,ks){
 if(!Array.isArray(xs)||!xs.length||!Array.isArray(ks)||new Set(ks).size!==ks.length||ks.some(k=>!Number.isSafeInteger(k)||k<2||k>64)||xs.length>10000||xs.some(x=>!Array.isArray(x)||x.length!==xs[0]?.length||x.length<4||x.length>10||x.some(v=>!Number.isFinite(v)||v<0||v>1)))throw Error("INVALID_PILOT_DATA");
 const distinct=new Set(xs.map(x=>JSON.stringify(x))).size;
 return ks.map(k=>{
  if(xs.length<k*2||distinct<k)return Object.freeze({k,status:"insufficient_profiles"});
  const seeds=[11,37,71,101],full=[];
  for(const seed of seeds){const c=fit(xs,k,seed);if(!c)continue;const labels=xs.map(x=>nearest(x,c)),sse=xs.reduce((s,x,i)=>s+dist2(x,c[labels[i]]),0);full.push({c,labels,sse})}
  if(!full.length)return Object.freeze({k,status:"no_converged_fit"});
  full.sort((a,b)=>a.sse-b.sse);const best=full[0],sizes=Array(k).fill(0);best.labels.forEach(c=>sizes[c]++);
  const seedAri=full.slice(1).map(f=>adjustedRand(best.labels,f.labels)),resample=[];
  for(const seed of [211,307,401,503]){
   const ids=shuffled(xs.length,rng(seed)).slice(0,Math.floor(xs.length*.8));
   if(ids.length<k*2)continue;
   const c=fit(ids.map(i=>xs[i]),k,seed);if(c)resample.push(adjustedRand(best.labels,xs.map(x=>nearest(x,c))));
  }
  return Object.freeze({k,status:"exploratory",convergedFullFits:full.length,convergedSubsamples:resample.length,silhouette:silhouette(xs,best.labels,k),seedARI:mean(seedAri),subsampleARI:mean(resample),minSize:Math.min(...sizes),maxSize:Math.max(...sizes),clustersBelow5:sizes.filter(n=>n<5).length,clustersBelow10:sizes.filter(n=>n<10).length});
 });
}
function runClusterPilot({index,table,ks=[4,8,16,32,64]}){
 if(typeof index?.currentTupleStatus!=="function"||!Array.isArray(table?.rows)||!Array.isArray(table?.header)||JSON.stringify(table.header.map(norm))!==JSON.stringify(header))throw Error("UNVERIFIED_PILOT_HEADER");
 const groups=new Map();let candidateRows=0,heldRows=0,missingCells=0;
 for(const row of table.rows){
  if(!Array.isArray(row)||row.length>34)throw Error("INVALID_PILOT_ROW");
  const p=region(norm(row[0])),n=norm(row[20]),type=norm(row[21]);
  const branches=regions.map((_,i)=>norm(row[i+1])).map((v,i)=>v?i:-1).filter(i=>i>=0);
  if(!p||!n||!["① 공립초등학교","③ 국립초등학교"].includes(type)||branches.length!==1||region(regions[branches[0]])!==p){heldRows++;continue}
  const office=parseSurveyOffice(p,row[branches[0]+1]);
  if(!office||index.currentTupleStatus(p,office,n)!=="current_candidate"){heldRows++;continue}
  const key=schoolTuple(p,office,n);if(!key){heldRows++;continue}
  if(!groups.has(key))groups.set(key,{n:0,sum:Array(11).fill(0),count:Array(11).fill(0)});
  const g=groups.get(key);g.n++;candidateRows++;
  for(let i=0;i<11;i++){const v=score(i,row[23+i]);if(v===null){missingCells++;continue}g.sum[i]+=v;g.count[i]++}
 }
 const xs=[],multi=[];let completeSchools=0,completeSingle=0,completeMulti=0;
 for(const g of groups.values()){
  if(g.count.some(c=>!c))continue;
  const v=g.sum.map((s,i)=>s/g.count[i]),d=domains.map(ids=>mean(ids.map(i=>v[i])));
  xs.push(d);completeSchools++;if(g.count.every(c=>c>=2)){multi.push(d);completeMulti++}else completeSingle++;
 }
 const result=xs.length?diagnostics(xs,ks):ks.map(k=>({k,status:"insufficient_profiles"}));
 const sensitivity=multi.length?diagnostics(multi,ks):ks.map(k=>({k,status:"insufficient_profiles"}));
 return Object.freeze({rowsRead:table.rows.length,candidateRows,heldRows,missingCells,candidateSchools:groups.size,completeSchools,schoolsWithAtLeastOneSingleItem:completeSingle,schoolsWithTwoRowsPerItem:completeMulti,diagnostics:Object.freeze(result),twoRowsPerItemSensitivity:Object.freeze(sensitivity),approved:false,approvedMembership:null,crossYearScore:null,outcomesUsed:false,uniqueRespondentsVerified:false});
}
const culturePilotHeader=Object.freeze([...header]);
export {runClusterPilot,diagnostics,adjustedRand,culturePilotHeader,fit,nearest,shuffled,rng,score};
