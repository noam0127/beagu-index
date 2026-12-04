import {transport as T} from './transport.mjs';
import {matchSession as M} from './match.mjs';
import {engine as E} from '../r11/engine.mjs';
import {gameBridge as B} from '../r11/game-bridge.mjs';
import {lobbyUI as U} from './ui.mjs';
import {localLobby as L} from '../r10/local-lobby.mjs';
async function verify({T,M,E,B,U,L}){
 let n=0;const check=x=>{if(!x)throw Error("R12 assertion "+(n+1));n++};let t=0,idx=0;
 const api=L({now:()=>t,token:k=>String(++idx).padStart(k*2,"0"),schools:new Map([["a","가람초"],["b","푸른초"]])});
 const a=api("session").token,b=api("session").token;api("school",{schoolId:"a"},a);api("school",{schoolId:"b"},b);const r=api("random",{},a);api("random",{},b);
 const hostOut=[],guestOut=[],hs=[],gs=[],rendered=[];let released=0;
 const host=M({role:"host",makeEngine:E,makeBridge:B,send:(kind,data)=>{hostOut.push({kind,data});return true;},render(){},now:()=>t,release:async()=>{released++;return api("finish",{roomId:r.roomId},a).ok;}});
 const guest=M({role:"guest",makeEngine:E,makeBridge:B,send:(kind,data)=>{guestOut.push({kind,data});return true;},render:s=>rendered.push(s),now:()=>t});
 guest.connected();guest.tick();check(host.receive(guestOut.shift()));check(host.state().phase==="connecting");host.connected();check(host.state().phase==="playing");check(guest.receive(hostOut.shift())&&guest.state().phase==="playing");
 let frames=0;
 while(host.state().phase==="playing"&&frames++<30000){t+=1000/60;guest.tick({x:0,y:0,jump:false,spikePressed:frames===3||frames===9});while(guestOut.length)host.receive(guestOut.shift());host.tick({x:0,y:0,jump:false,spikePressed:frames===3||frames===9});while(hostOut.length)guest.receive(hostOut.shift());}
 check(host.state().phase==="finished");check(guest.state().phase==="finished");check(host.state().snapshot.leftScore===guest.state().snapshot.rightScore&&host.state().snapshot.rightScore===guest.state().snapshot.leftScore);check(Math.max(host.state().snapshot.leftScore,host.state().snapshot.rightScore)===25);check(guest.state().snapshot.effects.power.length===2);
 guest.draw();check(rendered.at(-1).phase==="finished");check(!await host.settle());while(guestOut.length)host.receive(guestOut.shift());check(host.state().acked);check(await host.settle()&&released===1);check(await host.settle()&&released===1);check(api("resume",{},b).room===null);
 function ch(label){return {label,readyState:"open",bufferedAmount:0,send(){},close(){this.readyState="closed"}}}
 const peer={close(){},async setRemoteDescription(){},async createAnswer(){return {type:"answer",sdp:"a"}},async setLocalDescription(x){this.localDescription=x},async addIceCandidate(){}};
 const states=[];const net=T({pc:peer,role:"guest",signal:async()=>{},onState:s=>states.push(s)});const c=ch("control"),m=ch("motion");peer.ondatachannel({channel:c});peer.ondatachannel({channel:m});check(states.join(",")==="connected");c.onopen();m.onopen();check(states.length===1);check(net.send("ready",{}));c.onclose();check(states.at(-1)==="disconnected"&&!net.send("motion",{}));net.close();
 let attempts=0,closes=0,room={ok:true,roomId:"q",role:"host",status:"paired",mode:"random",revision:1,target:25,mySchool:"A",opponentSchool:"B"},token="token";
 const storage={getItem:()=>token,setItem(){},removeItem(){}};
 const ctl=U({storage,request:async(action)=>action==="cancel"?{...room,status:"cancelled",revision:2}:room,makeTransport:()=>{attempts++;return {start:async()=>{throw Error("setup");},close(){closes++}};}});
 check(!await ctl.run("resume"));check(ctl.state().connection==="signal_error"&&closes===1);await ctl.tick();check(attempts===1&&ctl.state().connection==="signal_error");check(await ctl.run("cancel",{roomId:"q"})&&ctl.state().room.status==="cancelled"&&ctl.state().connection==="idle");
 return {n,frames,score:[host.state().snapshot.leftScore,host.state().snapshot.rightScore]};
}
console.log(await verify({T,M,E,B,U,L}));
