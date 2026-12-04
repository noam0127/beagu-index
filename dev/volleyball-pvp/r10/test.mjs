import {matchSession} from './match.mjs';
import {localLobby} from './local-lobby.mjs';
async function verify(matchSession,localLobby){
 let n=0;const check=x=>{if(!x)throw Error("R10 "+(n+1));n++};let t=0,i=0;
 const req=localLobby({now:()=>t,token:n=>String(++i).padStart(n*2,"0"),schools:new Map([["a","가람초"],["b","푸른초"]]),maxGames:10});
 const create=school=>{const k=req("session").token;check(req("school",{schoolId:school},k).ok);return k;};
 const a=create("a"),b=create("b");const r=req("random",{},a);t=15000;const link=req("recruit",{roomId:r.roomId},a).invite;
 const joined=req("join",{invite:link},b);check(joined.status==="paired"&&joined.opponentSchool==="가람초");
 check(req("signal_send",{roomId:r.roomId,message:{kind:"offer",description:{type:"offer",sdp:"x"}}},a).ok);
 check(req("signal_poll",{roomId:r.roomId,after:0},b).messages.length===1);check(req("signal_poll",{roomId:r.roomId,after:0},a).messages.length===0);
 const c=create("a"),d=create("b");const c1=req("join",{invite:link},c);check(c1.status==="waiting");check(req("join",{invite:link},d).roomId===c1.roomId);
 check(req("signal_poll",{roomId:r.roomId,after:0},c).code==="room_unavailable");
 const sendH=[],sendG=[];let time=0,finished=false,releases=0,impacts=[],hostInput=0;
 const initial={frame:0,phase:"ready",leftScore:0,rightScore:0,left:{x:210,y:420,vx:0,vy:0},right:{x:690,y:420,vx:0,vy:0},balls:[{x:215,y:223,vx:6.1,vy:-6.3}]};
 const makeEngine=()=>{let s={...initial};return {capture:()=>s,start(){s={...s,phase:"playing"}},step(){s={...s,frame:s.frame+1,leftScore:finished?25:0,phase:finished?"finished":"playing"}},setInput(){hostInput++},remoteInput(){},releaseInput(){},pause(){s={...s,phase:"paused"}}}};
 const makeBridge=({role,send,engine})=>({publish:o=>send(o?.reliable?"finish":"motion",{type:"snapshot",...engine.capture()}),input:d=>send("motion",{type:"input",...d}),receive:p=>{if(role==="host"&&p.data?.type==="input")return true;if(role==="guest"&&p.data?.type==="snapshot"){engine.present(p.data);return true;}return false;},disconnect(){}});
 const h=matchSession({role:"host",makeEngine,makeBridge,send:(kind,data)=>{sendH.push({kind,data});return true},render(){},now:()=>time,release:async()=>{releases++;return true}});
 const g=matchSession({role:"guest",makeEngine,makeBridge,send:(kind,data)=>{sendG.push({kind,data});return true},render(){},impact:e=>impacts.push(e),now:()=>time});
 h.connected();g.connected();g.tick();check(sendG[0].data.type==="ready"&&h.receive(sendG.shift()));check(h.state().phase==="playing"&&g.receive(sendH.shift()));check(g.state().phase==="playing");
 g.tick({x:1,y:0,jump:false,spikePressed:true});check(h.receive(sendG.shift()));h.tick({x:1,y:0,jump:false});check(hostInput===1&&g.receive(sendH.shift()));
 check(g.receive({kind:"point",data:{type:"impact",side:"left",spike:true,x:100,y:200}})&&impacts[0].x===800&&impacts[0].side==="right");
 finished=true;time=100;h.tick();check(h.state().phase==="finished"&&!await h.settle());check(g.receive(sendH.shift())&&g.state().phase==="finished");
 check(h.receive(sendG.shift())&&h.state().acked);check(await h.settle()&&releases===1);check(await h.settle()&&releases===1);
 const h2=matchSession({role:"host",makeEngine,makeBridge,send:()=>true,render(){},now:()=>time});h2.connected();time+=30001;h2.tick();check(h2.state().phase==="connection_lost");
 return n;
}
console.log('PASS '+await verify(matchSession,localLobby)+' R10 assertions');
