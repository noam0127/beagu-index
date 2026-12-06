// Two entry choices; human games always enter the existing random queue.
export function mountLobby({root,controller,onSolo=()=>{}}){
 const doc=root.ownerDocument,node=(tag,label)=>{const n=doc.createElement(tag);n.textContent=label;return n;};
 const title=node("h2","어떤 상대와 대결할까요?"),status=node("p","학교를 선택하세요"),labels=node("p",""),notice=node("p","");
 status.setAttribute("role","status");notice.setAttribute("aria-live","polite");
 let phase="idle";
 const action=(id,label,fn)=>{const b=node("button",label);b.type="button";b.setAttribute("data-duel-action",id);b.addEventListener("click",async()=>{await fn();render();});return b;};
 const run=a=>controller.run(a,{roomId:controller.state().room?.roomId});
 const solo=action("solo","💻 컴퓨터와 대결",async()=>{if(!controller.state().room||await run("home"))onSolo();});
 const random=action("random","👥 사람과 대결",()=>controller.run("random"));
 for(const [b,emoji,label,sub,cta] of [[solo,"💻","컴퓨터와 대결","혼자서 즐기는 경기","▶ PLAY"],[random,"👥","사람과 대결","전국 선생님 랜덤 매칭","▶ MATCH"]]){
  b.setAttribute("class","duel-choice");b.setAttribute("aria-label",label+" · "+sub);b.textContent="";
  const icon=node("span",emoji),name=node("strong",label),detail=node("small",sub),start=node("span",cta);
  icon.setAttribute("class","duel-choice-icon");icon.setAttribute("aria-hidden","true");
  name.setAttribute("class","duel-choice-name");detail.setAttribute("class","duel-choice-detail");start.setAttribute("class","duel-choice-start");start.setAttribute("aria-hidden","true");b.append(icon,name,detail,start);
 }
 const cancel=action("cancel","대기·대결 취소",()=>run("cancel"));
 root.append(title,solo,random,status,labels,notice,cancel);
 const errors={connection_failed:"상대 연결이 끊겼습니다. 다시 참가해 주세요.",rate_limited:"요청이 많습니다. 잠시 후 다시 선택해 주세요.",capacity:"대기방이 가득 찼습니다.",school_unavailable:"학교를 다시 선택해 주세요.",invalid_session:"참가 시간이 만료됐습니다. 학교를 다시 선택해 주세요.",room_unavailable:"경기가 끝났습니다. 다시 참가해 주세요."};
 function render(){
  const s=controller.state(),r=s.room,active=!!r&&["waiting","queued","paired"].includes(r.status)&&phase!=="finished";
  const failed=["timeout","failed","disconnected","channel_error","signal_error","connection_lost","closed"].includes(s.connection);
  labels.textContent=(s.school||"학교 미선택")+" VS "+(r?.opponentSchool||"상대 대기 중");
  status.textContent=failed?"상대와 연결하지 못했습니다. 취소 후 다시 참가하거나 컴퓨터와 대결하세요.":r?.status==="paired"?(phase==="playing"?"경기 중":phase==="finished"?"경기 종료 · 공식 기록 확인 중":"매칭되었습니다! 게임 시작까지 잠시 기다려 주세요. 두 기기에서 화면을 유지해 주세요."):r?.status==="queued"?"현재 10경기 진행 중 · 대기 "+r.queuePosition+"번":r?.status==="waiting"?"상대 선생님을 기다리는 중":r?.status==="finished"?"경기가 끝났습니다. 새로운 상대를 선택하세요.":r?.status==="expired"?"참가 시간이 만료됐습니다. 다시 대결할 수 있어요.":r?.status==="cancelled"?"경기가 취소됐습니다.":s.school?"대전 상대를 선택하세요":"학교를 선택하세요";
  notice.textContent=errors[s.error]||s.error||"";
  for(const b of [solo,random,cancel])b.disabled=!!s.busy;
  const locked=!!r&&["waiting","queued","paired"].includes(r.status);
  solo.hidden=random.hidden=locked;random.disabled=!!s.busy||!s.school;cancel.hidden=!active;
  title.hidden=locked;labels.hidden=!r;notice.hidden=!notice.textContent;
 }
 render();return {render,setPhase(value){phase=value;render();},selectSchool:async schoolId=>{const ok=await controller.run("school",{schoolId});render();return ok;}};
}
