import {transport} from './transport.mjs';
import {signaling} from './signaling.mjs';
import {budget} from './budget.mjs';
async function verify(transport,signaling,budget){
 let n=0;const check=(x)=>{if(!x)throw Error("assertion "+(n+1));n++};
 function channel(label,opts){return {label,opts,readyState:"open",bufferedAmount:0,sent:[],send(x){this.sent.push(x)},close(){this.readyState="closed"}}}
 function peer(){return {channels:[],added:[],createDataChannel(l,o){const c=channel(l,o);this.channels.push(c);return c},async createOffer(){return {type:"offer",sdp:"o"}},async createAnswer(){return {type:"answer",sdp:"a"}},async setLocalDescription(d){this.localDescription=d},async setRemoteDescription(d){this.remoteDescription=d},async addIceCandidate(c){this.added.push(c)},close(){this.closed=true}}}
 let t=0,states=[],packets=[],sent=[],p=peer();const h=transport({pc:p,role:"host",signal:async x=>sent.push(x),onPacket:x=>packets.push(x),onState:x=>states.push(x),now:()=>t});
 await h.start();check(p.channels.length===2);check(p.channels[0].opts.ordered===true);check(p.channels[1].opts.maxRetransmits===0&&!p.channels[1].opts.ordered);check(sent[0].kind==="offer");await h.start();check(sent.length===1);
 check(await h.accept({kind:"ice",candidate:{candidate:"x"}})&&p.added.length===0);check(await h.accept({kind:"answer",description:{type:"answer",sdp:"a"}})&&p.added.length===1);check(!await h.accept({kind:"offer",description:{type:"offer",sdp:"o"}}));
 p.channels[0].onopen();check(states.at(-1)==="connected");check(h.send("motion",{x:1}));check(!h.send("motion",{x:2}));t=50;check(h.send("motion",{x:2}));p.channels[1].bufferedAmount=9000;t=100;check(!h.send("motion",{}));check(h.send("point",{left:1}));check(!h.send("unknown",{}));check(!h.send("point",{x:"a".repeat(3000)}));
 const motion=p.channels[1];motion.onmessage({data:JSON.stringify({v:1,kind:"motion",seq:5,data:{}})});motion.onmessage({data:JSON.stringify({v:1,kind:"motion",seq:4,data:{}})});check(packets.length===1);motion.onmessage({data:"{"});check(packets.length===1);
 h.close();check(p.closed&&p.channels.every(c=>c.readyState==="closed")&&!h.send("point",{}));
 p=peer();sent=[];const g=transport({pc:p,role:"guest",signal:async x=>sent.push(x)});await g.start();check(p.channels.length===0);check(await g.accept({kind:"offer",description:{type:"offer",sdp:"o"}})&&sent[0].kind==="answer");g.close();
 const mem=(a,r)=>["A","B"].includes(a)&&r==="r"?{actor:a,room:r,role:a==="A"?"host":"guest",status:"paired",expiresAt:999999}:null;
 const s=signaling({member:mem,now:()=>t,limit:6});check(!s("C","r","poll").ok);check(!s("A","x","poll").ok);check(!s("B","r","send",{message:{kind:"offer",description:{type:"offer",sdp:"o"}}}).ok);
 check(s("A","r","send",{message:{kind:"offer",description:{type:"offer",sdp:"o"},secret:"x"}}).ok);check(s("A","r","poll").messages.length===0);const poll=s("B","r","poll");check(poll.messages.length===1&&!Object.hasOwn(poll.messages[0].message,"secret"));check(s("B","r","poll",{after:poll.messages[0].id}).messages.length===0);check(!s("A","r","send",{message:{kind:"motion",data:{}}}).ok);check(s("A","r","poll").ok);check(s("A","r","poll").ok);check(s("A","r","poll").ok);check(s("A","r","poll").code==="rate_limited");
 const b=budget({players:100});check(b.matches===50&&b.realtimeMessages===2400000&&b.peerSignalRequests===3900&&b.peerGameplayServerMessages===0);check(budget({players:5}).active===4);check(budget({players:100,relayShare:1}).estimatedRelayBytes===384000000);
 return n;
}
console.log('PASS '+await verify(transport,signaling,budget)+' R5 assertions');
