export function transport({pc,role,signal,onPacket=()=>{},onState=()=>{},now=()=>Date.now(),hz=20}){
 if(!["host","guest"].includes(role)||!Number.isFinite(hz)||hz<1||hz>30)throw Error("config");
 let closed=false,control=null,motion=null,last=-Infinity,seq=0,received=-1,remoteSet=false,started=false,announced=false,failed=false;
 let pending=[],chain=Promise.resolve(),out=Promise.resolve();
 const state=s=>{if(!closed)onState(s)};
 function checkOpen(){if(!closed&&!failed&&!announced&&control?.readyState==="open"&&motion?.readyState==="open"){announced=true;state("connected");}}
 function fail(s){if(closed||failed)return;failed=true;state(s);}

 const emit=x=>{const result=out.then(()=>closed||failed?undefined:signal(x));out=result.catch(()=>fail("signal_error"));return result};
 function bind(ch){
  if(closed||!["control","motion"].includes(ch.label)|| (ch.label==="control"?control:motion)){ch.close();return;}
  if(ch.label==="control")control=ch;else motion=ch;
  ch.onopen=checkOpen;
  ch.onclose=()=>fail("disconnected");
  ch.onerror=()=>fail("channel_error");
  ch.onmessage=e=>{
   if(closed||failed||typeof e.data!=="string"||e.data.length>2048)return;
   let m;try{m=JSON.parse(e.data)}catch{return}
   if(m?.v!==1||!Number.isSafeInteger(m.seq)||m.seq<0)return;
   if(ch.label==="motion"){if(m.kind!=="motion"||m.seq<=received)return;received=m.seq;}
   else if(!["ready","point","reset","finish","pause"].includes(m.kind))return;
   onPacket(m);
  };
  checkOpen();
 }
 pc.ondatachannel=e=>{if(role==="guest")bind(e.channel);else e.channel.close()};
 pc.onicecandidate=e=>{if(e.candidate)void emit({kind:"ice",candidate:e.candidate.toJSON?e.candidate.toJSON():e.candidate}).catch(()=>{})};
 pc.onconnectionstatechange=()=>{if(["failed","disconnected","closed"].includes(pc.connectionState))fail(pc.connectionState)};
 async function start(){
  if(closed||failed||started)return;started=true;
  if(role==="host"){
   bind(pc.createDataChannel("control",{ordered:true}));
   bind(pc.createDataChannel("motion",{ordered:false,maxRetransmits:0}));
   const offer=await pc.createOffer();await pc.setLocalDescription(offer);await emit({kind:"offer",description:pc.localDescription});
  }
 }
 async function receive(m){
  if(closed||failed)return false;
  if(m?.kind==="ice"){
   if(!m.candidate||typeof m.candidate.candidate!=="string"||m.candidate.candidate.length>4096)return false;
   if(!remoteSet){if(pending.length>=64)return false;pending.push(m.candidate);}else await pc.addIceCandidate(m.candidate);
   return true;
  }
  const expected=role==="host"?"answer":"offer";
  if(m?.kind!==expected||remoteSet||m.description?.type!==expected||typeof m.description.sdp!=="string"||m.description.sdp.length>65536)return false;
  await pc.setRemoteDescription(m.description);remoteSet=true;
  for(const c of pending)await pc.addIceCandidate(c);pending=[];
  if(role==="guest"){const answer=await pc.createAnswer();await pc.setLocalDescription(answer);await emit({kind:"answer",description:pc.localDescription});}
  return true;
 }
 function accept(m){const result=chain.then(()=>receive(m));chain=result.catch(()=>{fail("signal_error")});return result;}
 function send(kind,data){
  const moving=kind==="motion";if(!moving&&!["ready","point","reset","finish","pause"].includes(kind))return false;
  const c=moving?motion:control,t=now();
  if(closed||failed||c?.readyState!=="open"||!Number.isFinite(c.bufferedAmount)||c.bufferedAmount> (moving?8192:32768)||moving&&t-last<1000/hz)return false;
  try{const wire=JSON.stringify({v:1,kind,seq:seq++,data});if(wire.length>2048)return false;c.send(wire);if(moving)last=t;return true;}catch{return false}
 }
 function close(){if(closed)return;closed=true;pending=[];control?.close();motion?.close();pc.close();onState("closed");}
 return {start,accept,send,close};
}
