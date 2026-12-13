// Research only: 133 lexical mention features, not verified incidents or public membership.
import {lexicalContextCandidateCodes} from './school-worldcup-qualitative-context-v1.mjs';
import {screenNeutralThemes} from './school-worldcup-four-year-themes-v1.mjs';
import {screenResidualThemes} from './school-worldcup-residual-themes-v1.mjs';
import {province,schoolTuple,buildSchoolIdentityIndex} from './school-worldcup-school-identity-v1.mjs';
export const domainCodes={
  "governance": [
    "teacher_autonomy",
    "respectful_management",
    "safe_dissent",
    "management_abuse",
    "management_micromanagement",
    "retaliation_pressure",
    "meeting",
    "manager_transition",
    "leadership_transition",
    "leadership_decision",
    "teaching_autonomy",
    "fairness_rights"
  ],
  "work": [
    "fair_work",
    "low_admin",
    "heavy_admin",
    "unfair_work",
    "head_support",
    "head_role_imbalance",
    "head_duty_avoidance",
    "admin_office_work_shifting",
    "support_staff_work_shifting",
    "admin_office_cooperation",
    "support_staff_cooperation",
    "electronic_document_only",
    "admin_facility_support",
    "grade_leader_handles_duties",
    "external_document_manual_review",
    "teacher_cctv_management",
    "teacher_toner_purchase",
    "head_selection",
    "grade_assignment",
    "work_allocation",
    "administration_payments",
    "approval_process",
    "work_support",
    "workload_general",
    "discriminatory_duties",
    "resource_budget",
    "timetable"
  ],
  "relations": [
    "collegial_support",
    "colleague_responsibility",
    "staff_conflict",
    "colleague_noncooperation",
    "colleague_bullying",
    "forced_social_participation",
    "optional_social_trip",
    "participant_only_trip_fee",
    "voluntary_volleyball",
    "overnight_social_trip_pressure",
    "nonparticipant_trip_fee",
    "compulsory_weekly_volleyball",
    "teachers_day_pizza_pressure",
    "senior_personal_navigation_request",
    "junior_unwanted_informal_speech",
    "staff_social",
    "staff_relations"
  ],
  "time": [
    "predictable_hours",
    "leave_respect",
    "work_life_boundary",
    "after_hours_contact",
    "leave_pressure",
    "leave_without_inperson_report",
    "voluntary_vacation_attendance",
    "teachers_day_leave_restriction",
    "inperson_leave_report",
    "vacation_duty_rotation",
    "leave_workhours",
    "library_vacation_duty",
    "sick_leave_context",
    "vacation_duty"
  ],
  "support": [
    "parent_support",
    "rights_support",
    "student_support_team",
    "student_separation_support",
    "parent_complaint_support",
    "complaint_first_response_team",
    "protected_teacher_contact",
    "heavy_parent_complaints",
    "poor_rights_support",
    "heavy_student_guidance",
    "student_classroom_disruption",
    "student_separation_gap",
    "student_safety_incidents",
    "parent_complaint_response_gap",
    "late_parent_contact",
    "student_guidance_alone",
    "parent_relations",
    "student_guidance",
    "multilingual_support",
    "student_response_support"
  ],
  "environment": [
    "comfortable_facilities",
    "good_equipment",
    "rest_space",
    "studyroom_massage_chair",
    "studyroom_ice_dispenser",
    "studyroom_coffee_machine",
    "individual_dual_monitor",
    "usable_teacher_restroom",
    "classroom_temperature_control",
    "toilet_hot_water",
    "rat_sightings",
    "snake_sightings",
    "water_leaks",
    "aging_facilities",
    "pest_problems",
    "poor_rest_space",
    "limited_equipment",
    "poor_heating_cooling",
    "studyroom_storage",
    "central_cooling_restriction",
    "no_toilet_hot_water",
    "facilities",
    "ict_devices",
    "construction_relocation",
    "school_food"
  ],
  "structure": [
    "small_classes",
    "convenient_commute",
    "ample_parking",
    "large_classes",
    "long_commute",
    "double_parking_moves",
    "staffing",
    "geography",
    "staff_transfer",
    "staff_age_mix",
    "catchment_context",
    "pupil_grouping"
  ],
  "activities": [
    "concentrated_school_events",
    "school_events",
    "teacher_development",
    "school_sports_team",
    "open_class",
    "calendar_events"
  ]
};

