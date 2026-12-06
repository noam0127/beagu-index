export function mountLobby({root,controller,copy,gameOrigin="",invitePath="/teacher-volleyball-duel.html",incoming=null,onHome=()=>{},onSolo=()=>{}}){
 const doc=root.ownerDocument,node=(tag,label)=>{const n=doc.createElement(tag);n.textContent=label;return n;};
 const title=node("h2","어떤 상대와 대결할까요?"),status=node("p","학교를 선택하세요"),labels=node("p",""),notice=node("p","");status.setAttribute("role","status");notice.setAttribute("aria-live","polite");
 let linkPending=incoming,phase="idle";const buttons={};
 const action=(id,label,fn)=>{const b=node("button",label);b.type="button";b.addEventListener("click",async()=>{await fn();render();});buttons[id]=b;return b;};
 const run=(a)=>controller.run(a,{roomId:controller.state().room?.roomId});
 const solo=action("solo","컴퓨터와 대결",async()=>{if(!controller.state().room||await run("home"))onSolo();});
 const random=action("random","랜덤 상대와 1:1 대결",()=>controller.run("random"));
 const friend=action("friend","지정 상대와 1:1 대결",()=>controller.run("friend"));
 const join=action("join","초대받은 대결 참가",async()=>{if(await controller.run("join",{invite:linkPending})||controller.state().error==="invite_unavailable")linkPending=null;});
 join.setAttribute("data-invite-join","");
 const inviteUrl=s=>s.room?.status==="waiting"&&/^[a-f0-9]{48}$/.test(s.invite||"")?gameOrigin+invitePath+"#invite="+s.invite:null;
 const recruitText=s=>{const url=inviteUrl(s);if(!url||s.room.mode!=="random")throw Error("recruit_link_unavailable");return "🏐 선생님 배구 한 게임 하실래요?\n전국 선생님들과 실시간 1:1 배구 대결!\n25점 선취 · 승리 포인트 2배\n학교 선택 후 바로 참가할 수 있어요.\n"+url;};
 const recruit=action("recruit","📋 모집글 복사",async()=>{const s=controller.state();if(s.invite){await copy(recruitText(s));return;}if(!s.canRecruit)return;const roomId=s.room.roomId;await copy((async()=>{if(!await run("recruit"))throw Error("recruit_link_unavailable");const next=controller.state();if(next.room?.roomId!==roomId)throw Error("recruit_link_unavailable");return recruitText(next);})());});
 recruit.setAttribute("data-recruit-copy","");
 recruit.setAttribute("aria-label","모집글 복사 · 초대 링크 포함");
 const linkHint=node("small","🔗 초대 링크 포함");linkHint.setAttribute("class","recruit-link-hint");recruit.append(linkHint);
 const lounge=node("a","📣 인디스쿨에서 모집");lounge.href="https://indischool.com/tweets/channels/lounge";lounge.target="_blank";lounge.rel="noopener noreferrer";lounge.setAttribute("data-recruit-lounge","");
 const share=action("share","초대 링크 복사",async()=>{const s=controller.state(),url=inviteUrl(s);if(url&&s.room.mode==="friend")await copy(url);});
 const cancel=action("cancel","대기·대결 취소",()=>run("cancel"));
 const again=action("again","같은 상대와 다시 대결",()=>run("rematch"));
 const withdraw=action("withdraw","재대결 요청 취소",()=>run("rematch_withdraw"));
 const decline=action("decline","재대결 거절",()=>run("rematch_cancel"));
 const home=action("home","게임 메인으로",async()=>{if(await run("home"))onHome();});
 root.append(title,status,labels,notice,solo,random,friend,join,recruit,lounge,share,cancel,again,withdraw,decline,home);
 const errors={connection_failed:"상대 연결이 끊겨 코트를 반환했습니다. 다시 대결하거나 컴퓨터와 대결할 수 있어요.",invite_unavailable:"사용되었거나 만료된 링크입니다. 랜덤 대결에 참가할 수 있어요.",rate_limited:"요청이 많습니다. 잠시 후 다시 선택해 주세요.",capacity:"대기방이 가득 찼습니다.",school_unavailable:"학교를 다시 선택해 주세요.",invalid_session:"참가 시간이 만료됐습니다. 학교를 다시 선택해 주세요.",room_unavailable:"경기가 끝났습니다. 다시 참가해 주세요.",rematch_closed:"재대결 요청이 종료됐습니다."};
 function render(){
  const s=controller.state(),r=s.room,active=r&&["waiting","queued","paired"].includes(r.status),finished=r?.status==="finished",rem=r?.rematch,available=finished&&rem&&!rem.closed&&!rem.opponentGone&&Date.now()<rem.until;
  const failed=["timeout","failed","disconnected","channel_error","signal_error","connection_lost","closed"].includes(s.connection);
  labels.textContent=(s.school||"학교 미선택")+" VS "+(r?.opponentSchool||"상대 대기 중");
  status.textContent=failed?"상대와 연결하지 못했습니다. 취소 후 다시 참가하거나 컴퓨터와 대결하세요.":r?.status==="paired"?(phase==="playing"?"경기 중":phase==="finished"?"경기 종료 · 공식 기록 확인 중":"매칭되었습니다! 게임 시작까지 잠시 기다려 주세요. 두 기기에서 화면을 유지해 주세요."):r?.status==="queued"?"현재 10경기 진행 중 · 대기 "+r.queuePosition+"번":r?.status==="waiting"?"상대 선생님을 기다리는 중":finished?(available?(rem.mine?"내 동의 완료 · 상대 응답 대기":rem.other?"상대가 재대결을 원합니다":"재대결 여부를 선택하세요"):"재대결 요청 종료 · 새로운 상대 선택 가능"):r?.status==="expired"?"참가 시간이 만료됐습니다. 다시 대결할 수 있어요.":r?.status==="cancelled"?"경기가 취소됐습니다.":s.school?(linkPending?"학교 선택 완료 · 아래 참가 버튼을 눌러 주세요":"대전 상대를 선택하세요"):(linkPending?"초대받은 대결입니다. 먼저 학교를 선택하세요":"학교를 선택하세요");
  notice.textContent=errors[s.error]||s.error||"";
  for(const b of Object.values(buttons))b.disabled=s.busy;
  random.hidden=friend.hidden=!s.school||!!active;random.textContent=finished?"새로운 랜덤 상대와 대결":"랜덤 상대와 1:1 대결";friend.hidden=friend.hidden||finished;
  solo.hidden=!!active;join.hidden=!s.school||!linkPending||!!active;const recruiting=!!(r?.mode==="random"&&r.role==="host"&&r.status==="waiting"&&(s.canRecruit||inviteUrl(s)));recruit.hidden=lounge.hidden=!recruiting;share.hidden=!(r?.mode==="friend"&&inviteUrl(s));
  cancel.hidden=!active;again.hidden=!available||rem.mine;again.textContent=rem?.other?"재대결 수락":"같은 상대와 다시 대결";withdraw.hidden=!available||!rem.mine;decline.hidden=!available;home.hidden=!s.school||!!active;
 }
 render();return {render,setPhase(value){phase=value;render();},selectSchool:async schoolId=>{const ok=await controller.run("school",{schoolId});render();return ok;}};
}
