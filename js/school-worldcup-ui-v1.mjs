// School World Cup presentation only. No API, real type catalog, or payout is included.
// Inject a future authenticated adapter {open,choose}. Both must enforce Lv.2,
// session ownership, approved immutable catalog, and current release eligibility.
// open() must resume the authoritative session (including after uncertain requests).
// choose({gameId,snapshotVersion,expectedMatch,typeId}) must enforce ordered
// choices/idempotency server-side. Complete reward confirmation comes from the server.
// The host MUST synchronously call setAccess on all auth changes and destroy on exit.
// Only pass approved, non-identifying type summaries; never send member school IDs,
// raw free text, or private school metrics to this renderer.

import { readTradeoffs, tradeoffLabels } from "../lib/school-worldcup-tradeoffs-v1.mjs";
import { readPhotoKey, typePhotoPath } from "../lib/school-worldcup-photo-v1.mjs";

function parseWorldCupView(raw){
  const bad=()=>{throw Error("INVALID_WORLD_CUP_VIEW")};
  const key=x=>typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/.test(x);
  const label=(x,max)=>typeof x==="string"&&x.trim().length>0&&x.trim().length<=max&&!/[\u0000-\u001f\u007f]/.test(x);
  const card=x=>{
    if(!x||!key(x.id)||!label(x.name,48)||!label(x.culture,160))bad();
    const out={id:x.id,name:x.name.trim(),culture:x.culture.trim()};
    for(const k of ["work","life"]){if(x[k]===null||x[k]===undefined||x[k]==="")out[k]=null;else{if(!label(x[k],160))bad();out[k]=x[k].trim()}}
    return Object.freeze({...out,...readTradeoffs(x,bad),photoKey:readPhotoKey(x,bad)});
  };
  if(!raw||typeof raw!=="object")bad();
  if(raw.status==="unavailable")return Object.freeze({status:"unavailable"});
  if(raw.catalogStatus!=="approved"||raw.catalogSize!==64||!key(raw.gameId)||!key(raw.snapshotVersion))bad();
  const n=raw.completedMatches;
  if(!Number.isInteger(n)||n<0||n>63)bad();
  const common={gameId:raw.gameId,snapshotVersion:raw.snapshotVersion,completedMatches:n};
  if(raw.status==="playing"){
    if(n===63||!Array.isArray(raw.cards)||raw.cards.length!==2)bad();
    const cards=raw.cards.map(card);if(cards[0].id===cards[1].id)bad();
    let roundSize=64,prior=0;while(n>=prior+roundSize/2){prior+=roundSize/2;roundSize/=2}
    return Object.freeze({...common,status:"playing",roundSize,matchNumber:n-prior+1,roundMatches:roundSize/2,cards:Object.freeze(cards)});
  }
  if(raw.status!=="complete"||n!==63||!["pending","awarded","not_awarded"].includes(raw.rewardStatus))bad();
  if(raw.rewardStatus==="awarded"&&(!Number.isSafeInteger(raw.awardedSchools)||raw.awardedSchools<1||raw.awardedSchools>10000))bad();
  return Object.freeze({...common,status:"complete",winner:card(raw.winner),rewardStatus:raw.rewardStatus,awardedSchools:raw.rewardStatus==="awarded"?raw.awardedSchools:null});
}

