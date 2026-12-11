// DEV-0713: exact public research-story validator from js/beagu-research-stories-v1.js; parity checked in tests. No private endpoint or AI transmission.
const YEARS=[2023,2024,2025,2026];
const LABELS=['그때, 우리 학교의 모습','시간이 들려주는 변화'];
const KINDS=['원응답 집계','탐색 분석','학교 단위 잠정 비교','교차분석'];
const make=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
const text=(v,max=600)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);
const keys=(o,required,optional=[])=>o&&typeof o==='object'&&!Array.isArray(o)&&required.every(k=>Object.hasOwn(o,k))&&Object.keys(o).every(k=>required.includes(k)||optional.includes(k));
const count=v=>Number.isSafeInteger(v)&&v>=0;
function validCount(o){return keys(o,['numerator','denominator'])&&count(o.numerator)&&count(o.denominator)&&o.denominator>0&&o.numerator<=o.denominator;}
function validEvidence(e){
 if(!keys(e,['kind','source','analysisId','period','sample','method','limitations'],['count','numerator','denominator']))return false;
 if(!KINDS.includes(e.kind)||!text(e.source,300)||!text(e.analysisId,100)||!text(e.period,80)||!text(e.sample,500)||!text(e.method,1200)||!Array.isArray(e.limitations)||e.limitations.length<1||e.limitations.length>8||!e.limitations.every(s=>text(s,900)))return false;
 if(e.count!==undefined&&!validCount(e.count))return false;
 if(e.numerator!==undefined||e.denominator!==undefined)return validCount({numerator:e.numerator,denominator:e.denominator});
 return true;
}
function validStat(s){
 if(!keys(s,['label','value','unit'])||!text(s.label,160)||typeof s.value!=='string'||!/^[-+−]?\d{1,6}(?:\.\d{1,4})?$/.test(s.value)||!['%','%p','점','건','개교'].includes(s.unit))return false;
 const n=Number(s.value.replace('−','-'));
 if(!Number.isFinite(n))return false;
 if(s.unit==='%')return n>=0&&n<=100;
 if(s.unit==='%p')return Math.abs(n)<=100;
 if(s.unit==='점')return Math.abs(n)<=100;
 return Number.isSafeInteger(n)&&n>=0;
}
function validComparison(c){
 return keys(c,['fromLabel','toLabel','from','to','unit'])&&text(c.fromLabel,40)&&text(c.toLabel,40)&&c.unit==='%'&&Number.isFinite(c.from)&&c.from>=0&&c.from<=100&&Number.isFinite(c.to)&&c.to>=0&&c.to<=100;
}
function validCard(c,longitudinal){
 if(!keys(c,['id','title','kicker','summary','stat','teacherQuestion','evidence'],['comparison','count']))return false;
 if(!text(c.id,90)||!text(c.title,150)||!text(c.kicker,100)||!text(c.summary,900)||!text(c.teacherQuestion,500)||!validStat(c.stat)||!validEvidence(c.evidence))return false;
 if(c.comparison!==undefined&&(!longitudinal||!validComparison(c.comparison)))return false;
 if(c.count!==undefined&&!validCount(c.count))return false;
 return !longitudinal||c.evidence.kind==='학교 단위 잠정 비교';
}
function validCards(cards,longitudinal){
 return Array.isArray(cards)&&cards.length>0&&cards.length<=12&&new Set(cards.map(c=>c?.id)).size===cards.length&&cards.every(c=>validCard(c,longitudinal));
}
function valid(d){
 if(!keys(d,['schema','asOf','scope','intro','crossSection','longitudinal'])||d.schema!==1||d.scope!=='public_teacher_research_stories_v1'||!text(d.intro,600)||typeof d.asOf!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.asOf)||!Number.isFinite(Date.parse(d.asOf)))return false;
 if(new Date(d.asOf).toISOString().slice(0,10)!==d.asOf)return false;
 const a=d.crossSection,b=d.longitudinal;
 if(!keys(a,['label','description','years'])||a.label!==LABELS[0]||!text(a.description,600)||!Array.isArray(a.years)||a.years.length!==4)return false;
 if(!a.years.every((y,i)=>keys(y,['year','intro','scopeNote','cards'])&&y.year===YEARS[i]&&text(y.intro,600)&&text(y.scopeNote,900)&&validCards(y.cards,false)))return false;
 return keys(b,['label','description','scopeNote','cards'])&&b.label===LABELS[1]&&text(b.description,600)&&text(b.scopeNote,1200)&&validCards(b.cards,true);
}

