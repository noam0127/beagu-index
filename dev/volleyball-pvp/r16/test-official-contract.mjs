import {webcrypto as crypto} from 'node:crypto';
import {officialDuel} from './duel-api.mjs';
import {officialStats,scoreContract} from '../r15/contract.mjs';
async function duelTicket({secret,session,signature,subtle=crypto.subtle}){
 if(typeof secret!=="string"||!secret||typeof session!=="string"||!/^[0-9a-f-]{36}$/i.test(session))throw Error("invalid_session");
 const encoder=new TextEncoder(),key=await subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]),msg=encoder.encode("arcade-duel-mode-v1:"+session);
 if(signature===undefined){const bytes=new Uint8Array(await subtle.sign("HMAC",key,msg));return Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");}
 if(typeof signature!=="string"||!/^[0-9a-f]{64}$/.test(signature))return false;
 return subtle.verify("HMAC",key,Uint8Array.from(signature.match(/../g),x=>parseInt(x,16)),msg);
}
const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
function verifiedVolleyballItemScore(result,tenths,player,cpu) {
 const events=result?.itemScoreEvents??[];
 const claimed=result?.itemScoreDelta??0;
 if(!Array.isArray(events)||events.length>256||!int(claimed,-50000,50000)||
    events.length>Math.floor(tenths/10/3)+3)throw new Error("invalid_item_score");
 let total=0,lastTime=-1,lastPlayer=0,lastCpu=0;
 for(const e of events){
  if(!e||!["salary","bonus","bullying","report"].includes(e.kind)||
     !int(e.t,0,tenths*6+5)||e.t<lastTime||
     !int(e.player,lastPlayer,player)||!int(e.cpu,lastCpu,cpu)||
     !int(e.delta,-50000,50000))throw new Error("invalid_item_event");
  const base=Math.max(0,e.player*100-e.cpu*50);
  const secondsBonus=Math.min(900,Math.floor(e.t/60))*4;
  const current=Math.max(0,base+secondsBonus+total);
  const actual=e.kind==="salary"?100:e.kind==="bonus"?200:
    e.kind==="bullying"?-Math.ceil(current*.1):-Math.ceil(current*.25);
  if(actual!==e.delta)throw new Error("invalid_item_delta");
  total+=actual;lastTime=e.t;lastPlayer=e.player;lastCpu=e.cpu;
 }
 if(total!==claimed)throw new Error("invalid_item_score");
 return total;
}
function scoreFromVolleyball25(result,elapsed) {
 const player=result?.player,cpu=result?.cpu,base=result?.baseScore,
   bonus=result?.survivalBonus,multiplier=result?.multiplier,final=result?.finalScore,
   victory=result?.victory,endedEarly=result?.endedEarly,tenths=result?.activeTenths;
 if(!int(player,0,25)||!int(cpu,0,25)||!int(base,0,2500)||
   !int(bonus,0,3600)||!int(multiplier,1,6)||!int(final,0,100000)||
   !int(tenths,1,36000)||typeof victory!=="boolean"||typeof endedEarly!=="boolean")
  throw new Error("invalid_stats");
 if(tenths>Math.floor(elapsed*10)+20)throw new Error("invalid_survival_time");
 const matchEnded=(player===25||cpu===25)&&!(player===25&&cpu===25);
 if(endedEarly){
  if(matchEnded||tenths<40)throw new Error("invalid_early_end");
 }else{
  if(!matchEnded)throw new Error("invalid_match");
  if(tenths<Math.max(40,(player+cpu-1)*10))throw new Error("invalid_duration");
 }
 if(victory!==(player===25&&cpu<25))throw new Error("invalid_victory");
 const expectedBase=Math.max(0,player*100-cpu*50);
 const expectedBonus=Math.min(900,Math.floor(tenths/10))*4;
 const expectedMultiplier=victory?1+Math.floor((25-cpu)/5):1;
 const itemScore=verifiedVolleyballItemScore(result,tenths,player,cpu);
 if(base!==expectedBase||bonus!==expectedBonus||multiplier!==expectedMultiplier||
    final!==Math.max(0,expectedBase*expectedMultiplier+expectedBonus+itemScore))
  throw new Error("invalid_score");
 return final;
}

