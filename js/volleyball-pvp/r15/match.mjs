import {finalLedger} from './contract.mjs';
export function matchSession({role,makeEngine,makeBridge,send,render,impact=()=>{},release=async()=>false,now=()=>Date.now(),onState=()=>{}}){
 let phase="connecting",snapshot=null,lastRemote=now(),lastSend=-Infinity,lastInput=-Infinity,lastFinal=-Infinity,readySent=false,guestReady=false,started=false,acked=false,releasing=false,released=false,terminal=null,finishedAt=0,pendingPoint=false;
 const ledger=finalLedger();let buffered={jump:false,spikePressed:false,dashPressed:false};
 function sendFinal(){const parts=ledger.packets(terminal);if(!parts.length)return false;for(const p of parts)if(!send("ready",p))return false;return bridge.publish({reliable:true});}
 const change=s=>{if(phase!==s){phase=s;onState(s)}};
 const validImpact=e=>e&&["left","right"].includes(e.side)&&typeof e.spike==="boolean"&&Number.isFinite(e.x)&&Number.isFinite(e.y)&&e.x>=0&&e.x<=900&&e.y>=0&&e.y<=500;
 const local=makeEngine({onImpact:e=>{impact(e);if(role==="host"&&validImpact(e))send("point",{type:"impact",...e});}});
 snapshot=local.capture();
 const bridge=makeBridge({role,send,engine:role==="host"?local:{present:s=>{snapshot=s;},releaseInput(){},pause(){if(snapshot?.phase!=="finished")snapshot={...snapshot,phase:"paused"};}}});
 function connected(){if(phase!=="connecting")return;lastRemote=now();change("handshake");if(role==="host"&&guestReady)startHost();}
 function startHost(){if(phase!=="handshake"&&phase!=="playing")return;if(started){send("ready",{type:"start"});return;} if(!send("ready",{type:"start"}))return; started=true;local.start();change("playing");}
 function receive(p){
  if(["closed","connection_lost"].includes(phase))return false;
  const d=p?.data;
  if(p?.kind==="ready"&&d?.type==="ready"&&role==="host"&&["connecting","handshake","playing"].includes(phase)){lastRemote=now();guestReady=true;startHost();return true;}
  if(p?.kind==="ready"&&d?.type==="start"&&role==="guest"&&["handshake","playing"].includes(phase)){lastRemote=now();started=true;change("playing");return true;}
  if(p?.kind==="ready"&&d?.type==="finish_ack"&&role==="host"&&phase==="finished"&&d.frame===terminal?.frame){acked=true;return true;}
  if(!started)return false;
  if(role==="guest"&&p?.kind==="ready"&&d?.type==="item_ledger"&&["playing","finished"].includes(phase)){return ledger.accept(d);}
  if(p?.kind==="point"&&d?.type==="impact"&&role==="guest"&&phase==="playing"&&validImpact(d)){impact({...d,side:d.side==="left"?"right":"left",x:900-d.x});return true;}
  if(!["playing","finished"].includes(phase))return false;
  if(phase==="finished"&&role==="guest"&&p?.kind!=="finish")return false;
  const ok=bridge.receive(p);if(!ok)return false;lastRemote=now();
  if(role==="guest"&&snapshot.phase==="finished"){const items=ledger.read(snapshot.frame);if(items===null)return false;snapshot={...snapshot,itemEvents:{left:items}};terminal=snapshot;change("finished");send("ready",{type:"finish_ack",frame:snapshot.frame});}
  return true;
 }
 function tick(input={x:0,y:0,jump:false}){
  const t=now();
  if(phase==="handshake"){if(t-lastRemote>30000){disconnect();return;}if(role==="guest"&&t-lastSend>=500){readySent=send("ready",{type:"ready"})||readySent;lastSend=t;}return;}
  if(phase==="finished"){if(t-lastFinal>=500){if(role==="host"&&!acked)sendFinal();else if(role==="guest"&&terminal)send("ready",{type:"finish_ack",frame:terminal.frame});lastFinal=t;}return;}
  if(phase!=="playing")return;
  if(t-lastRemote>3000){disconnect();return;}
  if(role==="host"){
   local.setInput("left",input);const old=local.capture();local.step();snapshot=local.capture();
   if(snapshot.leftScore!==old.leftScore||snapshot.rightScore!==old.rightScore)pendingPoint=true;
   if(snapshot.phase==="finished"){terminal=snapshot;finishedAt=t;change("finished");sendFinal();lastFinal=t;}
   else if(pendingPoint){if(bridge.publish({reliable:true}))pendingPoint=false;}
   if(t-lastSend>=50&&phase==="playing"){bridge.publish();lastSend=t;}
  }else{
   buffered.jump ||= !!input.jump;buffered.spikePressed ||= !!input.spikePressed;buffered.dashPressed ||= !!input.dashPressed;
   if(t-lastInput>=50){bridge.input({...input,...buffered});buffered={jump:false,spikePressed:false,dashPressed:false};lastInput=t;}
  }
 }
 async function settle(){
  if(role!=="host"||phase!=="finished"||(!acked&&now()-finishedAt<5000)||releasing)return false;
  if(released)return true;
  releasing=true;try{released=!!await release();return released;}catch{return false;}finally{releasing=false;}
 }
 function disconnect(){if(["closed","connection_lost","finished"].includes(phase))return;local.releaseInput();local.pause();bridge.disconnect();snapshot={...snapshot,phase:"paused"};change("connection_lost");}
 function draw(){render(snapshot);}
 function close(){local.releaseInput();bridge.disconnect();change("closed");}
 return {connected,receive,tick,settle,disconnect,draw,close,state:()=>({phase,snapshot,acked,released,readySent,canSettle:role==="host"&&phase==="finished"&&(acked||now()-finishedAt>=5000)})};
}