function mountSchoolWorldCup(root,transport){
  if(!root?.ownerDocument||typeof root.replaceChildren!=="function"||typeof transport?.open!=="function"||typeof transport?.choose!=="function")throw Error("INVALID_WORLD_CUP_MOUNT");
  // The host must supply an opaque, changing authorization epoch (never a secret),
  // synchronously clear on auth/session changes and call destroy on unmount.
  // UI checks are defense in depth; the future transport MUST enforce Lv.2 server-side.
  const doc=root.ownerDocument;
  let access=null,serial=0,phase="locked",view=null,busy=false,destroyed=false;
  const node=(tag,cls,text)=>{const el=doc.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el};
  const btn=(text,action,cls="wc2-action")=>{const el=node("button",cls,text);el.type="button";el.disabled=busy;el.addEventListener("click",action);return el};
  const current=(s,a)=>!destroyed&&serial===s&&access===a&&a!==null;
  const request=async(action,expected=null)=>{
    if(destroyed||!access||busy)return;
    const s=++serial,a=access;
    busy=true;phase=view?.status==="playing"?"playing":"loading";render();
    try{
      const response=parseWorldCupView(await action());
      if(!current(s,a))return;
      if(expected&&response.status!=="unavailable"){
        if(response.gameId!==expected.gameId||response.snapshotVersion!==expected.snapshotVersion||response.completedMatches!==expected.completedMatches+1||
          (response.status==="complete"&&response.winner.id!==expected.pick))throw Error("UNEXPECTED_WORLD_CUP_TRANSITION");
      }
      view=response.status==="unavailable"?null:response;
      phase=response.status==="unavailable"?"unavailable":response.status;
      busy=false;render(true);
    }catch(_){
      if(!current(s,a))return;
      // A timed-out choice may have committed. Never start a second game or let
      // another choice be sent from stale state; open must resume authoritatively.
      view=null;busy=false;phase="error";render(true);
    }
  };
  const open=()=>request(()=>transport.open());
  const choose=(id,shown,shownAccess)=>{
    if(destroyed||busy||!access||access!==shownAccess||phase!=="playing"||view!==shown||!shown.cards.some(c=>c.id===id))return;
    const expected={gameId:shown.gameId,snapshotVersion:shown.snapshotVersion,completedMatches:shown.completedMatches,pick:id};
    return request(()=>transport.choose({gameId:shown.gameId,snapshotVersion:shown.snapshotVersion,expectedMatch:shown.completedMatches,typeId:id}),expected);
  };
  function traitList(c){
    const list=node("dl","wc2-traits");
    for(const [k,name] of [["culture","교직문화"],["work","근무환경"],["life","생활환경"]]){
      list.append(node("dt","wc2-trait-label",name),node("dd","wc2-trait-value",c[k]??"자료 없음"));
    }
    return list;
  }
  function photoPanel(c){
    const figure=node("figure","wc2-photo");
    const placeholder=node("div","wc2-photo-placeholder","대표 이미지 준비 중");
    const path=typePhotoPath(c.photoKey);
    if(!path){figure.append(placeholder);return figure}
    const img=node("img","wc2-photo-img");
    img.setAttribute("alt","");
    img.setAttribute("width","400");img.setAttribute("height","300");
    img.setAttribute("loading","eager");img.setAttribute("decoding","async");
    img.setAttribute("referrerpolicy","no-referrer");
    const media=node("div","wc2-photo-media");
    media.append(placeholder,img);
    img.hidden=true;
    img.addEventListener("load",()=>{img.hidden=false;placeholder.hidden=true});
    img.addEventListener("error",()=>{img.hidden=true;placeholder.hidden=false;placeholder.textContent="대표 이미지를 불러오지 못했습니다."});
    figure.append(media,node("figcaption","wc2-photo-caption","유형 대표 이미지 · 예시"));
    img.setAttribute("src",path);
    return figure;
  }
  function tradeoffList(c){
    const block=node("div","wc2-tradeoffs");
    for(const [field,title,kind] of [["strengthCodes","좋은 점","good"],["concernCodes","나쁜 점","bad"]]){
      const section=node("div","wc2-tradeoff-group wc2-tradeoff-"+kind);
      section.append(node("h4","wc2-tradeoff-heading",title));
      const labels=tradeoffLabels(c,field);
      if(!labels.length)section.append(node("p","wc2-tradeoff-missing","확인된 자료 없음"));
      else{const list=node("ul","wc2-tradeoff-list");for(const label of labels)list.append(node("li","",label));section.append(list)}
      block.append(section);
    }
    return block;
  }
  function render(focus=false){
    if(destroyed)return;
    const section=node("section","beagu-worldcup-v1");
    section.setAttribute("aria-label","최고의 학교, 이상형 월드컵");
    const top=node("div","wc2-top");
    top.append(node("span","wc2-eyebrow","Lv.2 전용"),node("span","wc2-total","64강 · 63번의 선택"));
    const title=node("h2","wc2-title","최고의 학교, 이상형 월드컵");
    title.tabIndex=-1;
    section.append(top,title);
    const message=node("p","wc2-message");
    message.setAttribute("role","status");
    message.setAttribute("aria-live","polite");
    if(phase==="locked"){
      message.textContent="Lv.2 인증 후 참여할 수 있습니다.";section.append(message);
    }else if(phase==="ready"){
      message.textContent="교직문화와 환경을 비교하고 마음이 가는 학교 유형을 선택해 보세요.";
      section.append(message,node("p","wc2-note","우승 유형에 속한 공개 적격 학교가 각각 트로피를 받습니다. 개인 포인트는 없습니다."),btn("이상형 월드컵 시작하기",open));
    }else if(phase==="unavailable"){
      message.textContent="검증된 학교 유형이 아직 준비되지 않았습니다.";
      section.append(message,node("p","wc2-note","실제 조사자료 검증이 완료되어야 시작할 수 있습니다."),btn("준비 상태 다시 확인",open));
    }else if(phase==="loading"){
      section.setAttribute("aria-busy","true");message.textContent="게임 진행 상태를 확인하고 있습니다.";section.append(message);
    }else if(phase==="error"){
      message.textContent="진행 상태를 확인하지 못했습니다. 기존 게임을 다시 확인해 주세요.";
      section.append(message,btn("진행 상태 다시 확인",open));
    }else if(phase==="playing"&&view?.status==="playing"){
      const shown=view,shownAccess=access;
      section.setAttribute("aria-busy",String(busy));
      const round=shown.roundSize===2?"결승":shown.roundSize+"강";
      const progress=node("progress","wc2-progress");progress.max=63;progress.value=shown.completedMatches;progress.setAttribute("aria-label","선택 진행률");
      const meta=node("div","wc2-round");
      meta.append(node("strong","wc2-round-name",round+" · "+shown.matchNumber+"/"+shown.roundMatches),node("span","wc2-total",shown.completedMatches+" / 63 선택 완료"));
      message.textContent=busy?"선택을 확인하고 있습니다.":"어느 학교에서 근무하고 싶나요?";
      section.append(meta,progress,message);
      const grid=node("div","wc2-match");
      shown.cards.forEach((c,i)=>{
        const item=node("article","wc2-candidate");
        item.append(node("span","wc2-option",i===0?"선택 A":"선택 B"),node("h3","wc2-name",c.name),photoPanel(c),tradeoffList(c),traitList(c));
        const b=btn("이 유형 선택",()=>choose(c.id,shown,shownAccess),"wc2-pick");
        b.setAttribute("aria-label",c.name+" 유형 선택");item.append(b);grid.append(item);
      });
      section.append(grid,node("p","wc2-note","좋은 점과 나쁜 점은 검증된 유형 단위 요약입니다. 소속 학교마다 차이가 있으며 특정 교직원이나 학생에 대한 평가가 아닙니다."));
    }else if(phase==="complete"&&view?.status==="complete"){
      const v=view;title.textContent="내가 꿈꾸는 학교 유형";
      const result=node("div","wc2-result");
      result.append(node("span","wc2-option","🏆 최종 선택"),node("h3","wc2-name",v.winner.name),photoPanel(v.winner),tradeoffList(v.winner),traitList(v.winner));
      if(v.rewardStatus==="awarded"){
        message.textContent=v.awardedSchools.toLocaleString("ko-KR")+"개 학교에 트로피가 지급되었습니다.";
        result.append(node("strong","wc2-reward","학교마다 🏆 +1"));
      }else if(v.rewardStatus==="pending"){
        message.textContent="우승 유형이 선택되었습니다. 보상 지급 확인 중입니다.";
      }else{
        message.textContent="우승 유형이 선택되었지만 이번 보상은 지급되지 않았습니다.";
      }
      section.append(result,message,node("p","wc2-note","개인 포인트는 지급되지 않습니다."));
      if(v.rewardStatus==="pending")section.append(btn("지급 상태 다시 확인",open));
    }
    root.replaceChildren(section);
    if(focus&&typeof title.focus==="function")title.focus();
  }
  function setAccess(level,epoch){
    if(destroyed)return;
    const permitted=level===2&&typeof epoch==="string"&&epoch.length>0&&epoch.length<=128;
    const next=permitted?epoch:null;
    if(next===access)return;
    serial++;access=next;view=null;busy=false;phase=access?"ready":"locked";render();
  }
  function destroy(){if(destroyed)return;destroyed=true;serial++;access=null;view=null;busy=false;root.replaceChildren()}
  // Detail-card entry may start directly after verified access is set.
  function start(){if(phase==="ready")return open()}
  render();
  return Object.freeze({setAccess,start,destroy});
}

export { parseWorldCupView, mountSchoolWorldCup };
