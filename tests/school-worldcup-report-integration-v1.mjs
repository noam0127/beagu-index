// Synthetic fixture only. Runs in Node mock DOM or browser with an attached DOM. Never calls production.
import {mountReportWorldCupHost} from "../js/school-worldcup-report-host-v1.mjs";
import {createSchoolWorldCupService} from "../lib/school-worldcup-service-v1.mjs";
import {createWorldCupActionHandler} from "../supabase/functions/_shared/school-worldcup-action-v1.mjs";

function makeMockDocument(){
 class El{
  constructor(tag,doc){this.tagName=tag.toUpperCase();this.ownerDocument=doc;this.children=[];this.attrs={};this.handlers={};this.disabled=false;this.hidden=false;this._text=""}
  set textContent(v){this._text=String(v);this.children=[]}
  get textContent(){return this._text+this.children.map(e=>e.textContent).join("")}
  append(...els){this.children.push(...els)}
  replaceChildren(...els){this._text="";this.children=els}
  setAttribute(k,v){this.attrs[k]=String(v)}
  getAttribute(k){return this.attrs[k]??null}
  addEventListener(k,v){this.handlers[k]=v}
  focus(){this.ownerDocument.focused=this}
  click(){if(!this.disabled)this.handlers.click?.()}
 }
 const doc={createElement:tag=>new El(tag,doc)};return doc;
}
async function runReportIntegration(doc=makeMockDocument()){
 let n=0;const ok=(v,label)=>{if(!v)throw Error("ASSERT: "+label);n++};const eq=(a,b,label)=>ok(JSON.stringify(a)===JSON.stringify(b),label);
 const clone=x=>JSON.parse(JSON.stringify(x));
 const tokenA="a".repeat(64),tokenB="b".repeat(64),hashA="c".repeat(64),hashB="d".repeat(64);
 const types=Array.from({length:64},(_,i)=>({id:"fixture-"+i,name:"합성 유형 "+i,culture:"합성 문화 "+i,schoolIds:["S"+String(i+1).padStart(6,"0")],rawAnswer:"PRIVATE_FIXTURE_ONLY"}));
 types[0].schoolIds.push("S000101","S000102");types[0].strengthCodes=["teacher_autonomy"];types[0].concernCodes=["water_leaks"];
 let data={catalog:{status:"approved",version:"fixture-v1",types},games:{},events:{},trophies:{}},queue=Promise.resolve(),serial=0,enabled=true,releaseReady=false;
 const actors={[hashA]:{level:2,ownerKey:"actor-a"},[hashB]:{level:2,ownerKey:"actor-b"}};
 const store={withAuthorizedTransaction(credential,fn){
  const exec=async()=>{const draft=clone(data),actor=actors[credential];const tx={actor,
   readActiveCatalog:()=>draft.catalog,readGame:()=>draft.games[actor.ownerKey]??null,
   createGame:g=>{if(draft.games[actor.ownerKey])throw Error("GAME_EXISTS");draft.games[actor.ownerKey]=clone(g)},
   saveGame:g=>{draft.games[actor.ownerKey]=clone(g)},
   awardOnce:p=>{if(draft.events[p.eventKey])return draft.events[p.eventKey];for(const a of p.awards)draft.trophies[a.schoolId]=(draft.trophies[a.schoolId]||0)+a.delta;return draft.events[p.eventKey]={status:"awarded",eventKey:p.eventKey,schoolCount:p.schoolCount}}
  };const v=await fn(tx);if(actors[credential]?.level!==2)throw Error("LEVEL2_REQUIRED");data=draft;return v};
  const r=queue.then(exec);queue=r.catch(()=>{});return r;
 }};
 const service=createSchoolWorldCupService({store,newGameId:()=>"fixture-game-"+(++serial),randomInt:max=>max-1});
 const action=createWorldCupActionHandler({enabled:()=>enabled,service,hashSession:async t=>t===tokenA?hashA:hashB});
 const root=doc.createElement("div");if(doc.body)doc.body.append(root);
 let ctx={schoolId:"A123456",level:0,token:""},requests=[],wires=[],loseNext=false,delayNext=null,denyNext=false;
 const fetchImpl=async(url,opts)=>{
  const body=JSON.parse(opts.body),token=opts.headers["X-Beagu-Session"];
  requests.push({body,url,token});
  const delay=delayNext;delayNext=null;
  const lose=loseNext;loseNext=false;const deny=denyNext;denyNext=false;
  const result=await action.handle({body,sessionToken:token,verifiedSession:deny?null:{access_level:2,expires_at:new Date(Date.now()+3600000).toISOString()}});
  wires.push(result.body);
  if(delay)await delay.p;
  if(lose)throw Error("synthetic response lost after commit");
  return {status:result.status,ok:result.status===200,json:async()=>clone(result.body)};
 };
 const host=mountReportWorldCupHost(root,{readContext:()=>ctx,readReleaseReady:()=>releaseReady,fetchImpl});
 const all=e=>[e,...Array.from(e.children).flatMap(all)];
 const find=(text)=>all(root).find(e=>(e.tagName==="BUTTON"||e.tagName==="A")&&e.textContent===text);
 const settle=async()=>{for(let i=0;i<64;i++)await Promise.resolve()};
 const click=async(text)=>{const b=find(text);if(!b)throw Error("missing "+text);b.click();await settle()};
 try{
  host.sync();ok(root.hidden&&requests.length===0,"closed gate no requests");
  releaseReady=true;host.sync();ok(!root.hidden&&!!find("이상형 월드컵 참여하기 · Lv.2 필요"),"level 0 guidance");ok(requests.length===0,"locked no requests");
  ctx={...ctx,level:2,token:tokenA};host.sync();ok(!!find("이상형 월드컵 시작하기"),"authorized entry");
  await click("이상형 월드컵 시작하기");eq(requests[0].body,{action:"school_worldcup_open"},"one click authoritative open");ok(root.textContent.includes("64강 · 1/32"),"first match shown");
  ok(root.textContent.includes("교사의 자율성 존중")&&root.textContent.includes("천장·벽체 누수"),"approved trait labels");
  ok(!root.textContent.includes("PRIVATE_FIXTURE_ONLY")&&!root.textContent.includes(tokenA),"private data excluded");
  await click("이 유형 선택");eq(data.games["actor-a"].choices.length,1,"first choice");
  await click("학교 상세카드로 돌아가기");ok(!!find("이상형 월드컵 시작하기"),"return");
  await click("이상형 월드컵 시작하기");ok(root.textContent.includes("64강 · 2/32")&&serial===1,"same game resumed");
  loseNext=true;const before=requests.length;await click("이 유형 선택");eq(requests.length,before+1,"no auto replay after uncertain request");eq(data.games["actor-a"].choices.length,2,"lost response committed once");
  ok(!!find("진행 상태 다시 확인"),"uncertain status asks to resume");await click("진행 상태 다시 확인");ok(root.textContent.includes("64강 · 3/32"),"authoritative resume");
  for(let i=2;i<63;i++){await click("이 유형 선택");eq(data.games["actor-a"].choices.length,i+1,"selection "+(i+1));if(i<62)eq(Object.keys(data.events).length,0,"no premature reward "+(i+1))}
  ok(root.textContent.includes("내가 꿈꾸는 학교 유형")&&root.textContent.includes("3개 학교에 트로피가 지급되었습니다"),"final receipt shown");
  eq(data.trophies,{S000001:1,S000101:1,S000102:1},"three winning fixture schools +1");eq(Object.keys(data.events).length,1,"single award event");
  await click("학교 상세카드로 돌아가기");await click("이상형 월드컵 시작하기");eq(Object.keys(data.events).length,1,"reopening cannot duplicate award");ok(root.textContent.includes("3개 학교에 트로피가 지급되었습니다"),"completed game resumed");
  ctx={...ctx,schoolId:"B123456"};host.sync();await click("이상형 월드컵 시작하기");eq(serial,1,"school entry does not create separate game");
  ok(requests.every(r=>!JSON.stringify(r.body).includes("A123456")&&!JSON.stringify(r.body).includes("B123456")&&!JSON.stringify(r.body).includes(r.token)&&!r.url.includes(r.token)),"no school context or token in request body/URL");
  ok(wires.every(w=>!JSON.stringify(w).includes("schoolIds")&&!JSON.stringify(w).includes("PRIVATE_FIXTURE_ONLY")&&!JSON.stringify(w).includes("ownerKey")),"wire privacy");
  ctx={...ctx,level:1,token:tokenA};host.sync();ok(!root.textContent.includes("합성 유형")&&!!find("이상형 월드컵 참여하기 · Lv.2 필요"),"downgrade clears");
  ctx={...ctx,level:2,token:tokenB};host.sync();
  let resolve;delayNext={p:new Promise(r=>{resolve=r})};const staleStart=find("이상형 월드컵 시작하기");staleStart.click();await settle();
  ctx={...ctx,level:0,token:""};host.sync();resolve();await settle();ok(!root.textContent.includes("합성 유형")&&!!find("이상형 월드컵 참여하기 · Lv.2 필요"),"late response after downgrade discarded");
  ctx={...ctx,level:2,token:tokenB};host.sync();await click("이상형 월드컵 시작하기");ok(root.textContent.includes("64강 · 1/32"),"separate authorized user");
  data.catalog.status="withdrawn";await click("이 유형 선택");ok(root.textContent.includes("검증된 학교 유형이 아직 준비되지 않았습니다")&&!root.textContent.includes("합성 유형"),"server catalog withdrawal clears view");
  releaseReady=false;host.sync();ok(root.hidden&&root.textContent==="","release withdrawn host hidden");
  releaseReady=true;data.catalog.status="approved";host.sync();denyNext=true;await click("이상형 월드컵 시작하기");ok(root.hidden,"401 clears host");
  host.sync();ok(!!find("이상형 월드컵 참여하기 · Lv.2 필요"),"denied token not re-enabled");
  host.destroy();ok(root.hidden&&root.textContent==="","destroy clears");eq(Object.keys(data.events).length,1,"all lifecycle operations preserve one award");
  return n;
 }finally{host.destroy();if(typeof root.remove==="function")root.remove()}
}

export {runReportIntegration};
if(typeof document==="undefined")console.log("Report World Cup integrated: "+await runReportIntegration()+" assertions passed (mock DOM/HTTP/transaction)");
