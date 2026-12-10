import {routes,topics,classify,publicDirectory,lookupSchools,schoolLink,pickFeed} from "./core.mjs";
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const conversation=$("conversation"),question=$("question"),send=$("send");
let selected=[],pending=false,epoch=0,directoryPromise=null;
function routeLink(key){const r=routes[key];const a=el("a",r.title);a.href=r.href;return a}
function append(role,text){const n=el("div",undefined,"message "+role);n.append(el("p",text));conversation.append(n);n.scrollIntoView({block:"nearest"});return n}
function renderFeed(){
 $("topics").replaceChildren(...Object.entries(topics).map(([id,label])=>{
   const b=el("button",label);b.type="button";b.setAttribute("aria-pressed",String(selected.includes(id)));b.onclick=()=>{selected=selected.includes(id)?selected.filter(x=>x!==id):[...selected,id];renderFeed();$("topics").querySelectorAll("button")[Object.keys(topics).indexOf(id)]?.focus()};return b
 }));
 $("feed").replaceChildren(...pickFeed(selected).map(item=>{
  const a=el("a",item.title,"feed-item");a.href=routes[item.id].href;a.append(el("small",item.note));return a
 }));
}
function showTab(tab){$("chat").hidden=tab!=="chat";$("browse").hidden=tab!=="browse";document.querySelectorAll("[data-tab]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.tab===tab)));if(tab==="browse")renderFeed()}
function busy(value){pending=value;send.disabled=value;document.querySelectorAll("[data-question]").forEach(b=>b.disabled=value)}
function directory(){
 if(!directoryPromise)directoryPromise=fetch("../../data/public-compare-school-directory-v1.json",{credentials:"omit",cache:"default"}).then(r=>{if(!r.ok)throw Error("HTTP");return r.json()}).then(publicDirectory).catch(e=>{directoryPromise=null;throw e});
 return directoryPromise;
}
async function ask(raw){
 if(pending)return;
 const q=String(raw).trim(),intent=classify(q);
 if(intent.kind==="empty"||intent.kind==="long")return;
 append("user",q);question.value="";
 if(intent.kind==="lookup"){
  const id=epoch;busy(true);const node=append("assistant","공개 학교 명부를 확인하고 있어요.");
  try{
    const found=lookupSchools(await directory(),intent.query,intent.field);
    if(id!==epoch)return;
    node.replaceChildren(el("p",found.total?"공개 명부에서 "+found.total+"개 학교를 찾았어요. 최대 12개를 표시해요.":"일치하는 학교를 찾지 못했어요. 검색어를 바꿔 보세요."));
    for(const row of found.items){const a=el("a",row.name);a.href=schoolLink(row.id);a.append(el("small",row.region+" · "+row.district));node.append(a)}
    node.append(el("small","학교 명부 정보입니다. 교직문화 점수나 추천 순위를 뜻하지 않아요."));
  }catch{if(id===epoch){node.replaceChildren(el("p","공개 명부를 확인하지 못했어요. 기존 검색 화면을 이용해 주세요."),routeLink("home"))}}
  finally{if(id===epoch)busy(false)}
 }else{
   const node=append("assistant",intent.text);
   if(intent.kind==="route")node.append(routeLink(intent.key));else node.append(routeLink("home"));
 }
}
$("chatForm").addEventListener("submit",e=>{e.preventDefault();void ask(question.value)});
document.querySelectorAll("[data-question]").forEach(b=>b.addEventListener("click",()=>void ask(b.dataset.question)));
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>showTab(b.dataset.tab)));
$("clearChat").onclick=()=>{epoch++;conversation.replaceChildren();question.value="";busy(false);question.focus()};
$("resetTopics").onclick=()=>{selected=[];renderFeed();$("resetTopics").focus()};
renderFeed();