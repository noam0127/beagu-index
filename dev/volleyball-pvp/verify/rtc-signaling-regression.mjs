import {transport} from '../../../js/volleyball-pvp/r12/transport.mjs';

// Deterministic signaling regression: fake RTC primitives, actual transport.
// Does not create a real ICE/DTLS/SCTP connection or contact any backend.
let checks=0;
function check(v,m){if(!v)throw Error(m);checks++;}
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
function fakeChannel(label,options={}){return {label,options,readyState:'connecting',bufferedAmount:0,sent:[],send(s){this.sent.push(s);},close(){this.readyState='closed';this.onclose?.();},open(){this.readyState='open';this.onopen?.();},message(m){this.onmessage?.({data:JSON.stringify(m)});}};}
function fakePC(){
 const channels=[],added=[],log=[];
 return {channels,added,log,connectionState:'new',localDescription:null,remoteDescription:null,createDataChannel(l,o){const c=fakeChannel(l,o);channels.push(c);return c;},async createOffer(){return {type:'offer',sdp:'test offer'};},async createAnswer(){return {type:'answer',sdp:'test answer'};},async setLocalDescription(d){this.localDescription=d;log.push('local:'+d.type);},async setRemoteDescription(d){this.remoteDescription=d;log.push('remote:'+d.type);},async addIceCandidate(c){if(!this.remoteDescription)throw Error('missing remote');added.push(c);log.push('ice');},close(){this.connectionState='closed';this.onconnectionstatechange?.();}};
}
const candidate={candidate:'candidate:test',sdpMid:'0',sdpMLineIndex:0};
for(const role of ['host','guest']){
 let time=0;
 const pc=fakePC(),out=[],states=[],packets=[];
 const peer=transport({pc,role,signal:async m=>out.push(m),onState:s=>states.push(s),onPacket:p=>packets.push(p),now:()=>time});
 await peer.start();await peer.start();
 if(role==='host'){
  check(pc.channels.length===2,'host two channels exactly once');
  check(pc.channels[0].options.ordered===true&&pc.channels[1].options.ordered===false&&pc.channels[1].options.maxRetransmits===0,'channel config');
  check(out.length===1&&out[0].kind==='offer','offer once');
 }else{
  check(out.length===0&&pc.channels.length===0,'guest waits for offer');
 }
 check(await peer.accept({kind:'ice',candidate}),'ICE received before SDP');
 check(pc.added.length===0,'ICE buffered');
 const type=role==='host'?'answer':'offer';
 check(await peer.accept({kind:type,description:{type,sdp:'test remote'}}),'remote SDP accepted');
 check(pc.log.indexOf('remote:'+type)<pc.log.indexOf('ice')&&pc.added.length===1,'SDP before buffered ICE');
 if(role==='guest')check(out.length===1&&out[0].kind==='answer','guest answer once');
 check(await peer.accept({kind:'ice',candidate})&&pc.added.length===2,'late ICE accepted');
 check(!(await peer.accept({kind:'ice',candidate:{candidate:'x'.repeat(4097)}})),'oversize ICE rejected');
 check(!(await peer.accept({kind:type,description:{type,sdp:'test remote'}})),'duplicate SDP rejected');
 let [control,motion]=pc.channels;
 if(role==='guest'){control=fakeChannel('control');motion=fakeChannel('motion');pc.ondatachannel({channel:control});pc.ondatachannel({channel:motion});}
 const invalid=fakeChannel('invalid');pc.ondatachannel({channel:invalid});check(invalid.readyState==='closed','unknown channel rejected');
 control.open();check(!states.includes('connected'),'single channel insufficient');motion.open();check(states.filter(s=>s==='connected').length===1,'both channels connected');motion.onopen();check(states.filter(s=>s==='connected').length===1,'one connected announcement');
 check(peer.send('ready',{type:'ready'})&&control.sent.length===1,'control send');
 check(peer.send('motion',{x:1})&&!peer.send('motion',{x:2}),'motion throttle');
 time+=60;check(peer.send('motion',{x:3}),'motion resumes');
 control.bufferedAmount=40000;check(!peer.send('point',{}),'control backpressure');control.bufferedAmount=0;
 motion.bufferedAmount=9000;time+=60;check(!peer.send('motion',{}),'motion backpressure');motion.bufferedAmount=0;
 check(!peer.send('finish',{x:'x'.repeat(2100)}),'oversize packet rejected');
 motion.message({v:1,seq:10,kind:'motion',data:{x:2}});motion.message({v:1,seq:9,kind:'motion',data:{x:1}});motion.message({v:1,seq:11,kind:'ready',data:{}});
 control.message({v:1,seq:12,kind:'motion',data:{}});control.message({v:1,seq:13,kind:'finish',data:{}});
 check(packets.length===2&&packets[0].seq===10&&packets[1].kind==='finish','packet filter and sequence');
 pc.onicecandidate({candidate});await flush();check(out.some(m=>m.kind==='ice'),'outbound ICE');
 pc.connectionState='failed';pc.onconnectionstatechange();check(states.includes('failed')&&!peer.send('ready',{}),'fail closed');
 peer.close();peer.close();check(states.filter(s=>s==='closed').length===1&&!(await peer.accept({kind:'ice',candidate})),'idempotent close');
}
{
 const pc=fakePC(),states=[];
 const peer=transport({pc,role:'host',signal:async()=>{throw Error('signal unavailable');},onState:s=>states.push(s)});
 let failed=false;try{await peer.start();}catch{failed=true;}await flush();
 check(failed&&states.includes('signal_error'),'signal error propagated');peer.close();
}
console.log(JSON.stringify({checks,scope:'fake RTC primitives; actual transport logic; no network'}));