const domains=Object.keys(domainCodes),codes=Object.values(domainCodes).flat(),dmap=new Map(codes.map((c,i)=>[c,i])),domainOf=domains.flatMap((d,j)=>domainCodes[d].map(()=>j));
if(codes.length!==133||dmap.size!==133)throw Error("133-feature partition invalid");
const norm=x=>String(x??"").normalize("NFKC").trim().replace(/\s+/gu," ");
const nfc=x=>String(x??"").normalize("NFC").trim().replace(/\s+/gu," ");
const oldRegions=["경기","서울","강원","경남","광주","경북","대전","대구","부산","울산","인천","전남","전북","제주","충남","충북"];
const newRegions=["경기","서울","부산","경남","인천","경북","대구","충남","전남권(구 전라남도)","전북","충북","강원","대전","광주권(구 광주광역시)","울산","제주","세종","재외한국학교","기타·지역 분류 어려움"];
const reg=x=>x==="전남권(구 전라남도)"?"전남":x==="광주권(구 광주광역시)"?"광주":province(x);
const oldHeader=["타임스탬프","소속 지역을 체크해주세요.",...oldRegions.map(x=>"("+x+") 소속 지원청을 선택해 주세요"),"소속 학교를 입력해주세요."];
const headers={
 2023:{identity:["타임스탬프","소속 지역을 체크해주세요. (가나다순)","소속 학교를 입력해주세요."],last:"C",comment:"R",text:"15. 학교에 대한 추가적인 정보를 써주세요. (주관식)"},
 2024:{identity:oldHeader,last:"S",comment:"AH",text:"15. 학교에 대한 추가적인 정보를 써주세요. (주관식)"},
 2025:{identity:oldHeader,last:"S",comment:"BR",text:"51. 학교에 대한 추가적인 정보를 써주세요. (주관식)"},
 2026:{identity:["타임스탬프","B01. 학교가 있는 지역을 선택해 주세요.",...newRegions.map(x=>"B02. 학교의 관할 교육지원청을 선택해 주세요. ("+x+")"),"B03. 학교의 공식 명칭을 입력해 주세요.","B04. 학교 유형을 선택해 주세요."],last:"W",comment:"ED",text:"Q51. 학교에 대한 추가적인 정보를 써주세요."}
};
const compact=x=>norm(x).replace(/\s+/gu,"");
function regionName(p,n){const x=reg(p),y=compact(n);if(!x||!/(?:초등학교|초)$/u.test(y))return null;return JSON.stringify([x,y.replace(/초등학교$/u,"초")]);}
function regionNameIndex(rows){
 const m=new Map();
 for(const row of rows){const [code,name,p]=row;const key=regionName(p,name);if(!key||!/^S\d{9}$/.test(String(code)))continue;if(!m.has(key))m.set(key,new Set());m.get(key).add(code);}
 return m;
}
function identityFor(row,year,index,within){
 const p=reg(nfc(row[1]));if(!p)return {reason:"invalid_region"};
 if(year===2023){const key=regionName(p,row[2]);if(!key)return {reason:"invalid_name"};const options=within.get(key);
  if(options?.size!==1)return {reason:options?.size?"ambiguous_2023_region_name":"unmatched_2023_region_name"};
  // Separate historical stratum, never linked to another year or to the current roster code.
  return {key:"2023-only:"+key,schoolYearOnly:true};}
 let office=null,name;
 if(year===2026){name=nfc(row[21]);const type=nfc(row[22]);if(!["① 공립초등학교","③ 국립초등학교"].includes(type))return {reason:"unverified_school_type"};
  const selected=newRegions.map((x,i)=>nfc(row[i+2])?i:-1).filter(i=>i>=0);
  if(selected.length!==1||reg(newRegions[selected[0]])!==p)return {reason:"invalid_office_branch"};
  const o=nfc(row[selected[0]+2]);office=p==="세종"&&o==="① 교육지원청 없음(세종)"?"세종":o.match(/^[①-⑳㉑-㉟㊱-㊿]\s+([\p{Script=Hangul}]+교육지원청)$/u)?.[1]??null;
 }else{name=nfc(row[18]);const selected=oldRegions.map((x,i)=>nfc(row[i+2])?i:-1).filter(i=>i>=0);office=p==="세종"&&!selected.length?"세종":selected.length===1&&oldRegions[selected[0]]===p?nfc(row[selected[0]+2]):null;}
 if(!office)return {reason:"invalid_office_option"};
 const status=index.currentTupleStatus(p,office,name);if(status!=="current_candidate")return {reason:status};
 return {key:schoolTuple(p,office,name),schoolYearOnly:false};
}
function validateSource(s){
 const h=headers[s?.year];if(!h||s.sourceRole!=="selected_inventory_copy"||!s.sourceKey||!s.modified||!s.sheet||!Number.isSafeInteger(s.lastRow)||s.lastRow<2)throw Error("missing source");
 for(const [key,col,expected] of [["identity",h.last,h.identity],["comment",h.comment,[h.text]]]){
  const a=s[key],start=key==="identity"?"A":col;
  if(!a||a.sourceKey!==s.sourceKey||a.sheet!==s.sheet||a.modified!==s.modified||a.requestedRange!==start+"1:"+col+s.lastRow||!Array.isArray(a.values)||!a.values.length||a.values.length>s.lastRow||!Array.isArray(a.values[0])||JSON.stringify(a.values[0].map(nfc))!==JSON.stringify(expected.map(nfc))||a.values.some(x=>!Array.isArray(x)||x.length>expected.length))throw Error("invalid range/header "+s.year+" "+key);
 }
}
export function featureVector(value){
 const s=norm(value),v=new Float64Array(133);if(!s)return {state:"blank",v};
 const broad=screenNeutralThemes(s);if(broad.nonanswer)return {state:"nonanswer",v};
 if(s.length>50000)throw Error("oversize comment");
 const found=[...new Set([...lexicalContextCandidateCodes(s),...broad.codes,...screenResidualThemes(s)])];
 if(!found.length)return {state:"unmatched",v};
 const ids=found.map(k=>{if(!dmap.has(k))throw Error("unknown feature "+k);return dmap.get(k)});
 const count=Array(domains.length).fill(0);for(const i of ids)count[domainOf[i]]++;
 const total=count.filter(n=>n>0).length;
 // Each document contributes one unit; divide evenly across mentioned domains and then across codes within each domain.
 for(const i of ids)v[i]=1/(total*count[domainOf[i]]);
 return {state:"matched",v,ids};
}
const zero=()=>new Float64Array(codes.length);
function add(a,b,w=1){for(let i=0;i<a.length;i++)a[i]+=b[i]*w}
function normalize(a){const s=a.reduce((x,y)=>x+y,0);return s?Float64Array.from(a,x=>x/s):null;}
function profilesFromSources(sources,roster,mapping){
 if(sources.length!==4||sources.map(x=>x.year).join(",")!=="2023,2024,2025,2026"||new Set(sources.map(x=>x.sourceKey)).size!==4)throw Error("four distinct sources required");
 if(JSON.stringify(roster[0])!==JSON.stringify(["공시코드","학교명","시도교육청","교육지원청","지역","설립구분","분교","폐교","휴교"])||JSON.stringify(mapping[0])!==JSON.stringify(["운영학교ID","학교알리미코드","매칭규칙"]))throw Error("official roster header");
 const index=buildSchoolIdentityIndex(roster.slice(1),mapping.slice(1)),within=regionNameIndex(roster.slice(1));
 const annual=[],stats=[],seenCodes=new Set();
 for(const s of sources){
  validateSource(s);const a=s.identity.values,b=s.comment.values;
  const g=new Map(),st={year:s.year,substantive:0,nonanswer:0,matched:0,identityCandidate:0,identityHeld:0,duplicateTextRemoved:0,matchedProfiles:0,allIdentityGroups:0,matchedUniqueTexts:0,heldReasons:{},unreturned:0,orphan:0};
  for(let i=1;i<Math.max(a.length,b.length);i++){
   if(!norm(a[i]?.[0])){if(norm(b[i]?.[0]))st.orphan++;continue;}
   if(i>=b.length){st.unreturned++;continue;}
   const f=featureVector(b[i]?.[0]);if(f.state==="blank")continue;if(f.state==="nonanswer"){st.nonanswer++;continue;}
   st.substantive++;
   if(f.state==="matched"){st.matched++;for(const k of f.ids)seenCodes.add(k);}
   const id=identityFor(a[i],s.year,index,within);
   if(!id.key){st.identityHeld++;st.heldReasons[id.reason]=(st.heldReasons[id.reason]??0)+1;continue;}
   st.identityCandidate++;
   if(!g.has(id.key))g.set(id.key,{key:id.key,year:s.year,total:0,matched:0,sum:zero(),texts:new Set()});
   const x=g.get(id.key),text=norm(b[i][0]);
   if(x.texts.has(text)){st.duplicateTextRemoved++;continue;}x.texts.add(text);x.total++;
   if(f.state==="matched"){x.matched++;add(x.sum,f.v);st.matchedUniqueTexts++;}
  }
  st.allIdentityGroups=g.size;
  for(const x of g.values())if(x.matched){annual.push({key:x.key,year:x.year,matched:x.matched,total:x.total,v:normalize(x.sum)});st.matchedProfiles++;}
  stats.push(st);
 }
 const groups=new Map();
 for(const x of annual)if(x.year!==2023){if(!groups.has(x.key))groups.set(x.key,{key:x.key,years:0,matched:0,total:0,sum:zero()});const g=groups.get(x.key);g.years++;g.matched+=x.matched;g.total+=x.total;add(g.sum,x.v);}
 const pooled=[...groups.values()].map(g=>({key:g.key,years:g.years,matched:g.matched,total:g.total,v:normalize(g.sum)}));
 return {annual,pooled,stats,featureCodesObserved:seenCodes.size,identityStats:index.stats};
}
function project(v,kind){
 const ds=Array(domains.length).fill(0);v.forEach((x,i)=>ds[domainOf[i]]+=x);
 const dense=kind==="domain"?ds.map(Math.sqrt):[...v].map(x=>Math.sqrt(x/2)).concat(ds.map(x=>Math.sqrt(x/2)));
 return {idx:dense.map((v,i)=>v>0?i:-1).filter(i=>i>=0),val:dense.filter(x=>x>0),dim:dense.length};
}
function rng(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
function dense(x){const a=new Float64Array(x.dim);x.idx.forEach((j,i)=>a[j]=x.val[i]);return a;}
const norm2=a=>a.reduce((s,v)=>s+v*v,0);
function distance(x,c,cn){let d=1+cn;for(let i=0;i<x.idx.length;i++)d-=2*x.val[i]*c[x.idx[i]];return Math.max(0,d);}
function classify(x,cs,ns){let best=0,dist=Infinity;for(let j=0;j<cs.length;j++){const v=distance(x,cs[j],ns[j]);if(v<dist){best=j;dist=v;}}return best;}
function fit(xs,k,seed){
 const random=rng(seed),cs=[dense(xs[Math.floor(random()*xs.length)])],cost=Array(xs.length).fill(Infinity);
 while(cs.length<k){const c=cs.at(-1),cn=norm2(c);let total=0;for(let i=0;i<xs.length;i++){cost[i]=Math.min(cost[i],distance(xs[i],c,cn));total+=cost[i];}if(total<1e-10)return null;
  let pick=random()*total,j=0;for(;j<cost.length-1;j++){pick-=cost[j];if(pick<=0&&cost[j]>0)break;}cs.push(dense(xs[j]));}
 let prev=null;
 for(let it=0;it<60;it++){
  const ns=cs.map(norm2),labels=xs.map(x=>classify(x,cs,ns)),sizes=Array(k).fill(0),sums=cs.map(c=>new Float64Array(c.length));
  for(let i=0;i<xs.length;i++){const x=xs[i],j=labels[i];sizes[j]++;x.idx.forEach((l,z)=>sums[j][l]+=x.val[z]);}
  if(sizes.some(n=>!n))return null;
  if(prev&&labels.every((v,i)=>v===prev[i]))return {centers:cs,labels,sizes,sse:xs.reduce((a,x,i)=>a+distance(x,cs[labels[i]],ns[labels[i]]),0)};
  for(let j=0;j<k;j++)for(let l=0;l<cs[j].length;l++)cs[j][l]=sums[j][l]/sizes[j];prev=labels;
 }
 return null;
}
const pairs=n=>n*(n-1)/2;
function ari(a,b){if(a.length!==b.length||a.length<2)return null;const p=new Map(),q=new Map(),m=new Map();for(let i=0;i<a.length;i++){p.set(a[i],(p.get(a[i])??0)+1);q.set(b[i],(q.get(b[i])??0)+1);const k=a[i]+":"+b[i];m.set(k,(m.get(k)??0)+1);}const s=x=>[...x.values()].reduce((t,n)=>t+pairs(n),0);const u=s(p),v=s(q),w=s(m),e=u*v/pairs(a.length),d=(u+v)/2-e;return Math.abs(d)<1e-12?(w===u&&u===v?1:0):(w-e)/d;}
function perm(n,seed){const a=Array.from({length:n},(_,i)=>i),r=rng(seed);for(let i=n-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function pairDistance(a,b){let i=0,j=0,d=2;while(i<a.idx.length&&j<b.idx.length){if(a.idx[i]===b.idx[j]){d-=2*a.val[i]*b.val[j];i++;j++;}else if(a.idx[i]<b.idx[j])i++;else j++;}return Math.sqrt(Math.max(0,d));}
function silhouette(xs,labels,k,sample){
 const sizes=Array(k).fill(0);for(const i of sample)sizes[labels[i]]++;
 let s=0;
 for(const i of sample){const own=labels[i];if(sizes[own]<2)continue;const sum=Array(k).fill(0);for(const j of sample)if(i!==j)sum[labels[j]]+=pairDistance(xs[i],xs[j]);const a=sum[own]/(sizes[own]-1),b=Math.min(...sum.map((v,c)=>c===own||!sizes[c]?Infinity:v/sizes[c]));if(Number.isFinite(b)&&Math.max(a,b)>0)s+=(b-a)/Math.max(a,b);}
 return s/sample.length;
}
const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
function diagnostics(profiles,kind,ks){
 const xs=profiles.map(x=>project(x.v,kind)),sample=perm(xs.length,2081).slice(0,Math.min(360,xs.length));
 const keys=[...new Set(profiles.map(x=>x.key))],models=[];
 for(const k of ks){if(xs.length<k*10)continue;
  const full=[11,37,71].map(s=>fit(xs,k,s)).filter(Boolean).sort((a,b)=>a.sse-b.sse);if(!full.length){models.push({k,status:"no_fit"});continue;}
  const best=full[0],seedARI=avg(full.slice(1).map(f=>ari(best.labels,f.labels))),resample=[];
  for(const seed of [211,307,401]){const picked=new Set(perm(keys.length,seed).slice(0,Math.floor(keys.length*.8)).map(i=>keys[i]));const sample=xs.filter((_,i)=>picked.has(profiles[i].key));if(sample.length<k*2)continue;const f=fit(sample,k,seed);if(f){const ns=f.centers.map(norm2);resample.push(ari(best.labels,xs.map(x=>classify(x,f.centers,ns))));}}
  const sil=silhouette(xs,best.labels,k,sample),minSize=Math.min(...best.sizes);
  const screened=full.length===3&&resample.length===3&&minSize>=15&&sil>=.2&&seedARI>=.6&&avg(resample)>=.6;
  models.push({k,status:"exploratory",silhouette:sil,seedARI,resampleARI:avg(resample),converged:full.length,resampled:resample.length,minSize,maxSize:Math.max(...best.sizes),screened,best});
 }
 return models;
}
function describe(profiles,model,kind,pooled){
 const global=zero(),groups=Array.from({length:model.k},()=>({n:0,sum:zero(),docs:0,years:{},multi:0}));
 for(let i=0;i<profiles.length;i++){const x=profiles[i],g=groups[model.best.labels[i]];add(g.sum,x.v);add(global,x.v);g.n++;g.docs+=x.matched;g.years[x.year]=(g.years[x.year]??0)+1;if(x.matched>=2)g.multi++;}
 const all=normalize(global),ns=model.best.centers.map(norm2),pooledCounts=Array(model.k).fill(0),multiYearCounts=Array(model.k).fill(0);
 for(const x of pooled){const k=classify(project(x.v,kind),model.best.centers,ns);pooledCounts[k]++;if(x.years>=2)multiYearCounts[k]++;}
 return groups.map((g,j)=>{const v=normalize(g.sum),dd=Array(domains.length).fill(0);v.forEach((x,i)=>dd[domainOf[i]]+=x);
  const topDomains=dd.map((share,i)=>({domain:domains[i],share})).sort((a,b)=>b.share-a.share).slice(0,3);
  const topFeatures=[...v].map((share,i)=>({code:codes[i],share,lift:all[i]>0?share/all[i]:0,difference:share-all[i]})).filter(x=>x.share>=.015).sort((a,b)=>b.difference-a.difference).slice(0,5);
  return {typeCandidate:j+1,schoolYearProfiles:g.n,matchedDistinctTexts:g.docs,years:g.years,multipleTextProfiles:g.multi,pooled2024to26CurrentTupleCandidates:pooledCounts[j],multipleYearTupleCandidates:multiYearCounts[j],topDomains,topFeatures};
 }).sort((a,b)=>b.schoolYearProfiles-a.schoolYearProfiles).map((x,i)=>({...x,typeCandidate:i+1}));
}
export function runIntegratedTypes({sources,roster,mapping,ks=[2,3,4,5,6,7,8,10,12,16,20,24]}){
 if(!Array.isArray(ks)||!ks.length||new Set(ks).size!==ks.length||ks.some(k=>!Number.isSafeInteger(k)||k<2||k>32))throw Error("invalid k");
 const a=profilesFromSources(sources,roster,mapping);if(a.annual.length<20)throw Error("insufficient school-year profiles");
 const d=diagnostics(a.annual,"domain",ks),h=diagnostics(a.annual,"hybrid",ks.filter(k=>[3,4,6,8,10,12,16,20,24].includes(k)));
 const viable=d.filter(m=>m.best&&m.k>=3),screened=viable.filter(m=>m.screened);
 // Higher-resolution candidates are retained; select best separation among screened fits, else explicitly tentative highest silhouette.
 const best=(screened.length?screened:viable).slice().sort((x,y)=>y.silhouette-x.silhouette||y.resampleARI-x.resampleARI||x.k-y.k)[0];
 if(!best)throw Error("no exploratory model");
 const match=h.find(x=>x.k===best.k&&x.best),multi=a.annual.filter(x=>x.matched>=2);
 let multiSensitivity=null,lateYearSensitivity=null;
 const compare=(subset)=>{if(subset.length<best.k*10)return null;const xs=subset.map(x=>project(x.v,"domain")),f=[11,37,71].map(seed=>fit(xs,best.k,seed)).filter(Boolean).sort((a,b)=>a.sse-b.sse)[0];if(!f)return null;return {n:xs.length,ariWithAllYearFit:ari(f.labels,xs.map(x=>classify(x,best.best.centers,best.best.centers.map(norm2)))),minSize:Math.min(...f.sizes)};};
 multiSensitivity=compare(multi);lateYearSensitivity=compare(a.annual.filter(x=>x.year!==2023));
 const slim=ms=>ms.map(({best,...x})=>x);
 return {featureCount:codes.length,featureCodesObserved:a.featureCodesObserved,domains:domains.map(d=>({domain:d,features:domainCodes[d].length})),years:a.stats,schoolYearProfiles:a.annual.length,pooledCurrentTupleCandidates:a.pooled.length,pooledMultipleYearCandidates:a.pooled.filter(x=>x.years>=2).length,profilesWithMultipleMatchedTexts:multi.length,diagnostics:{domain:slim(d),hybrid:slim(h)},selected:{k:best.k,screened:best.screened,reason:screened.length?"best sampled silhouette among screened k>=3":"tentative best sampled silhouette; no screened fit",hybridARI:match?ari(best.best.labels,match.best.labels):null,clusters:describe(a.annual,best,"domain",a.pooled)},alternativeModels:d.filter(x=>x.best&&x.k>=3&&x.k!==best.k).sort((a,b)=>b.silhouette-a.silhouette).slice(0,2).map(x=>({k:x.k,screened:x.screened,clusters:describe(a.annual,x,"domain",a.pooled)})),multiSensitivity,lateYearSensitivity,historicalIdentityConfirmed:false,objectiveIntegrated:false,officialPublicDataIntegrated:false,inductiveCodingComplete:false,approvedMembership:null};
}

// Same-cohort mixed evidence pilot. No keys or individual memberships leave this function.
import {fit as denseFit,nearest as denseNearest,adjustedRand as denseARI,shuffled as denseShuffle,rng as denseRng,score as ordinalScore,culturePilotHeader} from './school-worldcup-cluster-pilot-v1.mjs';
const staffHeader=["공시코드","학교명","시도교육청","교육지원청","지역","설립구분","분교","폐교","휴교","교원총계","남교원","여교원","휴직교원","교장","교감","보직교사","일반교사","기간제교사","1정","2정"];
const outcomeHeader=["Q49. 현재 학교에 대한 종합평가를 알려 주세요. [① 전반적으로 현재 학교에서 근무하는 데 만족한다]","Q49. 현재 학교에 대한 종합평가를 알려 주세요. [② 개인적인 이동 사정을 제외하면 현재 학교에서 계속 근무하고 싶다]"];
const cultureDomains=[[0,3,4],[1,2],[5,6,7,8],[9,10]];
const cultureLabels=["autonomy_voice","leave_freedom","work_fairness","joint_response"];
const structureLabels=["teacher_count_rank","male_teacher_share","fixed_term_teacher_share"];
const num=x=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0;
const mean=x=>x.length?x.reduce((s,v)=>s+v,0)/x.length:null;
function midranks(xs){
 const order=xs.map((v,i)=>[v,i]).sort((a,b)=>a[0]-b[0]),result=Array(xs.length);
 for(let i=0;i<order.length;){let j=i+1;while(j<order.length&&order[j][0]===order[i][0])j++;const p=order.length===1?.5:(i+j-1)/2/(order.length-1);for(let z=i;z<j;z++)result[order[z][1]]=p;i=j;}return result;
}
function validateMixedBlock(b,header,range,source){
 if(!b||b.sourceKey!==source.sourceKey||b.sheet!==source.sheet||b.modified!==source.modified||b.requestedRange!==range||!Array.isArray(b.values)||!b.values.length||b.values.length>source.lastRow||JSON.stringify(b.values[0].map(nfc))!==JSON.stringify(header.map(nfc))||b.values.some(x=>!Array.isArray(x)||x.length>header.length))throw Error("mixed block mismatch "+range);
}
export function mixedStaffVector(row){
 const total=row[9],male=row[10],female=row[11],term=row[17];
 // Denominators must match observed counts. Do not treat missing or invalid as zero.
 if(![total,male,female,term].every(num)||total===0||male+female!==total||term>total)return null;
 return [total,male/total,term/total];
}
function mentionDomains(v){const a=Array(domains.length).fill(0);v.forEach((x,i)=>a[domainOf[i]]+=x);return a;}
function mixVector(x,mode){
 const culture=x.culture.map(v=>v/Math.sqrt(4)),structure=x.structure.map(v=>v/Math.sqrt(3));
 const text=mentionDomains(x.v).map(v=>Math.sqrt(v/2));
 const detail=[...x.v].map(v=>Math.sqrt(v/4)).concat(mentionDomains(x.v).map(v=>Math.sqrt(v/4)));
 const blocks=mode==="culture"?[culture]:mode==="cultureStaff"?[culture,structure]:mode==="cultureText"?[culture,text]:mode==="allDomain"?[culture,structure,text]:mode==="allDetail"?[culture,structure,detail]:null;
 if(!blocks)throw Error("unknown mode");return blocks.flatMap(b=>b.map(v=>v/Math.sqrt(blocks.length)));
}
const sqDist=(x,c)=>x.reduce((s,v,i)=>s+(v-c[i])**2,0);
function fitDenseBest(xs,k,seeds=[11,37,71]){
 return seeds.map(seed=>{const c=denseFit(xs,k,seed);if(!c)return null;const labels=xs.map(x=>denseNearest(x,c));const sizes=Array(k).fill(0);labels.forEach(i=>sizes[i]++);return {c,labels,sizes,sse:xs.reduce((s,x,i)=>s+sqDist(x,c[labels[i]]),0)};}).filter(Boolean).sort((a,b)=>a.sse-b.sse);
}
function sampledSilhouette(xs,labels,k){
 // All pairs within the deterministic sample; singleton/no comparison contributes 0.
 const sample=denseShuffle(xs.length,denseRng(2081)).slice(0,Math.min(300,xs.length)),n=Array(k).fill(0);sample.forEach(i=>n[labels[i]]++);
 let total=0;
 for(const i of sample){const own=labels[i];if(n[own]<2)continue;const sums=Array(k).fill(0);for(const j of sample)if(i!==j)sums[labels[j]]+=Math.sqrt(sqDist(xs[i],xs[j]));const a=sums[own]/(n[own]-1),b=Math.min(...sums.map((s,c)=>c!==own&&n[c]?s/n[c]:Infinity));if(Number.isFinite(b)&&Math.max(a,b)>0)total+=(b-a)/Math.max(a,b);}
 return total/sample.length;
}
function fitMixed(profiles,mode,ks){
 const xs=profiles.map(x=>mixVector(x,mode)),models=[];
 for(const k of ks){if(xs.length<k*10){models.push({k,status:"insufficient_profiles"});continue;}
  const full=fitDenseBest(xs,k);if(!full.length){models.push({k,status:"no_converged_fit"});continue;}
  const best=full[0],seedARI=mean(full.slice(1).map(f=>denseARI(best.labels,f.labels))),resample=[];
  for(const seed of [211,307,401]){const ix=denseShuffle(xs.length,denseRng(seed)).slice(0,Math.floor(xs.length*.8));const c=denseFit(ix.map(i=>xs[i]),k,seed);if(c)resample.push(denseARI(best.labels,xs.map(x=>denseNearest(x,c))));}
  const resampleARI=mean(resample),silhouette=sampledSilhouette(xs,best.labels,k),minSize=Math.min(...best.sizes),screened=full.length===3&&resample.length===3&&minSize>=15&&silhouette>=.2&&seedARI>=.6&&resampleARI>=.6;
  models.push({k,status:"exploratory",silhouette,seedARI,resampleARI,minSize,maxSize:Math.max(...best.sizes),converged:full.length,resampled:resample.length,screened,best});
 }
 return models;
}
function chooseMixed(models){
 const candidates=models.filter(m=>m.best&&m.minSize>=10),screened=candidates.filter(m=>m.screened);
 return (screened.length?screened:candidates).slice().sort((a,b)=>b.silhouette-a.silhouette||b.resampleARI-a.resampleARI||a.k-b.k)[0]??null;
}
function describeMixed(profiles,model){
 const groups=Array.from({length:model.k},()=>[]);profiles.forEach((x,i)=>groups[model.best.labels[i]].push(x));
 const globalCulture=cultureLabels.map((_,j)=>mean(profiles.map(x=>x.culture[j]))),globalStruct=structureLabels.map((_,j)=>mean(profiles.map(x=>x.structure[j]))),globalText=domains.map((_,j)=>mean(profiles.map(x=>mentionDomains(x.v)[j])));
 return groups.map(g=>{
  const c=cultureLabels.map((label,j)=>({label,mean:mean(g.map(x=>x.culture[j])),difference:mean(g.map(x=>x.culture[j]))-globalCulture[j]}));
  const s=structureLabels.map((label,j)=>({label,mean:mean(g.map(x=>x.structure[j])),difference:mean(g.map(x=>x.structure[j]))-globalStruct[j]}));
  const mentions=domains.map((domain,j)=>({domain,share:mean(g.map(x=>mentionDomains(x.v)[j])),difference:mean(g.map(x=>mentionDomains(x.v)[j]))-globalText[j]})).sort((a,b)=>b.difference-a.difference);
  const f=codes.map((code,j)=>({code,share:mean(g.map(x=>x.v[j]))})).sort((a,b)=>b.share-a.share).slice(0,5);
  const holdout=[0,1].map(i=>{const values=g.map(x=>x.outcomes[i]).filter(v=>v!==null);return {n:values.length,mean:values.length>=10?mean(values):null};});
  return {n:g.length,culture:c,structure:s,medianTeacherCount:g.map(x=>x.teacherCount).sort((a,b)=>a-b)[Math.floor((g.length-1)/2)],historicalTextOnly:g.filter(x=>!x.currentText).length,multipleTextYears:g.filter(x=>x.textYears>=2).length,multipleObjectiveRows:g.filter(x=>x.multiObjective).length,mentions:mentions.slice(0,3),topCodes:f,holdout};
 }).sort((a,b)=>b.n-a.n).map((x,i)=>({...x,candidate:i+1}));
}
export function runMixedEvidenceTypes({sources,official,objective,outcomes,ks=[2,3,4,5,6,8,10,12,16,20,24],hierarchyOnly=false}){
 if(!Array.isArray(ks)||!ks.length||new Set(ks).size!==ks.length||ks.some(k=>!Number.isSafeInteger(k)||k<2||k>32))throw Error("invalid k");
 const source=sources.find(x=>x.year===2026);if(!source)throw Error("2026 source missing");
 validateSource(source);validateMixedBlock(objective,["타임스탬프",...culturePilotHeader],"A1:AI"+source.lastRow,source);
 validateMixedBlock(outcomes,outcomeHeader,"EA1:EB"+source.lastRow,source);
 if(objective.values.length!==source.identity.values.length||objective.values.some((r,i)=>JSON.stringify(Array.from({length:23},(_,j)=>nfc(r[j])))!==JSON.stringify(Array.from({length:23},(_,j)=>nfc(source.identity.values[i]?.[j])))))throw Error("identity overlap mismatch");
 const {roster,teacherStatus,mapping,modified}=official??{};
 if(!modified||[roster,teacherStatus,mapping].some(x=>!x||x.modified!==modified||!Array.isArray(x.values))||JSON.stringify(roster.values[0])!==JSON.stringify(staffHeader)||JSON.stringify(teacherStatus.values[0])!==JSON.stringify(["공시교원자료상태"])||roster.values.length!==teacherStatus.values.length||JSON.stringify(mapping.values[0])!==JSON.stringify(["운영학교ID","학교알리미코드","매칭규칙"]))throw Error("official sources mismatch");
 const r9=roster.values.map(r=>r.slice(0,9)),map=mapping.values,index=buildSchoolIdentityIndex(r9.slice(1),map.slice(1)),within=regionNameIndex(r9.slice(1));
 const a=profilesFromSources(sources,r9,map),annualCurrent=new Map(a.annual.filter(x=>x.year===2026).map(x=>[x.key,x])),pooled=new Map(a.pooled.map(x=>[x.key,x]));
 const staff=new Map(),conflict=new Set();let staffValid=0,staffInvalid=0;
 for(let i=1;i<roster.values.length;i++){const r=roster.values[i],key=schoolTuple(r[2],r[3],r[1]);if(!key||index.currentTupleStatus(r[2],r[3],r[1])!=="current_candidate")continue;
  if(staff.has(key)||conflict.has(key)){staff.delete(key);conflict.add(key);continue;}
  if(teacherStatus.values[i]?.[0]!=="MATCHED")continue;const v=mixedStaffVector(r);if(!v){staffInvalid++;continue;}staff.set(key,v);staffValid++;
 }
 const groups=new Map();let linkedRows=0,heldRows=0,blankRows=0;
 for(let i=1;i<objective.values.length;i++){const r=objective.values[i];if(!norm(r[0])){blankRows++;continue;}const id=identityFor(r,2026,index,within);if(!id.key){heldRows++;continue;}linkedRows++;
  if(!groups.has(id.key))groups.set(id.key,{sum:Array(11).fill(0),count:Array(11).fill(0),outSum:[0,0],outCount:[0,0]});const g=groups.get(id.key);
  for(let j=0;j<11;j++){const v=ordinalScore(j,r[24+j]);if(v!==null){g.sum[j]+=v;g.count[j]++;}}
  for(let j=0;j<2;j++){const v=ordinalScore(0,outcomes.values[i]?.[j]);if(v!==null){g.outSum[j]+=v;g.outCount[j]++;}}
 }
 const coverage={objectiveCandidate:groups.size,objectiveComplete:0,objectiveAndStaff:0,objectiveStaffAndPooledText:0,allWith2026Text:0,allWithMultipleObjectiveRows:0,allWithMultipleTextYears:0};
 const complete=[],allCulture=[];
 for(const [key,g] of groups){if(g.count.some(n=>!n))continue;coverage.objectiveComplete++;const v=g.sum.map((v,j)=>v/g.count[j]),culture=cultureDomains.map(ids=>mean(ids.map(j=>v[j]))),outcomes=g.outSum.map((x,i)=>g.outCount[i]?x/g.outCount[i]:null),multiObjective=g.count.every(n=>n>=2);allCulture.push({key,culture,outcomes,multiObjective});const s=staff.get(key);if(!s)continue;coverage.objectiveAndStaff++;const q=pooled.get(key);if(!q)continue;coverage.objectiveStaffAndPooledText++;
  const currentText=annualCurrent.get(key)??null;
  if(currentText)coverage.allWith2026Text++;if(multiObjective)coverage.allWithMultipleObjectiveRows++;if(q.years>=2)coverage.allWithMultipleTextYears++;
  complete.push({key,culture,teacherCount:s[0],structure:s.slice(),v:q.v,currentText:currentText?.v??null,textYears:q.years,multiObjective,outcomes});
 }
 if(complete.length<20)throw Error("insufficient mixed cohort");
 const ranks=midranks(complete.map(x=>x.teacherCount));complete.forEach((x,i)=>x.structure[0]=ranks[i]);
 if(hierarchyOnly)return {featureCount:133,coverage,linkedRows,heldRows,staffValid,staffInvalid,years:a.stats.map(x=>({year:x.year,profiles:x.matchedProfiles,substantive:x.substantive})),hierarchy:hierarchyFromProfiles(allCulture,complete),historicalIdentityConfirmed:false,allYearObjectiveIntegrated:false,allPublicDataIntegrated:false,approvedMembership:null};
 const modes=["culture","cultureStaff","cultureText","allDomain","allDetail"],models=Object.fromEntries(modes.map(mode=>[mode,fitMixed(complete,mode,ks)])),chosen=chooseMixed(models.allDomain);
 if(!chosen)throw Error("no mixed candidate");
 const base=models.culture.find(m=>m.k===chosen.k&&m.best),detail=models.allDetail.find(m=>m.k===chosen.k&&m.best);
 const compare=(subset,useCurrent)=>{if(subset.length<chosen.k*10)return {n:subset.length,ari:null,status:"insufficient_profiles"};const input=subset.map(x=>useCurrent?{...x,v:x.currentText}:x),xs=input.map(x=>mixVector(x,"allDomain")),fit=fitDenseBest(xs,chosen.k)[0];return fit?{n:subset.length,ari:denseARI(fit.labels,subset.map(x=>denseNearest(mixVector(x,"allDomain"),chosen.best.c))),status:"exploratory"}:{n:subset.length,ari:null,status:"no_fit"};};
 return {featureCount:133,years:a.stats.map(x=>({year:x.year,profiles:x.matchedProfiles,substantive:x.substantive})),staffValid,staffInvalid,linkedRows,heldRows,blankRows,coverage,cohort:complete.length,diagnostics:Object.fromEntries(modes.map(mode=>[mode,models[mode].map(({best,...x})=>x)])),selected:{k:chosen.k,screened:chosen.screened,reason:chosen.screened?"highest silhouette among screened domain mixed candidates":"tentative highest silhouette among mixed candidates with min 10",cultureARI:base?denseARI(base.best.labels,chosen.best.labels):null,detailARI:detail?denseARI(detail.best.labels,chosen.best.labels):null,clusters:describeMixed(complete,chosen)},currentTextSensitivity:compare(complete.filter(x=>x.currentText),true),multipleObjectiveSensitivity:compare(complete.filter(x=>x.multiObjective),false),historicalIdentityConfirmed:false,objective2026Integrated:true,officialStaff2026Integrated:true,allYearObjectiveIntegrated:false,allPublicDataIntegrated:false,independentRespondentsConfirmed:false,approvedMembership:null};
}

// Parent is fitted to the entire available complete 2026 culture cohort, not only text-bearing schools.
// Child fits condition on this parent; text absence never implies absence of a school characteristic.
function genericHierarchyFits(xs,ks){
 return ks.map(k=>{
  if(xs.length<k*10)return {k,status:"insufficient_profiles",screened:false};
  const full=fitDenseBest(xs,k);
  if(!full.length)return {k,status:"no_converged_fit",screened:false};
  const best=full[0],seedARI=mean(full.slice(1).map(f=>denseARI(best.labels,f.labels))),resample=[];
  for(const seed of [211,307,401]){
   const ix=denseShuffle(xs.length,denseRng(seed)).slice(0,Math.floor(xs.length*.8));
   const c=denseFit(ix.map(i=>xs[i]),k,seed);
   if(c)resample.push(denseARI(best.labels,xs.map(x=>denseNearest(x,c))));
  }
  const resampleARI=mean(resample),silhouette=sampledSilhouette(xs,best.labels,k),minSize=Math.min(...best.sizes);
  const screened=full.length===3&&resample.length===3&&minSize>=15&&silhouette>=.20&&seedARI!==null&&seedARI>=.60&&resampleARI!==null&&resampleARI>=.60;
  return {k,status:"exploratory",silhouette,seedARI,resampleARI,minSize,maxSize:Math.max(...best.sizes),converged:full.length,resampled:resample.length,screened,best};
 });
}
const slimHierarchy=m=>m.map(({best,...r})=>r);
function childVector(x,mode,useCurrent=false){
 const v=useCurrent?x.currentText:x.v;
 if(!v)throw Error("text unavailable");
 const st=x.structure.map(y=>y/Math.sqrt(3));
 const domains=mentionDomains(v).map(y=>Math.sqrt(y/2));
 const detail=[...v].map(y=>Math.sqrt(y/4)).concat(mentionDomains(v).map(y=>Math.sqrt(y/4)));
 if(mode==="text")return domains;
 if(mode==="staff")return st;
 if(mode==="domainStaff")return st.concat(domains).map(y=>y/Math.sqrt(2));
 if(mode==="detailStaff")return st.concat(detail).map(y=>y/Math.sqrt(2));
 throw Error("unknown mode");
}
function parentOrChildSensitivity(profiles,model,vector,filter){
 const rows=profiles.filter(filter),n=rows.length;
 if(n<model.k*10)return {n,ari:null,status:"insufficient_profiles"};
 const xs=rows.map(vector),f=fitDenseBest(xs,model.k)[0];
 if(!f)return {n,ari:null,status:"no_fit"};
 return {n,ari:denseARI(f.labels,xs.map(x=>denseNearest(x,model.best.c))),status:"exploratory"};
}
function parentDescription(rows){
 return {n:rows.length,culture:cultureLabels.map((label,i)=>({label,mean:mean(rows.map(x=>x.culture[i]))})),outcomes:[0,1].map(i=>{const v=rows.map(x=>x.outcomes[i]).filter(x=>x!==null);return {n:v.length,mean:v.length>=10?mean(v):null};}),multipleObjective:rows.filter(x=>x.multiObjective).length};
}
function childDescription(rows,all){
 const domainMeans=domains.map((domain,i)=>({domain,share:mean(rows.map(x=>mentionDomains(x.v)[i])),difference:mean(rows.map(x=>mentionDomains(x.v)[i]))-mean(all.map(x=>mentionDomains(x.v)[i]))})).sort((a,b)=>b.difference-a.difference);
 const counts=rows.map(x=>x.teacherCount).sort((a,b)=>a-b);
 return {n:rows.length,medianTeachers:counts[Math.floor((counts.length-1)/2)],mentions:domainMeans.slice(0,3),topCodes:codes.map((code,i)=>({code,share:mean(rows.map(x=>x.v[i]))})).sort((a,b)=>b.share-a.share).slice(0,4),multipleTextYears:rows.filter(x=>x.textYears>=2).length,currentText:rows.filter(x=>x.currentText!==null).length};
}
function mentionTags(rows){
 // Nonexclusive relative salience only. Thresholds are explicit research choices, not measurement or publication criteria.
 const dominant=Object.fromEntries(domains.map(d=>[d,0])),anyMention=Object.fromEntries(domains.map(d=>[d,0]));
 let multiple=0,noDominant=0;
 for(const x of rows){const d=mentionDomains(x.v);let n=0;
  for(let j=0;j<d.length;j++){if(d[j]>0)anyMention[domains[j]]++;if(d[j]>=.35){dominant[domains[j]]++;n++;}}
  if(n===0)noDominant++;if(n>1)multiple++;
 }
 return {denominator:rows.length,dominantThreshold:.35,dominant,anyMention,multiple,noDominant,meaning:"mention_share_not_presence_or_quality"};
}
export function hierarchyFromProfiles(parentRows,childRows,{parentKs=[2,3,4,5,6,7,8],childKs=[2,3,4,5,6]}={}){
 if(!Array.isArray(parentRows)||parentRows.length<20||!Array.isArray(childRows)||![parentKs,childKs].every(a=>Array.isArray(a)&&a.length&&new Set(a).size===a.length&&a.every(k=>Number.isSafeInteger(k)&&k>=2&&k<=16)))throw Error("invalid hierarchy input");
 const unit=x=>Number.isFinite(x)&&x>=0&&x<=1;
 const validParent=p=>typeof p?.key==="string"&&p.key.length>0&&Array.isArray(p.culture)&&p.culture.length===4&&p.culture.every(unit)&&Array.isArray(p.outcomes)&&p.outcomes.length===2&&p.outcomes.every(x=>x===null||unit(x))&&typeof p.multiObjective==="boolean";
 if(parentRows.some(p=>!validParent(p))||new Set(parentRows.map(x=>x.key)).size!==parentRows.length||new Set(childRows.map(x=>x.key)).size!==childRows.length)throw Error("invalid parent or duplicate profile");
 const parentMap=new Map(parentRows.map((x,i)=>[x.key,{x,i}]));
 for(const c of childRows){
  const p=parentMap.get(c.key)?.x;
  if(!p||!validParent(c)||c.culture.some((v,i)=>v!==p.culture[i])||!Array.isArray(c.structure)||c.structure.length!==3||!c.structure.every(unit)||!Number.isSafeInteger(c.teacherCount)||c.teacherCount<=0||!c.v||c.v.length!==133||![...c.v].every(unit)||Math.abs([...c.v].reduce((a,b)=>a+b,0)-1)>1e-8||!Number.isSafeInteger(c.textYears)||c.textYears<1||c.textYears>3||!(c.currentText===null||(c.currentText.length===133&&[...c.currentText].every(unit)&&Math.abs([...c.currentText].reduce((a,b)=>a+b,0)-1)<1e-8)))throw Error("invalid matched child");
 }
 const xs=parentRows.map(x=>x.culture),models=genericHierarchyFits(xs,parentKs);
 // Retain the most detailed passing parent (not a forced k); if none pass, report tentative separation.
 const stable=models.filter(m=>m.screened).sort((a,b)=>b.k-a.k),tentative=models.filter(m=>m.best).sort((a,b)=>b.silhouette-a.silhouette||a.k-b.k);
 const chosen=stable[0]??tentative[0];
 if(!chosen)throw Error("no parent fit");
 const parentGroups=Array.from({length:chosen.k},()=>[]),childGroups=Array.from({length:chosen.k},()=>[]);
 parentRows.forEach((x,i)=>parentGroups[chosen.best.labels[i]].push(x));
 childRows.forEach(x=>childGroups[chosen.best.labels[parentMap.get(x.key).i]].push(x));
 let supportedSplits=0,tentativeLeaves=0,supportedLeaves=0,eligibleForSupportedChild=0;
 const parents=parentGroups.map((rows,i)=>{
  const sub=childGroups[i],modes=["text","staff","domainStaff","detailStaff"];
  const modelBy=Object.fromEntries(modes.map(mode=>[mode,sub.length?genericHierarchyFits(sub.map(x=>childVector(x,mode)),childKs):childKs.map(k=>({k,status:"insufficient_profiles",screened:false}))]));
  const compare=modelBy.domainStaff.filter(m=>m.best&&m.minSize>=10).map(m=>{
   const detail=modelBy.detailStaff.find(d=>d.k===m.k&&d.best),alignment=detail?denseARI(m.best.labels,detail.best.labels):null;
   const robust=chosen.screened&&m.screened&&!!detail?.screened&&alignment!==null&&alignment>=.60;
   return {m,alignment,robust};
  });
  const passed=compare.filter(x=>x.robust).sort((a,b)=>b.m.k-a.m.k);
  const best=passed[0]??compare.slice().sort((a,b)=>b.m.silhouette-a.m.silhouette||b.m.resampleARI-a.m.resampleARI||a.m.k-b.m.k)[0]??null;
  if(best?.robust){supportedSplits++;supportedLeaves+=best.m.k;eligibleForSupportedChild+=sub.length;}else supportedLeaves++;
  tentativeLeaves+=best?.m.k??1;
  const bins=best?Array.from({length:best.m.k},()=>[]):[];if(best)sub.forEach((x,j)=>bins[best.m.best.labels[j]].push(x));
  const parent=parentDescription(rows);
  return {...parent,matchedChildProfiles:sub.length,childUnknown:rows.length-sub.length,childModels:Object.fromEntries(modes.map(mode=>[mode,slimHierarchy(modelBy[mode])])),tags:mentionTags(sub),
    childSelection:best?{k:best.m.k,screened:best.robust,domainDetailARI:best.alignment,clusters:bins.map(b=>childDescription(b,sub)).sort((a,b)=>b.n-a.n),currentTextSensitivity:parentOrChildSensitivity(sub,best.m,x=>childVector(x,"domainStaff",true),x=>x.currentText!==null),multipleTextYearSensitivity:parentOrChildSensitivity(sub,best.m,x=>childVector(x,"domainStaff"),x=>x.textYears>=2)}:null};
 }).sort((a,b)=>mean(b.culture.map(x=>x.mean))-mean(a.culture.map(x=>x.mean))).map((x,i)=>({...x,parentCandidate:i+1}));
 const childCohortProjection=parentOrChildSensitivity(childRows,chosen,x=>x.culture,()=>true);
 const repeated=parentOrChildSensitivity(parentRows,chosen,x=>x.culture,x=>x.multiObjective);
 return {parentProfiles:parentRows.length,childProfiles:childRows.length,parentK:chosen.k,parentScreened:chosen.screened,parentSelectionRule:"largest screened k; otherwise provisional highest silhouette",parentDiagnostics:slimHierarchy(models),parentChildCohortSensitivity:childCohortProjection,parentMultipleObjectiveSensitivity:repeated,supportedParentSplits:supportedSplits,tentativeLeafCount:tentativeLeaves,supportedBranchCount:supportedLeaves,profilesEligibleForSupportedChild:eligibleForSupportedChild,parents,conditionalChildResampling:true,fullHierarchyResampling:false,approvedMembership:null};
}
