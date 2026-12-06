export function lobbyUI({request,storage,makeTransport,onChange=()=>{},now=()=>Date.now()}){
 let peerGeneration=0,cleanupId=null,disposed=false;let token=storage.getItem("pvp-r6-token"),room=null,school=null,invite=null,peer=null,cursor=0,busy=false,connection="idle",error="",blockedUntil=0,connectedAt=0;
 const state=()=>({room,school,invite,busy,connection,error,blockedUntil,canRecruit:room?.mode==="random"&&room.role==="host"&&room.status==="waiting"&&now()-room.createdAt>=15000&&now()<room.expiresAt});
 const notify=()=>{if(!disposed)onChange(state());};
 function stop(next="idle"){peerGeneration++;const old=peer;peer=null;cursor=0;connection=next;if(old)old.close();}
 const failedStates=["timeout","failed","disconnected","channel_error","signal_error","closed","connection_lost"];
 async function call(a,b={}){const x=await request(a,b,token);if(!x?.ok)throw Error(x?.code||"unavailable");return x;}
 async function connect(){
  if(disposed||peer||room?.status!=="paired"||failedStates.includes(connection))return;
  const id=room.roomId,generation=++peerGeneration;connection="connecting";connectedAt=now();
  try{peer=makeTransport({role:room.role,signal:async message=>{for(let attempt=0;;attempt++){if(disposed||generation!==peerGeneration||room?.roomId!==id)throw Error("stale_peer");try{return await call("signal_send",{roomId:id,message});}catch(e){if(e.message!=="busy"||attempt>=2)throw e;await new Promise(resolve=>setTimeout(resolve,200*(attempt+1)));}}},onState:s=>{if(room?.roomId===id&&peer&&generation===peerGeneration){connection=s;if(failedStates.includes(s))cleanupId=id;notify();}}});
  await peer.start();}catch(e){if(disposed||generation!==peerGeneration)return;cleanupId=id;stop("signal_error");throw e;}
 }
 async function run(a,b={}){
  if(disposed||busy||now()<blockedUntil)return false;busy=true;notify();
  try{
   if(!token){if(a==="resume")return true;const x=await call("session");if(disposed)return false;token=x.token;storage.setItem("pvp-r6-token",token);}
   const x=await call(a,b);
   if(disposed)return false;
   if(a==="school"){school=x.schoolName;room=null;invite=null;stop();}
   else if(x.room===null){stop();room=null;invite=null;school=x.schoolName;}
   else if(x.roomId){if(room?.roomId!==x.roomId){stop();invite=null;}if(!room||room.roomId!==x.roomId||x.revision>=room.revision){room=x;school=x.mySchool;if(x.invite)invite=x.invite;if(x.status!=="waiting"){invite=null;if(x.status!=="paired")stop();}if(x.status==="paired")await connect();}}
   if(disposed)return false;
   error="";return true;
  }catch(e){if(disposed)return false;error=e.message;if(error==="invalid_session"){stop();token=null;room=null;school=null;invite=null;storage.removeItem("pvp-r6-token");}if(error==="rate_limited")blockedUntil=now()+60000;return false;}finally{busy=false;notify();}
 }
 async function tick(){
  if(disposed||busy||now()<blockedUntil)return;
  if(cleanupId){const id=cleanupId;if(room?.roomId===id&&room.status==="paired"){const failed=connection;const ok=await run("cancel",{roomId:id});if(ok){cleanupId=null;error="connection_failed";notify();}else if(error==="room_unavailable"){cleanupId=null;await run("resume");}else{connection=failed;notify();}return;}cleanupId=null;}
  if(peer&&failedStates.includes(connection)){const failure=connection;stop(failure);notify();}
  if(peer&&connection==="connecting"){
   if(now()-connectedAt>=45000){cleanupId=room?.roomId;stop("timeout");notify();return;}
   const activePeer=peer,generation=peerGeneration,id=room.roomId;
   const current=()=>peer===activePeer&&peerGeneration===generation&&room?.roomId===id;
   let reconcile=false;
   busy=true;
   try{
    const x=await call("signal_poll",{roomId:id,after:cursor});
    if(!current())return;
    for(const m of x.messages){
     if(!Number.isSafeInteger(m.id)||m.id<=cursor)continue;
     const accepted=await activePeer.accept(m.message);
     if(!current())return;
     if(!accepted)throw Error("signal_rejected");
     cursor=m.id;
    }
   }catch(e){
    if(!current())return;
    error=e.message;
    if(error==="room_unavailable"){reconcile=true;}
    else if(error==="rate_limited")blockedUntil=now()+60000;
    else if(error==="invalid_session"){stop();token=null;room=null;school=null;invite=null;storage.removeItem("pvp-r6-token");}
    else if(error==="signal_rejected"||failedStates.includes(connection)){cleanupId=id;stop("signal_error");}
   }finally{busy=false;notify();}
   if(reconcile&&current())await run("resume");
  }else if(!peer||peer&&connection==="connected")await run("resume");
 }
 return {run,tick,state,dispose(){if(disposed)return;disposed=true;cleanupId=null;stop();},fail:s=>{if(disposed)return;if(room?.status==="paired")cleanupId=room.roomId;stop(s);notify();}};
}
export function mountLobby({root,controller,copy,gameOrigin="",incoming=null,onHome=()=>{},onSolo=()=>{}}){
 const doc=root.ownerDocument,node=(tag,label)=>{const n=doc.createElement(tag);n.textContent=label;return n;};
 const title=node("h2","어떤 상대와 대결할까요?"),status=node("p","학교를 선택하세요"),labels=node("p",""),notice=node("p","");status.setAttribute("role","status");notice.setAttribute("aria-live","polite");
 let linkPending=incoming;const buttons={};
 const action=(id,label,fn)=>{const b=node("button",label);b.type="button";b.addEventListener("click",async()=>{await fn();render();});buttons[id]=b;return b;};
 const run=(a)=>controller.run(a,{roomId:controller.state().room?.roomId});
 const solo=action("solo","컴퓨터와 대결",async()=>{if(await run("home"))onSolo();});
 const random=action("random","랜덤 상대와 1:1 대결",()=>controller.run("random"));
 const friend=action("friend","지정 상대와 1:1 대결",()=>controller.run("friend"));
 const join=action("join","초대받은 대결 참가",async()=>{if(await controller.run("join",{invite:linkPending})||controller.state().error==="invite_unavailable")linkPending=null;});
 const recruit=action("recruit","공개 모집 링크 발급",()=>run("recruit"));
 const share=action("share","링크 복사",async()=>{const s=controller.state();if(!s.invite)return;const url=gameOrigin+"/r15/preview.html#invite="+s.invite;await copy(s.room.mode==="random"?"🏐 선생님 배구 한 게임 하실래요?\n전국 선생님들과 실시간 1:1 배구 대결!\n25점 선취 · 승리 포인트 2배\n학교 선택 후 바로 참가할 수 있어요.\n"+url:url);});
 const cancel=action("cancel","대기·대결 취소",()=>run("cancel"));
 const again=action("again","같은 상대와 다시 대결",()=>run("rematch"));
 const withdraw=action("withdraw","재대결 요청 취소",()=>run("rematch_withdraw"));
 const decline=action("decline","재대결 거절",()=>run("rematch_cancel"));
 const home=action("home","게임 메인으로",async()=>{if(await run("home"))onHome();});
 root.append(title,status,labels,notice,solo,random,friend,join,recruit,share,cancel,again,withdraw,decline,home);
 const errors={connection_failed:"상대 연결이 끊겨 코트를 반환했습니다. 다시 대결하거나 컴퓨터와 대결할 수 있어요.",invite_unavailable:"사용되었거나 만료된 링크입니다. 랜덤 대결에 참가할 수 있어요.",rate_limited:"요청이 많습니다. 잠시 후 다시 선택해 주세요.",capacity:"대기방이 가득 찼습니다.",school_unavailable:"학교를 다시 선택해 주세요.",invalid_session:"참가 시간이 만료됐습니다. 학교를 다시 선택해 주세요.",room_unavailable:"경기가 끝났습니다. 다시 참가해 주세요.",rematch_closed:"재대결 요청이 종료됐습니다."};
 function render(){
  const s=controller.state(),r=s.room,active=r&&["waiting","queued","paired"].includes(r.status),finished=r?.status==="finished",rem=r?.rematch,available=finished&&rem&&!rem.closed&&!rem.opponentGone&&Date.now()<rem.until;
  const failed=["timeout","failed","disconnected","channel_error","signal_error","connection_lost","closed"].includes(s.connection);
  labels.textContent=(s.school||"학교 미선택")+" VS "+(r?.opponentSchool||"상대 대기 중");
  status.textContent=failed?"상대와 연결하지 못했습니다. 취소 후 다시 참가하거나 컴퓨터와 대결하세요.":r?.status==="paired"?"상대 연결 상태: "+s.connection:r?.status==="queued"?"현재 10경기 진행 중 · 대기 "+r.queuePosition+"번":r?.status==="waiting"?"상대 선생님을 기다리는 중":finished?(available?(rem.mine?"내 동의 완료 · 상대 응답 대기":rem.other?"상대가 재대결을 원합니다":"재대결 여부를 선택하세요"):"재대결 요청 종료 · 새로운 상대 선택 가능"):r?.status==="expired"?"참가 시간이 만료됐습니다. 다시 대결할 수 있어요.":r?.status==="cancelled"?"경기가 취소됐습니다.":s.school?"대전 상대를 선택하세요":"학교를 선택하세요";
  notice.textContent=errors[s.error]||s.error||"";
  for(const b of Object.values(buttons))b.disabled=s.busy;
  random.hidden=friend.hidden=!s.school||!!active;random.textContent=finished?"새로운 랜덤 상대와 대결":"랜덤 상대와 1:1 대결";friend.hidden=friend.hidden||finished;
  solo.hidden=!!active;join.hidden=!s.school||!linkPending||!!active;recruit.hidden=!s.canRecruit;share.hidden=!(active&&r.status==="waiting"&&s.invite);share.textContent=r?.mode==="random"?"인디 라운지 모집 문구 복사":"초대 링크 복사";
  cancel.hidden=!active;again.hidden=!available||rem.mine;again.textContent=rem?.other?"재대결 수락":"같은 상대와 다시 대결";withdraw.hidden=!available||!rem.mine;decline.hidden=!available;home.hidden=!s.school||!!active;
 }
 render();return {render,selectSchool:async schoolId=>{const ok=await controller.run("school",{schoolId});render();return ok;}};
}
