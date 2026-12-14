import {researchEdition} from './research-edition.mjs';
import {routes,navigationGroups,topics,classify,publicDirectory,lookupSchools,schoolLink,pickFeed,createInterests,interestTopic} from "./core.mjs";
import {parseNatural,exactSchoolCandidates,comparisonLink,sourceDate} from "./query.mjs";
import {researchIntent,researchCards,loadResearch,RESEARCH_SOURCE} from "./research.mjs";
import {createChatScope,withDeadline} from "./chat-lifecycle.mjs";
import {assertDirectoryFreshness,DirectoryFreshnessError,lookupHandoff,regionStoryHandoff} from "./directory-handoff.mjs";
import {readPublicJson} from "./public-json.mjs";
import {installMobileViewport} from "./mobile-shell.mjs";
import {createPreferencePanel} from "./preference-panel.mjs";
import {createIntelligencePanel} from "./intelligence-panel.mjs";
import {createPreferenceBridge} from "./preference-bridge.mjs";
import {createHistoryPanel} from "./history-panel.mjs";
import {createIntelligenceBrowserSession} from "./intelligence-browser-session.mjs";
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const conversation=$("conversation"),question=$("question"),send=$("send");
const interests=createInterests();
let accountPanel=null,historyPanel=null;
const chatScope=createChatScope();
let pending=false,pendingNode=null,directoryCache=null,directoryAt=0;
installMobileViewport();
let httpIntelligence=null;
let intelligencePanel=createIntelligencePanel({root:$("intelligencePanel")});
// Explicit future host injection only. No endpoint or token is mounted by the preview.
export function connectVerifiedIntelligence({request,watch,isCurrent}={}){
 if(httpIntelligence||typeof request!=="function"||typeof isCurrent!=="function"||typeof watch!=="function")throw Error("verified adapter required");
 intelligencePanel.dispose();intelligencePanel=createIntelligencePanel({root:$("intelligencePanel"),request,watch,isCurrent});
 return intelligencePanel;
}
// Explicit candidate mount only. A deployment host must supply the approved
// HTTPS origin, existing token reader and verifier; never infer these from the URL.
export function connectVerifiedIntelligenceHttp({endpointOrigin,readToken,verify,fetcher}={}){
 if(httpIntelligence)throw Error("intelligence HTTP already connected");
 let panel=null;
 const session=createIntelligenceBrowserSession({endpointOrigin,readToken,verify,fetcher,onLease:grant=>{
  if(grant)panel?.attach(grant);else panel?.detach();
 }});
 panel=connectVerifiedIntelligence({request:session.request,watch:session.watch,isCurrent:session.isCurrent});
 const button=$("intelligenceAuthenticate"),note=$("intelligenceConnectionNote"),off=[];
 const listen=(target,event,fn)=>{target.addEventListener(event,fn);off.push(()=>target.removeEventListener(event,fn))};
 const revoke=()=>session.revoke();
 for(const event of ["beagu:level-state-change","beagu:level-state-updated","beagu:participation-logged-out","beagu:challenge-access-revoked","pagehide","focus"])listen(window,event,revoke);
 listen(window,"pageshow",e=>{if(e.persisted)revoke()});
 listen(window,"storage",e=>{if(e.key===null||e.key==="beagu-level-session-v1")revoke()});
 listen(document,"visibilitychange",revoke);
 button.hidden=false;
 note.textContent="승인 근거 조회 후보 연결 · 선택한 자료만 서버에서 확인합니다. 일반 채팅 질문은 전송하지 않아요. 생성형 AI는 미연결 상태입니다.";
 button.onclick=async()=>{button.disabled=true;try{await session.revalidate()}finally{button.disabled=false}};
 const bridge=Object.freeze({revalidate:session.revalidate,dispose(){
  if(httpIntelligence!==bridge)return;
  off.forEach(f=>f());session.dispose();panel.dispose();
  button.onclick=null;button.hidden=true;button.disabled=false;
  note.textContent="개발 미리보기 · 생성형 AI나 실제 서버가 연결된 상태가 아닙니다.";
  httpIntelligence=null;intelligencePanel=createIntelligencePanel({root:$("intelligencePanel")});
 }});
 httpIntelligence=bridge;return bridge;
}
function routeLink(key,label){
 if(!Object.hasOwn(routes,key))throw Error("unknown route");
 const r=routes[key],a=el("a",label??r.title);a.href=r.href;
 if(key==="community"){a.target="_blank";a.rel="noopener noreferrer";a.setAttribute("aria-label",a.textContent+" (외부 사이트, 새 탭)")}
 return a
}
function renderNavigation(){
 $("existingNav").replaceChildren(...navigationGroups.map(group=>{
  const section=el("section");section.append(el("h3",group.title));
  const links=el("div",undefined,"existing-nav-links");
  for(const key of group.keys)links.append(routeLink(key));
  section.append(links);return section;
 }));
}
function append(role,text){const n=el("div",undefined,"message "+role);n.append(el("p",text));conversation.append(n);if(!$("chat").hidden)n.scrollIntoView({block:"nearest",inline:"nearest"});return n}
function removeOffers(){conversation.querySelectorAll("[data-interest-offer]").forEach(n=>n.remove())}
function renderFeed(){
 const state=interests.snapshot();
 $("interestConsent").checked=state.enabled;
 $("resetTopics").disabled=!state.enabled;
 $("interestStatus").textContent=state.enabled?(state.selected.length?"선택한 관심 주제 "+state.selected.length+"개를 먼저 표시해요.":"아직 선택한 관심 주제가 없어요."):"개인화 꺼짐 · 기본 콘텐츠 순서";
 $("topics").replaceChildren(...Object.entries(topics).map(([id,label])=>{
   const b=el("button",label);b.type="button";b.disabled=!state.enabled;b.setAttribute("aria-pressed",String(state.selected.includes(id)));b.onclick=()=>{interests.toggle(id);renderFeed();$("topics").querySelectorAll("button")[Object.keys(topics).indexOf(id)]?.focus()};return b
 }));
 $("feed").replaceChildren(...pickFeed(accountPanel?accountPanel.snapshot().selected:state.selected).map(item=>{
  const a=routeLink(item.id,item.title);a.className="feed-item";a.append(el("small",item.note));return a
 }));
}
function offerInterest(intent){
 if(accountPanel)return;
 const state=interests.snapshot(),id=interestTopic(intent);
 if(!state.enabled||!id||state.selected.includes(id))return;
 removeOffers();
 const box=el("div",undefined,"message assistant");box.dataset.interestOffer="";
 const button=el("button",topics[id]+" 관심 주제에 추가");button.type="button";
 button.onclick=()=>{
  const after=interests.add(id,state.revision);
  if(!after.enabled||after.revision!==state.revision||!after.selected.includes(id))return;
  box.replaceChildren(el("p",topics[id]+" 주제를 둘러보기에서 먼저 표시해요."));
  // Keep confirmation inside the removable offer so withdrawal clears it too.
  const go=el("button","둘러보기 열기");go.type="button";go.onclick=()=>showTab("browse");box.append(go);
  renderFeed();
  go.focus();
 };
 box.append(el("p","이 주제를 둘러보기에서 먼저 보고 싶나요?"),button);conversation.append(box);
}
function showTab(tab){
 if(!["chat","browse"].includes(tab))return;
 const leaving=$(tab==="chat"?"browse":"chat"),moveFocus=!leaving.hidden&&leaving.contains(document.activeElement);
 $("chat").hidden=tab!=="chat";$("browse").hidden=tab!=="browse";
 document.querySelectorAll("[data-tab]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.tab===tab)));
 if(tab==="browse")renderFeed();
 if(moveFocus)$(tab==="chat"?"chatTitle":"browseTitle").focus({preventScroll:true});
}
function busy(value){
 const cancel=$("cancelLookup"),restoreFocus=!value&&document.activeElement===cancel;
 pending=value;send.disabled=value;cancel.hidden=!value;
 if(!value)pendingNode=null;
 document.querySelectorAll("[data-question]").forEach(b=>b.disabled=value);
 if(restoreFocus&&!$("chat").hidden)send.focus({preventScroll:true});
}
async function directory(ticket){
 if(directoryCache&&Date.now()-directoryAt<=300000){
  try{assertDirectoryFreshness(directoryCache.generatedAt);return directoryCache}catch{/* Never revive a snapshot across its freshness deadline. */}
 }
 directoryCache=null;directoryAt=0;
 const snapshot=await withDeadline(ticket.signal,async signal=>{
  const data=await readPublicJson("directory",fetch,signal);
  return {rows:publicDirectory(data),generatedAt:data.generated_at};
 });
 if(chatScope.isCurrent(ticket)){directoryCache=snapshot;directoryAt=Date.now()}
 return snapshot;
}
function appendHandoff(node,intent,snapshot){
 const handoff=lookupHandoff(intent,snapshot),a=el("a",handoff.label);a.href=handoff.href;node.append(a,el("small",handoff.note));
 const story=regionStoryHandoff(intent,snapshot);
 if(story){
  const link=el("a",story.label);link.href=story.href;
  const note=el("small",story.note);
  function recheck(event){
   if(regionStoryHandoff(intent,snapshot)?.href===story.href)return;
   event.preventDefault();link.remove();note.textContent="공개 명부가 오래되어 지역 이야기 자동 연결을 중단했어요. 다시 검색해 주세요.";
   note.setAttribute("role","status");
  }
  link.addEventListener("click",recheck);link.addEventListener("auxclick",recheck);
  node.append(link,note);
 }
}
function appendSchool(node,row){
 const a=el("a",row.name);a.href=schoolLink(row.id);a.append(el("small",[row.region,row.district].filter(Boolean).join(" · ")));node.append(a)
}
function renderComparison(node,intent,pair){
 node.replaceChildren(el("p",pair.map(r=>r.name+" ("+r.region+" "+r.district+")").join(" · ")));
 pair.forEach(row=>appendSchool(node,row));
 node.append(el("p",intent.year?intent.year+"년 비교표를 열 수 있어요.":"비교할 연도를 선택해 주세요."));
 for(const year of intent.year?[intent.year]:[2026,2025,2024,2023]){
   const a=el("a",year+"년 학교 비교 열기");a.href=comparisonLink(pair.map(r=>r.id),year);node.append(a)
 }
 node.append(el("small","기존 비교 화면에서 자료 보유 여부와 현재 인증 권한을 확인합니다. 이 대화에서는 조사 수치를 읽거나 계산하지 않아요."));
}
function appendCompare(node,intent,snapshot){
 const groups=intent.names.map(name=>exactSchoolCandidates(snapshot.rows,name));
 if(groups.some(g=>!g.length||g.length>12)){
   node.replaceChildren(el("p","학교를 확인하지 못했거나 후보가 너무 많아요. 임의로 선택하지 않을게요. 시도를 붙여 질문하거나 기존 비교 화면을 이용하세요."));
   groups.forEach((g,i)=>{node.append(el("small",intent.names[i]+": "+g.length+"개 일치"));g.slice(0,12).forEach(row=>appendSchool(node,row))});
   node.append(routeLink("compare"));return;
 }
 if(groups.every(g=>g.length===1)){
   const pair=groups.map(g=>g[0]);
   if(pair[0].id===pair[1].id){node.replaceChildren(el("p","같은 학교가 선택됐어요. 다른 학교명을 함께 입력해 주세요."));node.append(routeLink("compare"));return}
   renderComparison(node,intent,pair);return;
 }
 node.replaceChildren(el("p","같은 이름의 학교가 있어요. 비교할 학교를 직접 선택해 주세요."));
 const selected=groups.map(g=>g.length===1?g[0]:null);
 const controls=el("div"),status=el("small");status.setAttribute("role","status");
 const confirm=el("button","선택한 학교 비교");confirm.type="button";
 function refresh(){
   confirm.disabled=!selected.every(Boolean)||selected[0].id===selected[1].id;
   status.textContent=selected.every(Boolean)&&selected[0].id===selected[1].id?"서로 다른 학교를 선택해 주세요.":"";
 }
 groups.forEach((group,i)=>{
   const choices=el("div",undefined,"intelligence-school-choices");
   choices.setAttribute("role","group");choices.setAttribute("aria-label",(i+1)+"번째 비교 학교");
   choices.append(el("small",(i+1)+"번째 학교"));
   const buttons=group.map(row=>{
     const b=el("button",[row.name,row.region,row.district].filter(Boolean).join(" · "));
     b.type="button";b.setAttribute("aria-pressed",String(selected[i]?.id===row.id));b.dataset.compareChoice=String(i);
     b.addEventListener("click",()=>{
       selected[i]=row;
       buttons.forEach((button,j)=>button.setAttribute("aria-pressed",String(group[j].id===row.id)));
       refresh();
     });
     choices.append(b);return b;
   });
   controls.append(choices);
 });
 confirm.addEventListener("click",()=>{
   if(!selected.every(Boolean)||selected[0].id===selected[1].id)return;
   try{assertDirectoryFreshness(snapshot.generatedAt)}catch{
     node.replaceChildren(el("p","공개 명부가 오래되어 선택한 학교를 전달하지 않아요. 다시 검색해 주세요."),routeLink("compare"));return;
   }
   controls.replaceChildren();
   renderComparison(controls,intent,selected);
 });
 refresh();controls.append(status,confirm);node.append(controls);
}
function researchMenu(node){
 node.append(el("p","연도별 조사 결과와 잠정적인 학교 단위 비교를 구분해서 살펴보세요. 4개년 동등성이 확정되었다는 뜻은 아니에요."));
 for(const [label,q] of [[2023,"2023년 교직문화 연구"],[2024,"2024년 교직문화 연구"],[2025,"2025년 교직문화 연구"],[2026,"2026년 교직문화 연구"],["변화(잠정)","교직문화 변화 연구"]]){
  const b=el("button",String(label)+" 보기");b.type="button";b.addEventListener("click",()=>void ask(q));node.append(b);
 }
}
function renderResearch(node,result,year){
 node.replaceChildren(el("p",result.scope),el("small","기록 확인일: "+result.asOf+" · 공개 연구 이야기"));
 for(const item of result.cards){
  const card=el("article",undefined,"research-card");
  card.append(el("h3",item.title),el("p",item.summary),el("p",item.stat.label+" · "+item.stat.value+item.stat.unit));
  const e=item.evidence;
  card.append(el("small",e.kind+" · "+e.period),el("small","표본: "+e.sample),el("small","출처: "+e.source+" · "+e.analysisId));
  const details=el("details");details.append(el("summary","방법과 해석의 한계"),el("p",e.method));
  const ul=el("ul");for(const limit of e.limitations)ul.append(el("li",limit));details.append(ul);card.append(details);node.append(card);
 }
 const source=el("a","공개 연구 근거 데이터");source.href=RESEARCH_SOURCE;node.append(source);
 const overview=el("a","기존 조사 연구 안내");overview.href="../../research.html";node.append(overview);
 node.append(el("small","자발적 조사 자료이며 개별 학교의 결과나 교사 전체를 대표하지 않습니다. 연도별 문항·표본의 차이를 고려하세요."));
 const offer=historyPanel?.offerRecord(year,result.cards.map(c=>c.id),researchEdition({year,...result}));
 if(offer){const save=el("button","이 공개 연구 근거를 계정에 기록");save.type="button";save.dataset.historyOffer="";save.onclick=async()=>{save.disabled=true;await offer();save.remove()};node.append(save)}
}
async function ask(raw){
 if(pending)return;
 const q=String(raw).trim(),intent=researchIntent(q)??parseNatural(q)??classify(q);
 if(intent.kind==="empty"||intent.kind==="long")return;
 append("user",q);question.value="";offerInterest(intent);
 if(intent.kind==="researchMenu"){researchMenu(append("assistant","어떤 연구 기록을 읽을까요?"));return}
 if(intent.kind==="research"){
  const ticket=chatScope.start();if(!ticket)return;busy(true);const node=pendingNode=append("assistant","공개 연구 자료를 확인하고 있어요.");
  try{const data=await loadResearch(fetch,ticket.signal);if(chatScope.isCurrent(ticket))renderResearch(node,researchCards(data,intent.year),intent.year)}
  catch{if(chatScope.isCurrent(ticket))node.replaceChildren(el("p","공개 연구 자료를 확인하지 못했어요. 수치를 추정하지 않을게요."),routeLink("research"))}
  finally{if(chatScope.finish(ticket))busy(false)}
  return;
 }
 if(intent.kind==="lookup"||intent.kind==="compareSchools"){
  const ticket=chatScope.start();if(!ticket)return;busy(true);const node=pendingNode=append("assistant","공개 학교 명부를 확인하고 있어요.");
  try{
    const snapshot=await directory(ticket);
    if(!chatScope.isCurrent(ticket))return;
    if(intent.kind==="compareSchools")appendCompare(node,intent,snapshot);
    else{
      const found=lookupSchools(snapshot.rows,intent.query,intent.field);
      node.replaceChildren(el("p",found.total?"공개 명부에서 "+found.total+"개 학교를 찾았어요. 최대 12개를 표시해요.":"일치하는 학교를 찾지 못했어요. 검색어를 바꿔 보세요."));
      for(const row of found.items)appendSchool(node,row);
      node.append(el("small",intent.field==="region"?"시도·교육지원청 명부 기준입니다. 행정구역과 교육지원청 관할은 다를 수 있어요.":"학교 명부 정보입니다. 교직문화 점수나 추천 순위를 뜻하지 않아요. 같은 이름은 시도를 붙여 검색해 보세요."));
    }
    node.append(el("small","출처: 배구지수 공개 학교 명부 · "+sourceDate(snapshot.generatedAt)+" 기준"));
    appendHandoff(node,intent,snapshot);
  }catch(error){if(chatScope.isCurrent(ticket)){
    const stale=error instanceof DirectoryFreshnessError&&error.code==="stale";
    node.replaceChildren(el("p",stale?"공개 명부는 "+sourceDate(error.generatedAt)+" 기준이며 7일이 지나 여기서는 결과를 표시하지 않아요.":"최신 공개 명부를 확인하지 못했어요. 학교나 수치를 추정하지 않을게요."));
    appendHandoff(node,intent);
  }}
  finally{if(chatScope.finish(ticket))busy(false)}
 }else{
   const node=append("assistant",intent.text);
   if(intent.kind==="route")node.append(routeLink(intent.key));else if(intent.kind==="menu")for(const key of intent.keys)node.append(routeLink(key));else node.append(routeLink("home"));
 }
}
$("chatForm").addEventListener("submit",e=>{e.preventDefault();void ask(question.value)});
document.querySelectorAll("[data-question]").forEach(b=>b.addEventListener("click",()=>void ask(b.dataset.question)));
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>showTab(b.dataset.tab)));
function clearConversation(){
 intelligencePanel.reset();
 chatScope.cancel();directoryCache=null;directoryAt=0;
 conversation.replaceChildren();question.value="";busy(false);
}
$("clearChat").onclick=()=>{clearConversation();$("chatScroll").scrollTop=0;question.focus()};
$("cancelLookup").onclick=()=>{
 if(!pending)return;
 const node=pendingNode;
 chatScope.cancel();
 if(node)node.replaceChildren(el("p","조회를 취소했어요. 다시 질문할 수 있어요."));
 busy(false);
};
// Back-forward cache must not restore a departed conversation or consent.
window.addEventListener("pagehide",()=>{clearConversation();historyPanel?.detach();accountPanel?.detach();interests.setConsent(false);renderFeed()});
$("interestConsent").addEventListener("change",()=>{interests.setConsent($("interestConsent").checked);removeOffers();renderFeed()});
$("resetTopics").onclick=()=>{interests.reset();removeOffers();renderFeed();$("interestConsent").focus()};
$("interestSettings").onclick=()=>{showTab("browse");$(accountPanel?"accountInterestStatus":"interestConsent").focus()};
// Explicit future trusted adapter only; normal preview remains memory-only.
export function connectAccountPreferences({request,onChange=()=>{}}={}){
 if(accountPanel)throw Error("account preference panel already connected");
 const root=$("accountPreferences");
 const candidate=createPreferencePanel({root,topics,request,onChange:s=>{onChange(s);removeOffers();renderFeed()}});
 interests.setConsent(false);removeOffers();accountPanel=candidate;
 $("localInterestSettings").hidden=true;$("localInterestNote").hidden=true;root.hidden=false;
 renderFeed();return candidate;
}
// Future trusted host must explicitly inject the approved endpoint and existing auth verifier.
function connectAccountHistory({request}={}){
 if(historyPanel)throw Error("account history panel already connected");
 const root=$("accountHistory");
 const candidate=createHistoryPanel({root,request,onChange:()=>conversation.querySelectorAll("[data-history-offer]").forEach(n=>n.remove())});
 historyPanel=candidate;root.hidden=false;return candidate;
}
export function connectVerifiedAccountPreferences({endpoint,readToken,verify,fetcher,store,withdrawalReceipts=false,withdrawalRotation=false,withdrawalStorage,memoryTransport=false,historyStorage}={}){
 const auth=$("accountInterestAuthenticate");
 const bridge=createPreferenceBridge({endpoint,readToken,verify,fetcher,store,withdrawalReceipts,withdrawalRotation,withdrawalStorage,memoryTransport,historyStorage,win:window,doc:document,connectPanel:connectAccountPreferences,connectHistoryPanel:connectAccountHistory});
 auth.hidden=false;
 auth.onclick=async()=>{auth.disabled=true;try{await bridge.revalidate()}finally{auth.disabled=false}};
 return Object.freeze({dispose(){auth.hidden=true;auth.onclick=null;bridge.dispose()}});
}
renderFeed();
renderNavigation();
