// DEV-0713: public-only deterministic prototype. No LLM, credential or private endpoint.
export const routes=Object.freeze({
  "home": {
    "title": "학교·지역 둘러보기",
    "href": "../../index.html"
  },
  "compare": {
    "title": "학교 비교",
    "href": "../../statistics.html"
  },
  "region": {
    "title": "지역 검색",
    "href": "../../search.html"
  },
  "reports": {
    "title": "교직문화 리포트",
    "href": "../../culture-reports.html"
  },
  "levels": {
    "title": "인증 및 레벨 안내",
    "href": "../../levels.html"
  },
  "survey": {
    "title": "배구지수 조사 참여",
    "href": "../../survey.html"
  },
  "games": {
    "title": "플레이",
    "href": "../../games.html"
  },
  "challenge": {
    "title": "챌린지",
    "href": "../../challenge.html"
  },
  "guide": {
    "title": "배구지수 이용 안내",
    "href": "../../faq.html"
  },
  "research": {
    "title": "조사 방법 및 연구",
    "href": "../../methodology.html"
  }
});
export const topics=Object.freeze({
  "school": "학교·지역",
  "culture": "교직문화",
  "compare": "학교 비교",
  "game": "게임·챌린지",
  "guide": "이용 방법"
});
export function classify(input){
 const q=String(input??"").normalize("NFKC").trim().replace(/\s+/g," ");
 if(!q)return {kind:"empty"};
 if(q.length>300)return {kind:"long"};
 const lookup=q.match(/^(학교|지역)\s*검색\s*[:：]\s*(.+)$/);
 if(lookup)return {kind:"lookup",query:lookup[2].trim(),field:lookup[1]==="학교"?"school":"region"};
 if(/비교/.test(q))return {kind:"route",key:"compare",text:"기존 학교 비교 화면에서 비교할 학교를 선택할 수 있어요. 이 시안에서는 비교 수치를 직접 계산하지 않아요."};
 if(/레벨|인증|승급/.test(q))return {kind:"route",key:"levels",text:"현재 인증·레벨 규칙을 확인하려면 기존 공식 안내를 이용하세요."};
 if(/설문|조사\s*참여/.test(q))return {kind:"route",key:"survey",text:"현재 설문 참여 가능 여부는 기존 조사 화면에서 확인할 수 있어요."};
 if(/챌린지/.test(q))return {kind:"route",key:"challenge",text:"챌린지 화면에서 참여 방법을 확인할 수 있어요."};
 if(/게임|플레이|월드컵|퀴즈/.test(q))return {kind:"route",key:"games",text:"현재 공개된 게임은 플레이 화면에서 확인할 수 있어요."};
 if(/보고서|리포트/.test(q))return {kind:"route",key:"reports",text:"기존 교직문화 리포트 화면에서 공개된 보고서를 살펴보세요."};
 if(/통계|연구|조사\s*방법/.test(q))return {kind:"route",key:"research",text:"조사 방법과 연구 안내를 확인할 수 있어요. 이 시안은 통계 수치를 생성하지 않아요."};
 if(/사용법|이용\s*방법|어떻게\s*쓰/.test(q))return {kind:"route",key:"guide",text:"배구지수 사용법을 확인해 보세요."};
 if(/추천|맞는\s*학교|민주적|자율성|근무환경|점수|순위/.test(q))return {kind:"unsupported",text:"근무환경 조건을 분석하는 AI는 아직 연결되지 않았어요. 기존 학교·지역 피드에서 자료를 살펴보거나, '지역 검색: 부산'처럼 공개 명부를 검색할 수 있어요."};
 return {kind:"unsupported",text:"현재는 기능 안내와 학교·지역 명부 검색을 지원해요. 예: 학교 검색: 유천초 / 지역 검색: 부산 / 학교 비교 방법"};
}

