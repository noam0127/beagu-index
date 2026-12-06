import {engine} from '../../../js/volleyball-pvp/r15/engine.mjs';
import {officialStats} from '../../../js/volleyball-pvp/r15/contract.mjs';
import {matchSession} from '../../../js/volleyball-pvp/r15/match.mjs';
import {gameBridge} from '../../../js/volleyball-pvp/r14/game-bridge.mjs';
import {officialDuel} from '../../../js/volleyball-pvp/r16/duel-api.mjs';
import {casLobby} from '../r29/lobby.mjs';

// Offline regression only: real application modules; deterministic virtual clock,
// in-memory signaling/DB and official API response stubs. Never contacts production.
const assert=(v,m)=>{if(!v)throw Error(m);};
let passed=0;
const check=(v,m)=>{assert(v,m);passed++;};
async function lobbyTest(mode){
 let t=1700000000000,serial=0,row={revision:0,state:{version:1,order:0,issued:{minute:-1,n:0},sessions:[],rooms:[],links:[],nonces:[]}};
 const schools={AAAA001:'Test A',BBBB002:'Test B'};
 const deps={read:async()=>JSON.parse(JSON.stringify(row)),commit:async(revision,state)=>{if(row.revision!==revision)return false;row={revision:revision+1,state:JSON.parse(JSON.stringify(state))};return true;},clock:()=>t,randomHex:n=>(++serial).toString(16).padStart(n*2,'0'),hash:async x=>'mock:'+x,resolveSchool:async id=>({eligible:true,school_id:id,school_name:schools[id]}),wait:async()=>{}};
 const req=(action,body={},token)=>casLobby(deps,{action,body,token});
 const a=(await req('session')).token,b=(await req('session')).token;
 check(!!a&&!!b&&a!==b,mode+' sessions');
 check((await req('school',{schoolId:'AAAA001'},a)).ok&&(await req('school',{schoolId:'BBBB002'},b)).ok,mode+' schools');
 const first=await req(mode,{},a);
 check(first.status==='waiting',mode+' wait');
 const second=mode==='random'?await req('random',{},b):await req('join',{invite:first.invite},b);
 const host=await req('resume',{},a);
 check(host.status==='paired'&&second.status==='paired'&&host.roomId===second.roomId&&host.role==='host'&&second.role==='guest',mode+' pair');
 check(host.opponentSchool==='Test B'&&second.opponentSchool==='Test A',mode+' schools mirrored');
 const roomId=host.roomId;
 check((await req('signal_send',{roomId,message:{kind:'offer',description:{type:'offer',sdp:'mock offer'}}},a)).ok,mode+' offer');
 const inbox=await req('signal_poll',{roomId,after:0},b);
 check(inbox.messages[0].message.kind==='offer',mode+' delivery');
 check((await req('signal_send',{roomId,message:{kind:'answer',description:{type:'answer',sdp:'mock answer'}}},b)).ok,mode+' answer');
 check((await req('signal_poll',{roomId,after:0},a)).messages[0].message.kind==='answer',mode+' answer delivery');
 check((await req('finish',{roomId},a)).status==='finished',mode+' finish');
 check((await req('resume',{},b)).status==='finished',mode+' guest finish');
 t+=601000;
 await req('resume',{},a);
 check(row.state.rooms.length===0,mode+' cleanup');
}
async function gameTest(seed){
 let time=0,queue=[],host,guest,releaseCount=0;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const make=role=>matchSession({role,makeEngine:o=>engine({...o,random}),makeBridge:gameBridge,send:(kind,data)=>{queue.push({to:role==='host'?'guest':'host',packet:{kind,data:JSON.parse(JSON.stringify(data))}});return true;},render:()=>{},now:()=>time,release:async()=>{releaseCount++;return true;}});
 host=make('host');guest=make('guest');host.connected();guest.connected();
 const flush=()=>{let n=0;while(queue.length){assert(++n<1000,'queue bound');const x=queue.shift();(x.to==='host'?host:guest).receive(x.packet);}};
 let f=0;
 for(;f<180000;f++){time+=1000/60;host.tick({x:0,y:0,jump:false});guest.tick({x:0,y:0,jump:false});flush();if(host.state().phase==='finished'&&guest.state().phase==='finished')break;if([host.state().phase,guest.state().phase].includes('connection_lost'))break;}
 const h=host.state(),g=guest.state();
 check(h.phase==='finished'&&g.phase==='finished','both finish');
 check(h.snapshot.leftScore===g.snapshot.rightScore&&h.snapshot.rightScore===g.snapshot.leftScore,'mirror result');
 check(Math.max(h.snapshot.leftScore,h.snapshot.rightScore)===25,'target 25');
 check(h.acked&&await host.settle()&&await host.settle()&&releaseCount===1,'ack and single release');
 const stats=[officialStats(h.snapshot),officialStats(g.snapshot)];
 check(stats.every(Boolean)&&stats.filter(x=>x.victory).length===1,'both official stats');
 const records=[];
 for(let i=0;i<2;i++){
  const id=i?'BBBB002':'AAAA001',calls=[];
  const api=officialDuel({schoolId:id,makeStats:officialStats,request:async(method,b)=>{calls.push(b);if(b.action==='start')return {school:{eligible:true,school_id:id},session:'12345678-1234-1234-1234-123456789012',duelTicket:'a'.repeat(64)};const multiplier=b.stats.victory?2:1;return {score:b.stats.finalScore*multiplier,duelMultiplier:multiplier,recorded:true};}});
  check(await api.start(),'official start stub');
  const snap=i?g.snapshot:h.snapshot;
  const result=await api.finish(snap),again=await api.finish(snap);
  check(result&&result.score===stats[i].finalScore*(stats[i].victory?2:1)&&result.duelMultiplier===(stats[i].victory?2:1),'multiplier');
  check(result===again&&calls.length===2&&calls.every(c=>c.matchMode==='duel'),'single submit');
  records.push(result.score);
 }
 return {frames:f+1,score:[h.snapshot.leftScore,h.snapshot.rightScore],stubPoints:records};
}
await lobbyTest('random');await lobbyTest('friend');
const results=[];for(const seed of [1,2,3,4,5])results.push({seed,...await gameTest(seed)});
console.log(JSON.stringify({passed,results,scope:'offline only; no real RTC, network, humans or actual DB points'}));
