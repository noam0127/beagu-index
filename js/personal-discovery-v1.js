/* DEV-0622. Device-local, bounded recommendation history; no new server collection. */
(function(root){
'use strict';
const ID=/^[A-Z0-9]{7}$/,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const REGIONS=new Set('서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주 재외한국학교'.split(' '));
const TTL=30*86400000,MAX=32,SEEDS=6,SEP='\u001f';
const good=(v,min=0,max=100)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const text=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);
function regionKey(region,office=''){return REGIONS.has(region)&&(office===''||text(office,120)&&!office.startsWith('__'))?region+SEP+office:null;}
function regionParts(key){if(typeof key!=='string')return null;const p=key.split(SEP);return p.length===2&&regionKey(p[0],p[1])===key?{region:p[0],office:p[1]}:null;}
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function normalizeHistory(raw,now=Date.now()){
 const clean=(rows,valid)=>{const m=new Map();for(const x of Array.isArray(rows)?rows:[]){if(!x||!valid(x.id)||!good(x.at,now-TTL,now+1000))continue;if(!m.has(x.id)||m.get(x.id)<x.at)m.set(x.id,x.at);}return [...m].map(([id,at])=>({id,at})).sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id)).slice(0,MAX);};
 return {schema:1,paused:raw?.paused===true,schools:clean(raw?.schools,x=>typeof x==='string'&&ID.test(x)),regions:clean(raw?.regions,x=>!!regionParts(x))};
}
function addHistory(raw,kind,id,now=Date.now()){
 const h=normalizeHistory(raw,now);if(h.paused||!['schools','regions'].includes(kind)||(kind==='schools'?!ID.test(id):!regionParts(id)))return h;
 h[kind]=[{id,at:now},...h[kind].filter(x=>x.id!==id)].slice(0,MAX);return h;
}
function directoryIndex(data){
 if(data?.schema_version!==2||data.source!=='public.schools'||!Array.isArray(data.rows)||data.count!==data.rows.length||data.count<1||data.count>15000||!Number.isFinite(Date.parse(data.generated_at)))throw Error('DIRECTORY');
 const map=new Map();for(const r of data.rows){if(!Array.isArray(r)||r.length!==5||typeof r[0]!=='string'||!ID.test(r[0])||map.has(r[0])||!text(r[1],120))throw Error('DIRECTORY_ROW');map.set(r[0],{id:r[0],name:r[1],region:REGIONS.has(r[2])?r[2]:'',office:text(r[3],120)?r[3]:'',establishment:text(r[4],40)?r[4]:''});}return map;
}
function stem(s){return String(s||'').normalize('NFKC').replace(/초등학교(?:병설유치원)?$|초등$|초$/,'').replace(/[^\p{L}\p{N}]/gu,'').toLocaleLowerCase('ko');}
function nameSimilarity(a,b){a=stem(a);b=stem(b);if(!a||!b)return null;if(a===b)return 1;if(Math.min(a.length,b.length)<2)return 0;if(a.includes(b)||b.includes(a))return .85;const grams=s=>new Set(Array.from({length:s.length-1},(_,i)=>s.slice(i,i+2)));const x=grams(a),y=grams(b);let n=0;for(const g of x)if(y.has(g))n++;return 2*n/(x.size+y.size);}
const sizeSimilarity=(a,b)=>good(a,0,100000)&&good(b,0,100000)?Math.exp(-Math.abs(Math.log((a+25)/(b+25)))):null;
function historicalMean(index,id){const p=index?.get(id)?.percentiles;if(!Array.isArray(p))return null;const v=p.slice(0,3).filter(n=>good(n));return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;}
const pctSimilarity=(a,b)=>good(a)&&good(b)?1-Math.abs(a-b)/100:null;
function diversity(rows,seed){
 const ranked=[...rows].sort((a,b)=>b.score-a.score||hash(seed+'|'+a.id)-hash(seed+'|'+b.id)||a.id.localeCompare(b.id));
 const explore=[...rows].sort((a,b)=>hash(seed+'|explore|'+a.id)-hash(seed+'|explore|'+b.id)||a.id.localeCompare(b.id));
 let ri=0,ei=0;const seen=new Set(),out=[];
 while(out.length<rows.length){const exploratory=out.length%5===4;let x;if(exploratory){while(ei<explore.length&&seen.has(explore[ei].id))ei++;x=explore[ei++];}if(!x){while(ri<ranked.length&&seen.has(ranked[ri].id))ri++;x=ranked[ri++];}if(!x)break;if(seen.has(x.id))continue;seen.add(x.id);out.push(exploratory?{...x,reason:'다른 학교·지역도 둘러보기'}:x);}
 return out;
}
function rankSchools({directory,basics=new Map(),historyIndex=new Map(),history,level=0,protectedMatches=new Map(),seed='',now=Date.now()}){
 const h=normalizeHistory(history,now),active=h.paused?[]:h.schools.filter(x=>directory.has(x.id)),anchors=active.slice(0,SEEDS),excluded=new Set(active.map(x=>x.id)),regionSeeds=h.paused?[]:h.regions.slice(0,SEEDS).map(x=>regionParts(x.id));
 const rows=[];for(const s of directory.values()){if(excluded.has(s.id))continue;const n=basics.get(s.id)?.student_count,mean=level>=1?historicalMean(historyIndex,s.id):null;let score=0,reason='전국의 학교를 둘러보세요';
  for(let i=0;i<anchors.length;i++){const a=directory.get(anchors[i].id),factor=1/(1+i*.22);
   const ns=nameSimilarity(a.name,s.name),ss=sizeSimilarity(basics.get(a.id)?.student_count,n),hs=level>=1?pctSimilarity(historicalMean(historyIndex,a.id),mean):null;
   const parts=[[ns!==null&&ns>=.35?ns*3:0,'이름이 비슷한 학교'],[ss!==null&&ss>=.55?ss*3:0,'규모가 비슷한 학교'],[hs!==null&&hs>=.65?hs*3:0,'역대 배구지수가 비슷한 학교'],[a.region&&a.region===s.region?1:0,'관심 지역의 학교']];
   const v=parts.reduce((sum,x)=>sum+x[0],0)*factor;if(v>score){score=v;reason=parts.sort((x,y)=>y[0]-x[0])[0][1];}
  }
  if(regionSeeds.some(r=>r&&s.region===r.region&&(!r.office||s.office===r.office))&&score<2){score=2;reason='관심 지역의 학교';}
  if(level===2&&!h.paused&&anchors.length){const p=protectedMatches.get(s.id);if(Array.isArray(p)&&p.some(x=>x==='current'||x==='mbti')){score+=4+(p.includes('current')&&p.includes('mbti')?2:0);reason=p.includes('current')&&p.includes('mbti')?'현재 지수와 응답 유형이 비슷한 학교':p.includes('mbti')?'응답 유형이 비슷한 학교':'2026 배구지수가 비슷한 학교';}}
  rows.push({...s,students:good(n,0,100000)?n:null,score,reason});
 }return diversity(rows,seed);
}
const REGION_METRICS=Object.freeze([['student_count',100000],['teacher_total',10000],['male_teacher_ratio',100],['second_grade_teacher_ratio',100]]);
function makeRegions(directory,basics=new Map(),historyIndex=new Map(),level=0){
 const m=new Map();
 for(const s of directory.values()){for(const office of s.office?['',s.office]:['']){const id=regionKey(s.region,office);if(!id)continue;let r=m.get(id);if(!r){r={id,region:s.region,office,name:office||s.region,count:0,facts:Object.fromEntries(REGION_METRICS.map(([k])=>[k,{sum:0,n:0}])),years:Array.from({length:3},()=>({sum:0,n:0})),pctTotal:0,pctN:0};m.set(id,r);}r.count++;
  const profile=basics.get(s.id);for(const [k,max] of REGION_METRICS){const v=profile?.[k];if(good(v,0,max)){r.facts[k].sum+=v;r.facts[k].n++;}}
  if(level>=1){const vals=historyIndex.get(s.id)?.percentiles;for(let i=0;i<3;i++)if(good(vals?.[i])){r.years[i].sum+=vals[i];r.years[i].n++;}
   const p=historicalMean(historyIndex,s.id);if(good(p)){r.pctTotal+=p;r.pctN++;}}
 }}
 return new Map([...m].map(([id,r])=>{const facts=Object.fromEntries(REGION_METRICS.map(([k])=>[k,{value:r.facts[k].n?r.facts[k].sum/r.facts[k].n:null,n:r.facts[k].n}]));return [id,{id,region:r.region,office:r.office,name:r.name,count:r.count,facts,students:facts.student_count.value,studentsN:facts.student_count.n,mean:r.pctN>=5?r.pctTotal/r.pctN:null,meanN:r.pctN>=5?r.pctN:null,years:r.years.map(y=>({value:y.n>=5?y.sum/y.n:null,n:y.n>=5?y.n:null}))}];}));
}
function leaderIndex(data,now=Date.now()){
 const out=new Map(),bad=new Set();
 if(data?.schema!==1||data.scope!=='verified_public_official_observations_partial'||!Array.isArray(data.rows)||data.rows.length>500)return out;
 for(const r of data.rows){const id=regionKey(r?.region,r?.office);const d=typeof r?.confirmedOn==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.confirmedOn)?Date.parse(r.confirmedOn):NaN;
  if(!id||!text(r.name,40)||r.role!==(r.office?'education_office_head':'superintendent')||!['INCUMBENT','ACTING'].includes(r.occupancy)||!Number.isFinite(d)||d>now+86400000||now-d>90*86400000||typeof r.source!=='string'||!/^https:\/\/[a-z0-9.-]+(?:\/|$)/i.test(r.source))continue;
  if(out.has(id)){bad.add(id);continue;}out.set(id,{name:r.name,role:r.role,occupancy:r.occupancy,confirmedOn:r.confirmedOn,source:r.source});
 }for(const id of bad)out.delete(id);return out;
}
function rankRegions({regions,directory,history,level=0,seed='',now=Date.now()}){
 const h=normalizeHistory(history,now),explicit=h.paused?[]:h.regions.filter(x=>regions.has(x.id)),schoolSeeds=h.paused?[]:h.schools.slice(0,SEEDS).flatMap(x=>{const s=directory.get(x.id);return s?[regionKey(s.region,s.office),regionKey(s.region)].filter(k=>regions.has(k)).map(id=>({id,at:x.at})):[];});
 const anchors=[...new Map([...explicit,...schoolSeeds].map(x=>[x.id,x])).values()].sort((a,b)=>b.at-a.at).slice(0,SEEDS),excluded=new Set(explicit.map(x=>x.id));
 const rows=[];for(const r of regions.values()){if(excluded.has(r.id))continue;let score=0,reason='전국의 지역을 둘러보세요';for(let i=0;i<anchors.length;i++){const a=regions.get(anchors[i].id),s=sizeSimilarity(a.count,r.count),t=sizeSimilarity(a.students,r.students),p=level>=1?pctSimilarity(a.mean,r.mean):null;const parts=[[a.region===r.region?2.5:0,'관심 시도의 지역'],[s!==null&&s>=.6?s*2:0,'학교 수가 비슷한 지역'],[t!==null&&t>=.6?t*3:0,'학교 규모가 비슷한 지역'],[p!==null&&p>=.65?p*3:0,'역대 배구지수가 비슷한 지역']];const v=parts.reduce((sum,x)=>sum+x[0],0)/(1+i*.22);if(v>score){score=v;reason=parts.sort((x,y)=>y[0]-x[0])[0][1];}}
 rows.push({...r,score,reason});}return diversity(rows,seed);
}
const core=Object.freeze({ID,UUID,regionKey,regionParts,normalizeHistory,addHistory,directoryIndex,nameSimilarity,sizeSimilarity,historicalMean,rankSchools,makeRegions,rankRegions,leaderIndex,hash});
if(typeof module!=='undefined'&&module.exports)module.exports=core;if(!root||!root.document)return;
root.BeaguPersonalFeedCore=core;if(root.BeaguPersonalFeedHistory)return;
const keyPrefix='beagu-personal-feed-v1:';
function key(){try{const v=root.localStorage.getItem('beagu-visitor-v1');return UUID.test(v||'')?keyPrefix+v:null;}catch{return null;}}
let memory=normalizeHistory(null),lastKey=null;
function read(){const k=key();if(k!==lastKey){memory=normalizeHistory(null);lastKey=k;}if(!k)return memory;try{const value=root.localStorage.getItem(k);memory=normalizeHistory(value?JSON.parse(value):null);const cleaned=JSON.stringify(memory);if(value&&cleaned!==value)root.localStorage.setItem(k,cleaned);return memory;}catch{return memory;}}
function write(h){const k=key();memory=normalizeHistory(h);lastKey=k;if(k){try{root.localStorage.setItem(k,JSON.stringify(memory));}catch{}}root.dispatchEvent(new Event('beagu:personal-feed-history'));return memory;}
function record(kind,id){const h=read();if(h.paused||!key())return;const last=h[kind][0];if(last?.id===id&&Date.now()-last.at<1000)return;write(addHistory(h,kind,id));}
root.BeaguPersonalFeedHistory=Object.freeze({read,recordSchool:id=>{if(typeof id==='string'&&ID.test(id))record('schools',id);},recordRegion:(region,office='')=>{const id=regionKey(region,office);if(id)record('regions',id);},clear:()=>write({paused:read().paused}),setPaused:paused=>write({...read(),paused:paused===true}),seed:()=>{const k=key();return String(hash(k||'anonymous'))+'|'+new Date(Date.now()+9*3600000).toISOString().slice(0,10);},ownsKey:k=>typeof k==='string'&&k===key()});
})(typeof window!=='undefined'?window:null);
