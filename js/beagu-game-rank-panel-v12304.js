/* Independent rank panel; approved caller supplies the reader.
 * v2.02.43(2027-01-01) 명예의 전당 정리: 행은 순위 번호·학교명·점수만 보여 준다(밑줄·막대·트로피/메달 줄 없음).
 *   호출자가 extra 분야(예: 볼리 토스 최고기록 — 이 기기/공식 기록)를 하나 더 넘기면 그 탭도 함께 그린다. */
(function(root,doc){
"use strict";
function mount({host,scope,read,sharedLoader,initial,onChange=()=>{},extra=null}){
 const api=root.BeaguGameRankSnapshot;
 if(!api||!host||!scope||(!(sharedLoader&&typeof sharedLoader.load==="function"&&typeof sharedLoader.clear==="function")&&typeof read!=="function"))throw Error("MISSING_RANK_PANEL_DEPENDENCY");
 const extraCat=extra&&typeof extra.key==="string"&&extra.key?{key:extra.key,label:String(extra.label||extra.key),color:String(extra.color||"navy")}:null;
 const cats=extraCat?api.categories.concat([extraCat]):api.categories;
 const valid=key=>cats.some(k=>k.key===key),loader=sharedLoader||api.createLoader(read);
 const el=(tag,cls,label)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(label!==undefined)n.textContent=label;return n;};
 const isExtra=key=>!!extraCat&&key===extraCat.key;
 let active=valid(initial)?initial:(extraCat?extraCat.key:"total"),data=null,extraData=null,request=0;
 const nav=el("div","beagu-rank-tabs");nav.setAttribute("role","group");nav.setAttribute("aria-label","학교별 순위 분야");
 const board=el("div","beagu-rank-board");board.setAttribute("aria-live","polite");
 const buttons=new Map();
 for(const k of cats){
  const b=el("button","beagu-rank-tab "+k.color,k.label);b.type="button";b.addEventListener("click",()=>choose(k.key));nav.append(b);buttons.set(k.key,b);
 }
 host.replaceChildren(nav,board);
 function mark(){for(const [key,b] of buttons)b.setAttribute("aria-pressed",String(key===active));}
 function rowFor(row,color,valueText){
  const line=el("div","beagu-rank-row "+String(color||"").trim()),rank=el("span","beagu-rank-number",String(row.rank)),body=el("div","beagu-rank-body");
  const name=el("a","history-school-link",row.schoolName);name.href="school-link.html?school_id="+encodeURIComponent(row.schoolId);
  if(root.parent!==root&&new URLSearchParams(root.location.search).get("embed")==="1")name.target="_top";
  body.append(name);line.append(rank,body,el("strong","beagu-rank-value",valueText));
  return line;
 }
 function render(){
  mark();
  if(isExtra(active)){
   if(!extraData)return;
   scope.textContent=extraData.scope||extraCat.label;
   board.replaceChildren();
   if(!extraData.rows.length){board.append(el("p","history-empty",extra.emptyText||"아직 기록이 없습니다."));return;}
   for(const row of extraData.rows)board.append(rowFor(row,extraCat.color,typeof extra.format==="function"?extra.format(row.value):String(row.value)));
   return;
  }
  if(!data)return;
  const k=api.categories.find(k=>k.key===active),rows=data.categories[active];
  scope.textContent=k.label+" · 전체 난이도";
  board.replaceChildren();
  if(!rows.length){board.append(el("p","history-empty","아직 해당 분야의 공식 학교 기록이 없습니다."));return;}
  for(const row of rows)board.append(rowFor(row,k.color,api.format(active,row.value)));
 }
 async function refresh(){
  const token=++request;data=null;extraData=null;mark();
  if(isExtra(active)){
   scope.textContent=extraCat.label+" 확인 중";
   board.replaceChildren(el("p","history-empty","기록을 불러오는 중…"));
   try{const out=await extra.read();if(token!==request)return;extraData=out&&Array.isArray(out.rows)?out:{rows:[]};render();}
   catch{if(token!==request)return;scope.textContent=extraCat.label+" · 불러오기 실패";board.replaceChildren(el("p","history-empty",extra.errorText||"기록을 불러오지 못했습니다."));}
   return;
  }
  scope.textContent="공식 학교 순위 확인 중";board.replaceChildren(el("p","history-empty","학교별 순위를 불러오는 중…"));
  try{const snapshot=await loader.load();if(token!==request)return;data=snapshot;render();}
  catch{if(token!==request)return;scope.textContent="공식 학교 순위 확인 불가";const retry=el("button","beagu-rank-retry","다시 불러오기");retry.type="button";retry.addEventListener("click",()=>void refresh());board.replaceChildren(el("p","history-empty","검증된 학교별 순위를 제공할 수 없습니다."),retry);}
 }
 function choose(key){if(!valid(key))return;active=key;mark();onChange(key);if(isExtra(active)){if(extraData)render();else void refresh();}else if(data)render();else void refresh();}
 mark();void refresh();
 return Object.freeze({choose,refresh,clear(){request++;data=null;extraData=null;loader.clear();scope.textContent="공식 학교 순위 확인 필요";board.replaceChildren();}});
}
root.BeaguGameRankPanel=Object.freeze({mount});
})(window,document);