// Only explicit national research intents; no school-specific recommendations or inferred trends.
export function researchIntent(input){
 const q=String(input??"").normalize("NFKC").trim().replace(/\s+/g," ");
 if(q.length>300)return null;
 const y=/^(202[3-6])년?\s*(?:교직문화\s*)?(?:연구|연구\s*결과)(?:\s*(?:보여\s*줘|알려\s*줘))?[.!?]?$/u.exec(q);
 if(y)return {kind:"research",year:Number(y[1])};
 if(/^(?:4개년\s*)?교직문화\s*연구(?:\s*결과)?[.!?]?$/u.test(q))return {kind:"researchMenu"};
 if(/^교직문화\s*변화\s*연구[.!?]?$/u.test(q))return {kind:"research",year:"change"};
 return null;
}
export function researchCards(d,year){
 if(!valid(d)||Date.parse(d.asOf)>Date.now()+86400000)throw Error("공개 연구 자료 형식 오류");
 if(!YEARS.includes(year)&&year!=="change")throw Error("연구 연도 오류");
 const group=year==="change"?d.longitudinal:d.crossSection.years.find(x=>x.year===year);
 return {asOf:d.asOf,scope:group.scopeNote,cards:group.cards.map(c=>({
  id:c.id,title:c.title,summary:c.summary,stat:{label:c.stat.label,value:c.stat.value,unit:c.stat.unit},
  evidence:{kind:c.evidence.kind,period:c.evidence.period,sample:c.evidence.sample,source:c.evidence.source,analysisId:c.evidence.analysisId,method:c.evidence.method,limitations:[...c.evidence.limitations]},
  comparison:c.comparison?{fromLabel:c.comparison.fromLabel,toLabel:c.comparison.toLabel,from:c.comparison.from,to:c.comparison.to,unit:c.comparison.unit}:null
 }))};
}
import {PUBLIC_ARTIFACTS,readPublicJson} from "./public-json.mjs";
export const RESEARCH_SOURCE=PUBLIC_ARTIFACTS.research.url;
import {withDeadline} from "./chat-lifecycle.mjs";
async function fetchResearch(fetcher,signal){
 const data=await readPublicJson("research",fetcher,signal);
 if(!valid(data)||Date.parse(data.asOf)>Date.now()+86400000)throw Error("자료 검증 실패");
 return data;
}
let inFlight=null;
export function loadResearch(fetcher=fetch,signal){
 // A chat-scoped request is never shared with a canceled conversation.
 if(signal)return withDeadline(signal,s=>fetchResearch(fetcher,s));
 if(!inFlight){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  inFlight=Promise.resolve().then(async()=>{
   try{
    return await fetchResearch(fetcher,controller.signal);
   }finally{clearTimeout(timer);inFlight=null}
  });
 }
 return inFlight;
}

// DEV-0713: validate the projected public research wire format separately from raw artifacts.
// Reject unexpected fields instead of exposing them to the browser renderer.
export function validProjectedResearchGroup(g,year,now=Date.now()){
 if(!keys(g,['year','asOf','scope','cards'])||g.year!==year||![...YEARS,'change'].includes(year)||!text(g.scope,1200)||typeof g.asOf!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(g.asOf)||!Number.isFinite(Date.parse(g.asOf))||new Date(g.asOf).toISOString().slice(0,10)!==g.asOf||Date.parse(g.asOf)>now+86400000)return false;
 if(!Array.isArray(g.cards)||g.cards.length<1||g.cards.length>12||new Set(g.cards.map(c=>c?.id)).size!==g.cards.length)return false;
 return g.cards.every(c=>keys(c,['id','title','summary','stat','evidence','comparison'])&&text(c.id,90)&&text(c.title,150)&&text(c.summary,900)&&validStat(c.stat)&&keys(c.evidence,['kind','period','sample','source','analysisId','method','limitations'])&&validEvidence(c.evidence)&&(c.comparison===null||(year==='change'&&validComparison(c.comparison)))&&(year!=='change'||c.evidence.kind==='학교 단위 잠정 비교'));
}
