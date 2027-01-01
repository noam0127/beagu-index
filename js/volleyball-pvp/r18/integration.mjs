export function composeDuel({picker,ranking,requestLobby,storage,makePC,makeTransport,makeMatch,makeOfficial,makeStats,makeController,onState=()=>{},onResult=()=>{},onNotice=()=>{},confirmChange=()=>false,enabled=false}){
 if(enabled!==true)throw Error("duel_gateway_not_enabled");
 if(!picker||typeof picker.get!=="function"||typeof picker.setLocked!=="function"||typeof ranking?.request!=="function"||typeof requestLobby!=="function")throw Error("duel_dependencies_unavailable");
 let selected=null,choice=null,selectionBusy=false,selectionSerial=0,locked=false,current=null,controller,disposed=false;
 const active=r=>["waiting","queued","paired"].includes(r?.status);
 const choiceView=()=>choice?{school_id:choice.school_id,school_name:choice.school_name,eligible:choice.eligible===true,difficulty:choice.difficulty}:null;
 // 배경 resume 폴링의 짧은 busy 로는 선택기를 잠그지 않는다(선택기 복원·검색이 serial 증가로 취소되지 않게).
 const report=s=>{const wanted=selectionBusy||active(s.room);if(wanted!==locked){locked=wanted;picker.setLocked(wanted);}onState({...s,school:selected?s.school:null,selectedSchool:selected?.school_id??null,choice:choiceView(),busy:s.busy||selectionBusy});};
 function makePeer(opts){
  const room=controller.state().room,chosen=selected;
  if(!room?.roomId||!chosen||chosen.school_name!==room.mySchool)throw Error("school_mismatch");
  const id=room.roomId,record=makeOfficial({schoolId:chosen.school_id,request:ranking.request.bind(ranking),makeStats});
  if(!record)throw Error("record_unavailable");
  let closed=false,starting=false,ready=false,submitted=false,net,game;
  const entry={id,tick:input=>{if(!closed&&ready){game.tick(input);finish();}},draw:()=>game?.draw(),state:()=>game?.state(),settle:()=>game?.settle()};
  function finish(){
   const s=game.state();if(s.phase!=="finished"||submitted||!ready)return;
   submitted=true;const terminal=s.snapshot;
   Promise.resolve(record.finish(terminal)).then(result=>{if(!disposed)onResult({roomId:id,result,confirmed:!!result,snapshot:terminal});},()=>{if(!disposed)onResult({roomId:id,result:null,confirmed:false,snapshot:terminal});});
  }
  function fail(code){if(closed)return;game.disconnect();opts.onState(code);}
  game=makeMatch({role:opts.role,send:(kind,data)=>!closed&&!!net?.send(kind,data),release:()=>controller.run("finish",{roomId:id}),onState:phase=>{if(!closed&&current===entry){onNotice({roomId:id,phase});if(phase==="connection_lost")queueMicrotask(()=>{if(!closed&&current===entry)controller.fail("connection_lost");});}}});
  net=makeTransport({pc:makePC(),role:opts.role,signal:opts.signal,onPacket:p=>{if(closed)return;if(ready||opts.role==="host"&&p?.kind==="ready"&&p.data?.type==="ready"){game.receive(p);if(ready)finish();}},onState:s=>{
   if(closed)return;
   if(s==="connected"){
    if(starting)return;starting=true;
    Promise.resolve(record.start()).then(ok=>{if(closed){record.cancel();return;}if(!ok){fail("signal_error");onNotice({roomId:id,phase:"record_start_failed"});return;}ready=true;opts.onState("connected");game.connected();},()=>{if(!closed)fail("signal_error");});
   }else if(["failed","disconnected","channel_error","signal_error","closed"].includes(s)){if(game.state().phase==="finished"){finish();return;}fail(s);}else opts.onState(s);
  }});
  current=entry;
  return {start:()=>net.start(),accept:m=>net.accept(m),close(){if(closed)return;finish();closed=true;if(game.state().phase!=="finished"){game.close();record.cancel();}net.close();if(current===entry)current=null;}};
 }
 controller=makeController({request:requestLobby,storage,makeTransport:makePeer,onChange:report});
 async function choose(school){
  if(disposed||selectionBusy||active(controller.state().room))return false;
  const serial=++selectionSerial;selected=null;report(controller.state());
  if(!school||school.eligible!==true||typeof school.school_name!=="string"||!school.school_name||!/^[A-Z0-9]{7}$/.test(school.school_id||""))return false;
  selectionBusy=true;report(controller.state());
  try{
   const ok=await controller.run("school",{schoolId:school.school_id});
   if(disposed||serial!==selectionSerial||!ok||controller.state().school!==school.school_name){if(!disposed)onNotice({phase:"school_selection_failed"});return false;}
   choice=school;selected={school_id:school.school_id,school_name:school.school_name};return true;
  }finally{selectionBusy=false;if(!disposed)report(controller.state());}
 }
 // 2027-01-01 입장 통일: 학교를 고르는 즉시가 아니라 「▶ 이 학교로 시작」(begin)을 눌러 로비로 들어간다.
 // 로비에 들어온 뒤(대기 전) 학교를 바꾸면 기존처럼 그 학교로 다시 선택한다.
 picker.onChange=school=>{
  if(disposed)return;
  choice=school&&school.school_id?school:null;
  if(selectionBusy||!choice||choice.eligible!==true||!selected||active(controller.state().room)){report(controller.state());return;}
  if(choice.school_id!==selected.school_id)void choose(choice);else report(controller.state());
 };
 async function begin(){
  if(disposed||selectionBusy||active(controller.state().room))return false;
  const school=picker.get();
  if(!school||school.eligible!==true){choice=school&&school.school_id?school:null;report(controller.state());return false;}
  choice=school;
  return choose(school);
 }
 picker.onRequestChange=async()=>{if(disposed||selectionBusy)return;if(active(controller.state().room)){if(!confirmChange()||!await controller.run("home"))return;}selected=null;choice=null;selectionSerial++;picker.resetForChange();report(controller.state());};
 const exposed={run(a,b){if(disposed||selectionBusy)return Promise.resolve(false);if(["random","friend","join","rematch"].includes(a)&&!selected)return Promise.resolve(false);return controller.run(a,b);},tick:()=>disposed?undefined:controller.tick(),state:()=>{const s=controller.state();return {...s,school:selected?s.school:null,selectedSchool:selected?.school_id??null,choice:choiceView(),busy:s.busy||selectionBusy};},dispose(){disposed=true;selectionSerial++;controller.dispose();picker.onChange=null;picker.onRequestChange=null;picker.setLocked(false);}};
 return {controller:exposed,choose,begin,frame(input){const e=current;if(e){e.tick(input);e.draw();if(e.state()?.canSettle&&!e.state()?.released)void e.settle();}},match:()=>current?.state()??null,dispose:exposed.dispose};
}
