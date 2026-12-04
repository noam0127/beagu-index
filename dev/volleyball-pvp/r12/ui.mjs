export function lobbyUI({request,storage,makeTransport,onChange=()=>{},now=()=>Date.now()}){
 let token=storage.getItem("pvp-r6-token"),room=null,school=null,invite=null,peer=null,cursor=0,busy=false,connection="idle",error="",blockedUntil=0,connectedAt=0;
 const state=()=>({room,school,invite,busy,connection,error,blockedUntil,canRecruit:room?.mode==="random"&&room.role==="host"&&room.status==="waiting"&&now()-room.createdAt>=15000&&now()<room.expiresAt});
 const notify=()=>onChange(state());
 function stop(next="idle"){const old=peer;peer=null;cursor=0;connection=next;if(old)old.close();}
 const failedStates=["timeout","failed","disconnected","channel_error","signal_error","closed"];
 async function call(a,b={}){const x=await request(a,b,token);if(!x?.ok)throw Error(x?.code||"unavailable");return x;}
 async function connect(){
  if(peer||room?.status!=="paired"||failedStates.includes(connection))return;
  const id=room.roomId;connection="connecting";connectedAt=now();
  try{peer=makeTransport({role:room.role,signal:message=>call("signal_send",{roomId:id,message}),onState:s=>{if(room?.roomId===id&&peer){connection=s;notify();}}});
  await peer.start();}catch(e){stop("signal_error");throw e;}
 }
 async function run(a,b={}){
  if(busy||now()<blockedUntil)return false;busy=true;notify();
  try{
   if(!token){if(a==="resume")return true;const x=await call("session");token=x.token;storage.setItem("pvp-r6-token",token);}
   const x=await call(a,b);
   if(a==="school")school=x.schoolName;
   else if(x.room===null){stop();room=null;invite=null;school=x.schoolName;}
   else if(x.roomId){if(room?.roomId!==x.roomId){stop();invite=null;}if(!room||room.roomId!==x.roomId||x.revision>=room.revision){room=x;school=x.mySchool;if(x.invite)invite=x.invite;if(x.status!=="waiting"){invite=null;if(x.status!=="paired")stop();}if(x.status==="paired")await connect();}}
   error="";return true;
  }catch(e){error=e.message;if(error==="invalid_session"){stop();token=null;room=null;school=null;invite=null;storage.removeItem("pvp-r6-token");}if(error==="rate_limited")blockedUntil=now()+60000;return false;}finally{busy=false;notify();}
 }
 async function tick(){
  if(busy||now()<blockedUntil)return;
  if(peer&&failedStates.includes(connection)){const failure=connection;stop(failure);notify();}
  if(peer&&connection==="connecting"){
   if(now()-connectedAt>=30000){stop("timeout");notify();return;}
   busy=true;
   try{const x=await call("signal_poll",{roomId:room.roomId,after:cursor});for(const m of x.messages){if(!Number.isSafeInteger(m.id)||m.id<=cursor)continue;if(!peer||!await peer.accept(m.message))throw Error("signal_rejected");cursor=m.id;}}
   catch(e){error=e.message;if(error==="rate_limited")blockedUntil=now()+60000;else if(error==="invalid_session"){stop();token=null;room=null;school=null;invite=null;storage.removeItem("pvp-r6-token");}else if(error==="signal_rejected"||failedStates.includes(connection))stop("signal_error");}
   finally{busy=false;notify();}
  }else if(!peer||peer&&connection==="connected")await run("resume");
 }
 return {run,tick,state,dispose:stop};
}
export function mountLobby({root,controller,copy,gameOrigin="https://baeguindex.com",incoming=null}){
 const doc=root.ownerDocument;const node=(tag,label)=>{const n=doc.createElement(tag);n.textContent=label;return n;};
 const title=node("h2","선생님 배구 · 1:1 · 25점 선취"), status=node("p","학교를 선택하세요"), labels=node("p",""), notice=node("p","");status.setAttribute("role","status");notice.setAttribute("aria-live","polite");
 const buttons={};const action=(id,label,fn)=>{const b=node("button",label);b.type="button";b.addEventListener("click",async()=>{await fn();render();});buttons[id]=b;return b;};
 const link=()=>controller.state().invite?gameOrigin+"/teacher-volleyball.html#invite="+controller.state().invite:null;
 const random=action("random","랜덤 매칭",()=>controller.run("random")),friend=action("friend","친구 초대",()=>controller.run("friend")),join=action("join","초대 참가",()=>controller.run("join",{invite:incoming})),recruit=action("recruit","공개 모집 링크 발급",()=>controller.run("recruit",{roomId:controller.state().room?.roomId})),share=action("share","초대 링크 복사",async()=>{const s=controller.state(),url=link();if(url)await copy(s.room.mode==="random"?"🏐 선생님 배구 1:1 대결 · 25점 선취 · 승리 포인트 2배 예정\n인디 라운지 모집 링크: "+url:url);}),cancel=action("cancel","대기방 나가기",()=>controller.run("cancel",{roomId:controller.state().room?.roomId}));
 root.append(title,status,labels,notice,random,friend,join,recruit,share,cancel);
 function render(){
  const s=controller.state(),r=s.room,active=r&&["waiting","queued","paired"].includes(r.status);
  labels.textContent=(s.school||"학교 미선택")+" VS "+(r?.opponentSchool||"상대 대기 중");
  status.textContent=r?.status==="paired"?"연결 상태: "+s.connection:r?.status==="queued"?"현재 10경기 진행 중 · 대기 "+r.queuePosition+"번":r?.status==="waiting"?"상대 선생님을 기다리는 중":s.school?"대전 방식을 선택하세요":"학교를 선택하세요";
  notice.textContent=s.error||"";
  for(const b of Object.values(buttons))b.disabled=s.busy;
  random.hidden=friend.hidden=!s.school||!!active;join.hidden=!s.school||!incoming||!!active;recruit.hidden=!s.canRecruit;share.hidden=!(active&&r.status==="waiting"&&s.invite);share.textContent=r?.mode==="random"?"인디 라운지 모집 문구 복사":"친구 초대 링크 복사";cancel.hidden=!active;
 }
 render();return {render,selectSchool:async schoolId=>{const ok=await controller.run("school",{schoolId});render();return ok;}};
}
