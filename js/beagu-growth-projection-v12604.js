/* v1.26.04 R2: offline projection for complete trusted aggregate inputs. No network/storage/DOM. Production producer not yet connected. */
(function(root){'use strict';root.BeaguGrowthProjection=(function makeProjection(){
"use strict";
const regions=["서울","부산","대구","인천","광주","대전","울산","세종","경기","강원","충북","충남","전북","전남","경북","경남","제주"];
const full=["서울특별시","부산광역시","대구광역시","인천광역시","광주광역시","대전광역시","울산광역시","세종특별자치시","경기도","강원특별자치도","충청북도","충청남도","전북특별자치도","전라남도","경상북도","경상남도","제주특별자치도"];
const aliases=new Map(full.map((s,i)=>[s,regions[i]]));aliases.set("강원도","강원");aliases.set("전라북도","전북");aliases.set("제주도","제주");
const region=s=>regions.includes(s)?s:aliases.get(s)||null;
const idOK=s=>typeof s==="string"&&/^[A-Z0-9]{7}$/.test(s);
const countOK=n=>Number.isSafeInteger(n)&&n>=0;
const revOK=s=>typeof s==="string"&&s.length>0&&s.length<=128&&s.trim()===s;
const order=(a,b)=>b.count-a.count||(a.schoolId<b.schoolId?-1:a.schoolId>b.schoolId?1:0);
// Only for a trusted aggregate producer; expected manifest must be independently supplied by it.
// Scope labels alone are not authentication. Never synthesize them from UI pages.
function project(input){
const {expected,directory,views,likes}=input||{};
if(!expected||!revOK(expected.directoryRevision)||!revOK(expected.snapshotId)||!Array.isArray(expected.schoolIds)||expected.schoolIds.length<17||expected.schoolIds.length>10000||expected.schoolIds.some(id=>!idOK(id))||new Set(expected.schoolIds).size!==expected.schoolIds.length)return null;
const ids=new Set(expected.schoolIds);
if(directory?.scope!=="current_complete_school_visibility_v1"||directory.revision!==expected.directoryRevision||!Array.isArray(directory.rows)||directory.rows.length!==ids.size)return null;
const known=new Set(),visible=new Map(),covered=new Set();
for(const r of directory.rows){
const reg=region(r?.region);
if(!ids.has(r?.schoolId)||known.has(r.schoolId)||!reg||!["public","withdrawn"].includes(r.visibility))return null;
known.add(r.schoolId);covered.add(reg);if(r.visibility==="public")visible.set(r.schoolId,reg);
}
if(covered.size!==regions.length)return null;
function read(e,metric){
if(e?.scope!=="verified_complete_school_counts_v1"||e.metric!==metric||e.snapshotId!==expected.snapshotId||e.directoryRevision!==expected.directoryRevision||!Array.isArray(e.rows)||e.rows.length<visible.size||e.rows.length>known.size)return null;
const seen=new Set(),out=[];
for(const r of e.rows){
const id=r?.school_id,n=r?.[metric];
if(!known.has(id)||seen.has(id)||!countOK(n))return null;
seen.add(id);if(visible.has(id)&&n>0)out.push({schoolId:id,region:visible.get(id),count:n});
}
for(const id of visible.keys())if(!seen.has(id))return null;
return out;
}
const v=read(views,"views"),l=read(likes,"likes");if(!v||!l)return null;
const top=v.sort(order).slice(0,200).map((r,i)=>({...r,rank:i+1}));
const buckets=new Map(regions.map(r=>[r,[]]));for(const row of l)buckets.get(row.region).push(row);
const hearts=[];for(const r of regions)hearts.push(...buckets.get(r).sort(order).slice(0,3).map((x,i)=>({...x,rank:i+1})));
const nationalLikes=l.sort(order).slice(0,3).map((r,i)=>({...r,rank:i+1}));
return {scope:"verified_complete_growth_ranks_v2",nationalLikes,snapshotId:expected.snapshotId,directoryRevision:expected.directoryRevision,views:top,likes:hearts};
}
return Object.freeze({project,normalizeRegion:region});
})();})(globalThis);
