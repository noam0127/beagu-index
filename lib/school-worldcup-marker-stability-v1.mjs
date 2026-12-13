// Offline, exploratory repeated-partition diagnostics. No membership, school IDs,
// center coordinates, individual vectors, or approved card descriptions are returned.
import {fit,nearest,shuffled,rng} from "./school-worldcup-cluster-pilot-v1.mjs";
const seeds=Object.freeze([1601,2713,3911,5279]);
const k=4;
const d2=(a,b)=>a.reduce((s,x,i)=>s+(x-b[i])**2,0);
function permutations(a){return a.length?a.flatMap((v,i)=>permutations(a.filter((_,j)=>j!==i)).map(p=>[v,...p])):[[]]}
const perms=permutations([0,1,2,3]);
function alignCenters(reference,current){
 if(![reference,current].every(c=>Array.isArray(c)&&c.length===k&&c.every(v=>Array.isArray(v)&&v.length===4&&v.every(x=>Number.isFinite(x)&&x>=0&&x<=1))))throw Error("INVALID_CENTERS");
 const scored=perms.map(p=>({p,cost:p.reduce((s,j,i)=>s+d2(reference[i],current[j]),0)})).sort((a,b)=>a.cost-b.cost);
 const best=scored[0];
 // Temporary alignment screen: ambiguous or substantially displaced centers are held.
 if(scored[1].cost-best.cost<.02||best.p.some((j,i)=>Math.sqrt(d2(reference[i],current[j]))>.25))return null;
 return best.p;
}
function direction(a,b){
 for(const q of [a,b])if(!q||!["n","y","outN","outY"].every(key=>Number.isSafeInteger(q[key])&&q[key]>=0)||q.y>q.n||q.outY>q.outN)throw Error("INVALID_CONTRAST");
 if([a,b].some(q=>q.n<15||q.outN<30))return "insufficient";
 const gap=q=>q.y/q.n-q.outY/q.outN;
 const x=gap(a),y=gap(b);
 if(x>=.15&&y>=.15)return "higher";
 if(x<=-.15&&y<=-.15)return "lower";
 return "not_replicated";
}
function chooseFit(xs){
 let best=null;
 for(const seed of [11,37,71,101]){
  const c=fit(xs,k,seed);if(!c)continue;
  const cost=xs.reduce((s,x)=>s+d2(x,c[nearest(x,c)]),0);
  if(!best||cost<best.cost)best={c,cost};
 }
 return best?.c??null;
}
function markerValue(p,code,min){
 const q=p.evidence[code];
 if(q===undefined)return null;
 if(!q||!["selected","not_selected"].every(key=>Number.isSafeInteger(q[key])&&q[key]>=0))throw Error("INVALID_EVIDENCE_COUNTS");
 if(q.selected&&q.not_selected||q.selected+q.not_selected<min)return null;
 return q.selected?1:0;
}
function runMarkerStability(profiles,codes,min=1){
 if(![1,2].includes(min)||!Array.isArray(codes)||!codes.length||new Set(codes).size!==codes.length||codes.some(c=>typeof c!=="string"||!/^[a-z][a-z0-9_]{0,80}$/.test(c))||
 !Array.isArray(profiles)||profiles.length>10000||profiles.some(p=>!Array.isArray(p?.vector)||p.vector.length!==4||p.vector.some(x=>!Number.isFinite(x)||x<0||x>1)||!p.evidence||typeof p.evidence!=="object"||Array.isArray(p.evidence)))throw Error("INVALID_STABILITY_INPUT");
 // Validate even insufficient samples; do not quietly accept malformed evidence.
 const values=profiles.map(p=>codes.map(code=>markerValue(p,code,min)));
 const base={schoolProfiles:profiles.length,minMarkerRows:min,plannedSplits:seeds.length,approved:false,approvedMembership:null,approvedTradeoffs:null,independentYearValidation:false};
 const held=(status,alignedSplits=0)=>Object.freeze({...base,status,alignedSplits,markers:null});
 if(profiles.length<80)return held("insufficient_profiles");
 const xs=profiles.map(p=>p.vector),votes=codes.map(()=>Array.from({length:k},()=>({higher:0,lower:0,not_replicated:0,insufficient:0})));
 let reference=null,alignedSplits=0;
 for(const seed of seeds){
  const order=shuffled(xs.length,rng(seed)),train=order.slice(0,Math.floor(xs.length*.7)),test=order.slice(train.length);
  const centers=chooseFit(train.map(i=>xs[i]));if(!centers)continue;
  if(!reference)reference=centers;
  const alignment=alignCenters(reference,centers);if(!alignment)continue;
  alignedSplits++;
  const labels=xs.map(x=>nearest(x,centers));
  for(let j=0;j<codes.length;j++)for(let c=0;c<k;c++){
   const cells=ids=>{const q={n:0,y:0,outN:0,outY:0};for(const i of ids){const v=values[i][j];if(v===null)continue;if(labels[i]===alignment[c]){q.n++;q.y+=v}else{q.outN++;q.outY+=v}}return q};
   votes[j][c][direction(cells(train),cells(test))]++;
  }
 }
 if(alignedSplits!==seeds.length)return held("insufficient_aligned_splits",alignedSplits);
 const markers=Object.fromEntries(codes.map((code,j)=>{
  const v=votes[j];
  const stable=(dir,opp)=>v.filter(q=>q[dir]>=3&&q[opp]===0).length;
  return [code,Object.freeze({higherSelectionContrasts:stable("higher","lower"),lowerSelectionContrasts:stable("lower","higher"),fullyEvaluableContrasts:v.filter(q=>q.insufficient===0).length})];
 }));
 // Lower selection is a research diagnostic only, never positive proof of absence.
 return Object.freeze({...base,status:"exploratory_repeated_splits",alignedSplits,markers:Object.freeze(markers)});
}
export {alignCenters,direction,runMarkerStability};