const scorer=scoreFromVolleyball25;
async function verify({officialDuel,officialStats,scorer,scoreContract}){
 let n=0;const check=x=>{if(!x)throw Error("R16 "+(n+1));n++;};
 const id="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",proof="a".repeat(64);
 const snap={phase:"finished",leftScore:25,rightScore:24,activeTenths:850,effects:{power:[{side:"left",itemScore:0}]},itemEvents:{left:[]}},stats=officialStats(snap);check(scorer(stats,90)===1640);
 let calls=[],resolveSubmit;
 const client=officialDuel({schoolId:"fixture",makeStats:officialStats,request:async(method,p)=>{calls.push(p);if(p.action==="start")return {session:id,school:{school_id:"fixture",eligible:true},duelTicket:proof};return new Promise(resolve=>{resolveSubmit=()=>resolve({score:scoreContract({stats:p.stats,elapsed:90,sessionMode:"duel",legacyScore:scorer}).score,duelMultiplier:2,recorded:true,rank:1});});}});
 check(await client.start());check(calls[0].matchMode==="duel"&&calls[0].school_id==="fixture");check(await client.finish({...snap,phase:"paused"})===null&&calls.length===1);
 const a=client.finish(snap),b=client.finish(snap);await Promise.resolve();check(a===b&&calls.length===2);check(calls[1].stats.finalScore===1640&&calls[1].duelTicket===proof);resolveSubmit();const result=await a;check(result.score===3280&&result.duelMultiplier===2);check(await client.finish(snap)===result&&calls.length===2);
 const loser=officialDuel({schoolId:"fixture",makeStats:officialStats,request:async(method,p)=>p.action==="start"?{session:id,school:{school_id:"fixture",eligible:true},duelTicket:proof}:{score:scorer(p.stats,90),duelMultiplier:1,recorded:false,rank:0}});check(await loser.start());const loss=await loser.finish({...snap,leftScore:24,rightScore:25});check(loss.score===1490&&loss.duelMultiplier===1);
 const old=officialDuel({schoolId:"fixture",makeStats:officialStats,request:async()=>({session:id,school:{school_id:"fixture",eligible:true}})});check(!await old.start()&&old.state().phase==="start_failed");
 const admin=officialDuel({schoolId:"fixture",makeStats:officialStats,request:async()=>({excluded:true})});check(await admin.start()&&(await admin.finish(snap)).excluded);
 const mismatch=officialDuel({schoolId:"fixture",makeStats:officialStats,request:async(method,p)=>p.action==="start"?{session:id,school:{school_id:"fixture",eligible:true},duelTicket:proof}:{score:1640,recorded:true,duelMultiplier:1}});check(await mismatch.start());check(await mismatch.finish(snap)===null&&mismatch.state().phase==="save_unconfirmed");
 const thrown=officialDuel({schoolId:"fixture",makeStats:officialStats,request:()=>{throw Error("offline")}});check(!await thrown.start()&&thrown.state().phase==="start_failed");check(thrown.cancel());
 return n;
}
const secret='synthetic-fixture-only',session='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';const proof=await duelTicket({secret,session});const checks=[proof.length===64,await duelTicket({secret,session,signature:proof}),!await duelTicket({secret,session:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',signature:proof}),!await duelTicket({secret:'other-fixture',session,signature:proof}),!await duelTicket({secret,session,signature:'invalid'})];if(!checks.every(Boolean))throw Error('HMAC');console.log('HMAC',checks.length,'contract',await verify({officialDuel,officialStats,scorer,scoreContract}));
