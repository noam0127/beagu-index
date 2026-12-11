// Exploratory two-stage grouping, never an approved school/type assignment.
import {fit,nearest,diagnostics} from "./school-worldcup-cluster-pilot-v1.mjs";
import {weighted} from "./school-worldcup-environment-pilot-v1.mjs";
import {summarizeTypeEvidence} from "./school-worldcup-type-evidence-v1.mjs";
import {summarizeLongitudinal} from "./school-worldcup-longitudinal-type-v1.mjs";
const d2=(a,b)=>a.reduce((s,v,i)=>s+(v-b[i])**2,0);
const rules=Object.freeze({schoolsPerGroup:20,minimumObservedGroup:10,minSilhouette:.20,minSeedARI:.60,minSubsampleARI:.60,requiredFits:4});
const seeds=[11,37,71,101];
function screen(d,n,k){
 if(!Number.isSafeInteger(n)||n<0||!Number.isSafeInteger(k)||k<2||k>64)throw Error("INVALID_SCREEN");
 if(n<rules.schoolsPerGroup*k)return "insufficient_sample";
 if(!d||d.k!==k||d.status!=="exploratory"||d.convergedFullFits!==rules.requiredFits||d.convergedSubsamples!==rules.requiredFits)return "incomplete_fit";
 if(!Number.isSafeInteger(d.minSize)||d.minSize<rules.minimumObservedGroup)return "small_group";
 if(!Number.isFinite(d.silhouette)||d.silhouette<rules.minSilhouette)return "weak_separation";
 if(!Number.isFinite(d.seedARI)||!Number.isFinite(d.subsampleARI)||d.seedARI<rules.minSeedARI||d.subsampleARI<rules.minSubsampleARI)return "unstable";
 return "screened_candidate";
}
function bestFit(xs,k){
 let best=null;
 for(const seed of seeds){const c=fit(xs,k,seed);if(!c)continue;
  const labels=xs.map(x=>nearest(x,c)),cost=xs.reduce((s,x,i)=>s+d2(x,c[labels[i]]),0);
  if(!best||cost<best.cost)best={labels,cost};
 }
 return best?.labels??null;
}
function runHierarchy(profiles,parents=[4,8,16]){
 if(!Array.isArray(profiles)||profiles.length>10000||!Array.isArray(parents)||!parents.length||new Set(parents).size!==parents.length||parents.some(k=>![2,4,8,16].includes(k))||profiles.some(p=>!p||[["culture",4],["facility",4],["workload",2]].some(([f,n])=>!Array.isArray(p[f])||p[f].length!==n||p[f].some(v=>!Number.isFinite(v)||v<0||v>1))))throw Error("INVALID_HIERARCHY");
 const xs=profiles.map(x=>x.culture),ys=profiles.map(x=>weighted([x.facility,x.workload]));
 const parentResults=parents.map(k=>{
  if(xs.length<2*k||new Set(xs.map(x=>JSON.stringify(x))).size<k)return Object.freeze({k,parentStatus:"insufficient_sample",exploratoryLeaves:null,screenedLeaves:null,subdividedParents:0});
  const d=diagnostics(xs,[k])[0],parentStatus=screen(d,xs.length,k),labels=bestFit(xs,k);
  if(!labels)return Object.freeze({k,parentStatus:"incomplete_fit",exploratoryLeaves:null,screenedLeaves:null,subdividedParents:0});
  const buckets=Array.from({length:k},()=>[]);labels.forEach((label,i)=>buckets[label].push(i));
  const evidenceBins=[],withEvidence=profiles.every(p=>p.evidence!=null),withHistory=profiles.every(p=>p.historical!=null)&&withEvidence;
  let leaves=k,subdividedParents=0;
  const tested={2:0,3:0,4:0},accepted={2:0,3:0,4:0},selected={2:0,3:0,4:0};
  const reasons={insufficient_sample:0,incomplete_fit:0,small_group:0,weak_separation:0,unstable:0};
  for(const ids of buckets){
   const child=ids.map(i=>ys[i]);
   let chosen=0;
   for(const s of [2,3,4]){
    if(child.length<rules.schoolsPerGroup*s){reasons.insufficient_sample++;continue}
    tested[s]++;
    const status=screen(diagnostics(child,[s])[0],child.length,s);
    if(status==="screened_candidate"){accepted[s]++;if(!chosen)chosen=s}
    else reasons[status]++;
   }
   if(chosen){selected[chosen]++;subdividedParents++;leaves+=chosen-1}
   if(withEvidence&&parentStatus==="screened_candidate"){
    if(!chosen)evidenceBins.push(ids.map(i=>profiles[i]));
    else{const sub=bestFit(child,chosen);if(!sub)throw Error("SUBGROUP_REFIT_FAILED");const subBins=Array.from({length:chosen},()=>[]);sub.forEach((label,j)=>subBins[label].push(profiles[ids[j]]));evidenceBins.push(...subBins)}
   }
  }
  return Object.freeze({k,parentStatus,exploratoryLeaves:leaves,screenedLeaves:parentStatus==="screened_candidate"?leaves:null,subdividedParents,tested:Object.freeze(tested),accepted:Object.freeze(accepted),selected:Object.freeze(selected),reasons:Object.freeze(reasons),...(withEvidence?{descriptionEvidence:parentStatus==="screened_candidate"?summarizeTypeEvidence(evidenceBins):null}:{}),...(withHistory?{longitudinalEvidence:parentStatus==="screened_candidate"?summarizeLongitudinal(evidenceBins):null}:{})});
 });
 return Object.freeze({schoolProfiles:profiles.length,rules,parentResults:Object.freeze(parentResults),parentAxes:"culture_only",childAxes:"facility_and_workload",conditionalChildResampling:true,externalValidation:false,approved:false,approvedMembership:null,approvedTradeoffs:null});
}
export {screen,runHierarchy};