export function publicDirectory(snapshot){
 if(snapshot?.schema_version!==2||snapshot?.source!=="public.schools"||!Array.isArray(snapshot.rows)||snapshot.count!==snapshot.rows.length)throw new Error("공개 명부 형식 불일치");
 const date=Date.parse(snapshot.generated_at);
 if(!Number.isFinite(date)||date>Date.now()+300000||Date.now()-date>7*86400000)throw new Error("공개 명부 갱신 필요");
 const seen=new Set();
 return snapshot.rows.map(row=>{
   if(!Array.isArray(row)||row.length!==5||!/^[A-Z0-9]{7}$/.test(row[0])||typeof row[1]!=="string"||!row[1].trim()||typeof row[2]!=="string"||seen.has(row[0]))throw new Error("공개 명부 행 오류");
   seen.add(row[0]);return {id:row[0],name:row[1],region:row[2],district:typeof row[3]==="string"?row[3]:""};
 });
}

export function lookupSchools(rows,q,field){
 const norm=s=>String(s??"").normalize("NFKC").toLocaleLowerCase("ko-KR").replace(/\s+/g,"");
 const term=norm(q);
 if(!term||term.length>80)return {total:0,items:[]};
 const matched=rows.filter(x=>field==="region"?norm(x.region+" "+x.district).includes(term):norm(x.name).includes(term));
 return {total:matched.length,items:matched.slice(0,12).map(x=>({id:x.id,name:x.name,region:x.region,district:x.district}))};
}

export function schoolLink(id){
 if(!/^[A-Z0-9]{7}$/.test(id))throw new Error("학교코드 오류");
 return "../../school-report.html?school_id="+encodeURIComponent(id);
}

export function pickFeed(selected){
 const feed=[
 {id:"home",topic:"school",title:"다른 학교 살펴보기",note:"학교·지역 탐색 피드"},
 {id:"region",topic:"school",title:"관심 지역 탐색",note:"지역별 학교 찾아보기"},
 {id:"reports",topic:"culture",title:"교직문화 리포트",note:"공개 보고서 살펴보기"},
 {id:"research",topic:"culture",title:"조사 방법과 연구",note:"배구지수 자료의 의미"},
 {id:"compare",topic:"compare",title:"학교 비교하기",note:"기존 비교 화면"},
 {id:"games",topic:"game",title:"플레이",note:"공개 게임"},
 {id:"challenge",topic:"game",title:"챌린지",note:"조사 참여와 함께하기"},
 {id:"guide",topic:"guide",title:"배구지수 활용법",note:"이용 안내"},
 {id:"levels",topic:"guide",title:"레벨 안내",note:"인증과 열람 권한"}
 ];
 const active=new Set(Array.isArray(selected)?selected.filter(x=>Object.hasOwn(topics,x)):[]);
 return feed.map((v,i)=>({...v,priority:active.has(v.topic)?1:0,order:i})).sort((a,b)=>b.priority-a.priority||a.order-b.order);
}

// DEV-0713 stage 5: explicit, page-memory-only topic preferences.
// Never retain raw queries, school identifiers, location, or credentials.
export function interestTopic(intent){
 if(!intent||typeof intent!=="object")return null;
 if(intent.kind==="lookup")return "school";
 if(intent.kind==="compareSchools")return "compare";
 if(intent.kind==="research"||intent.kind==="researchMenu")return "culture";
 if(intent.kind!=="route")return null;
 switch(intent.key){
  case "home":case "region":return "school";
  case "compare":return "compare";
  case "reports":case "research":return "culture";
  case "games":case "challenge":return "game";
  case "guide":case "levels":case "survey":return "guide";
  default:return null;
 }
}
export function createInterests(){
 let enabled=false,revision=0;
 const selected=new Set();
 const valid=id=>typeof id==="string"&&Object.hasOwn(topics,id);
 const snapshot=()=>({enabled,revision,selected:[...selected]});
 return Object.freeze({
  snapshot,
  setConsent(value){
   if(value!==true){enabled=false;selected.clear();revision++}
   else if(!enabled){enabled=true;revision++}
   return snapshot();
  },
  toggle(id){
   if(enabled&&valid(id)){if(selected.has(id))selected.delete(id);else selected.add(id)}
   return snapshot();
  },
  add(id,offerRevision){
   if(enabled&&offerRevision===revision&&valid(id))selected.add(id);
   return snapshot();
  },
  reset(){selected.clear();revision++;return snapshot()}
 });
}
