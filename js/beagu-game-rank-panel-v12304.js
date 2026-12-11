/* Independent rank panel; approved caller supplies the reader. */
(function(root,doc){
"use strict";
function mount({host,scope,read,sharedLoader,readExtended,initial,onChange=()=>{}}){
 const api=root.BeaguGameRankSnapshot;
 if(!api||!host||!scope||(!(sharedLoader&&typeof sharedLoader.load==="function"&&typeof sharedLoader.clear==="function")&&typeof read!=="function"))throw Error("MISSING_RANK_PANEL_DEPENDENCY");
 const valid=key=>api.categories.some(k=>k.key===key),loader=sharedLoader||api.createLoader(read);
 const el=(tag,cls,label)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(label!==undefined)n.textContent=label;return n;};
 let active=valid(initial)?initial:"total",data=null,request=0,visible=10,extended=false,pendingMore=null,moreError=false;
 const extendedLoader=typeof readExtended==="function"?api.createLoader(readExtended,{extended:true}):null;
 const nav=el("div","beagu-rank-tabs");nav.setAttribute("role","group");nav.setAttribute("aria-label","학교별 순위 분야");
 const board=el("div","beagu-rank-board");board.setAttribute("aria-live","polite");
 const buttons=new Map();
 for(const k of api.categories){
  const b=el("button","beagu-rank-tab "+k.color,k.label);b.type="button";b.addEventListener("click",()=>choose(k.key));nav.append(b);buttons.set(k.key,b);
 }
 host.replaceChildren(nav,board);
 function mark(){for(const [key,b] of buttons)b.setAttribute("aria-pressed",String(key===active));}
 function render(){
  mark();if(!data)return;
  const k=api.categories.find(k=>k.key===active),rows=data.categories[active];
  scope.textContent=k.label;
  board.replaceChildren();
  if(!rows.length){board.append(el("p","history-empty","아직 해당 분야의 공식 학교 기록이 없습니다."));return;}
  const best=rows[0].value;
  const medalsData=extended?{scope:data.scope,categories:Object.fromEntries(api.categories.map(c=>[c.key,data.categories[c.key].slice(0,10)]))}:data;
  for(const row of rows.slice(0,visible)){
   const line=el("div","beagu-rank-row "+k.color),rank=el("span","beagu-rank-number",String(row.rank)),body=el("div","beagu-rank-body");
   const name=el("a","history-school-link",row.schoolName);name.href="school-link.html?school_id="+encodeURIComponent(row.schoolId);
   if(root.parent!==root&&new URLSearchParams(root.location.search).get("embed")==="1")name.target="_top";
   const bar=el("div","beagu-rank-meter"),fill=el("span");bar.setAttribute("aria-hidden","true");
   fill.style.width=(k.unit==="tenths"?100*best/row.value:best?100*row.value/best:0)+"%";bar.append(fill);body.append(name);
   const awards=el("div","beagu-rank-awards");
   line.append(rank,body,el("strong","beagu-rank-value",api.format(active,row.value)),bar,awards);
   // This category and rank are already visible in the official public board; no additional protected data.
   const medalAPI=root.BeaguGameMedals,core=root.BeaguHonorCore;
   if(medalAPI&&core&&row.rank<=10){
    const host=el("span","beagu-honor-list-slot"),temp=el("span","");
    medalAPI.mount(temp,row.schoolId,medalsData);
    const selected=medalAPI.select(medalsData,row.schoolId),index=selected.findIndex(m=>m.key===active),old=temp.children[index];
    if(old){const a=el("a",old.className);a.href=core.href(row.schoolId,active);a.setAttribute("aria-label",k.label+" "+row.rank+"위 · 명예의 전당");a.append(...old.childNodes);host.append(a);awards.append(host);}
   }
   root.BeaguHonorUI?.historicalList(awards,row.schoolId,0);
   board.append(line);
  }
  if(extendedLoader&&(!extended&&rows.length===10||extended&&visible<rows.length)){
   const more=el("button","beagu-rank-more",pendingMore?"불러오는 중…":moreError?"더보기 다시 시도":"더보기");more.type="button";more.disabled=!!pendingMore;
   more.addEventListener("click",()=>void showMore());board.append(more);
  }
 }
 async function showMore(){
  if(!extendedLoader||!data||pendingMore)return;
  if(extended){visible=Math.min(100,visible+10);render();return;}
  const token=request,key=active;moreError=false;
  const task=extendedLoader.load();pendingMore=task;render();
  try{const snapshot=await task;if(token!==request||pendingMore!==task)return;
   data=snapshot;extended=true;visible=key===active?20:10;
  }catch{if(token===request&&pendingMore===task)moreError=true;}
  finally{if(token===request&&pendingMore===task){pendingMore=null;render();}}
 }
 async function refresh(){
  const token=++request;data=null;visible=10;extended=false;pendingMore=null;moreError=false;extendedLoader?.clear();mark();scope.textContent="공식 학교 순위 확인 중";board.replaceChildren(el("p","history-empty","학교별 순위를 불러오는 중…"));
  try{const snapshot=await loader.load();if(token!==request)return;data=snapshot;render();}
  catch{if(token!==request)return;scope.textContent="공식 학교 순위 확인 불가";const retry=el("button","beagu-rank-retry","다시 불러오기");retry.type="button";retry.addEventListener("click",()=>void refresh());board.replaceChildren(el("p","history-empty","검증된 학교별 순위를 제공할 수 없습니다."),retry);}
 }
 function choose(key){if(!valid(key))return;active=key;visible=10;moreError=false;mark();onChange(key);if(data)render();else void refresh();}
 mark();void refresh();
 return Object.freeze({choose,refresh,clear(){request++;data=null;pendingMore=null;extended=false;visible=10;extendedLoader?.clear();loader.clear();scope.textContent="공식 학교 순위 확인 필요";board.replaceChildren();}});
}
root.BeaguGameRankPanel=Object.freeze({mount});
})(window,document);
