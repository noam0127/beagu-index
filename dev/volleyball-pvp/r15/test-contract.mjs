import {officialStats,scoreContract,finalLedger,soloDestination} from './contract.mjs';
import {lobbyUI as U} from './ui.mjs';
import {features as F} from './features.mjs';
import {engine as E} from './engine.mjs';
import {matchSession as M} from './match.mjs';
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
async function verify({officialStats,scoreContract,finalLedger,soloDestination,scorer,U,F,E,M}){
 let n=0;const check=x=>{if(!x)throw Error("R15 assertion "+(n+1));n++};
 const ev=[{kind:"salary",t:900,player:5,cpu:5,delta:100},{kind:"report",t:1800,player:10,cpu:8,delta:-205}];
 // 600 base + 120 time + 100 earlier item = 820; quarter is 205.
 const s={phase:"finished",frame:9999,leftScore:25,rightScore:24,activeTenths:850,effects:{power:[{side:"left",itemScore:-105}]},itemEvents:{left:ev,right:ev}};
 const stats=officialStats(s);check(stats?.finalScore===1535);check(scorer(stats,90)===1535);
 check(scoreContract({stats,elapsed:90,sessionMode:"duel",legacyScore:scorer}).score===3070);
 check(scoreContract({stats,elapsed:90,sessionMode:"single",legacyScore:scorer}).score===1535);
 let blocked=false;try{scoreContract({stats,elapsed:90,sessionMode:null,legacyScore:scorer});}catch{blocked=true;}check(blocked);
 check(officialStats({...s,activeTenths:100})===null);check(officialStats({...s,itemEvents:{left:[]}})===null);
 const lose=officialStats({...s,leftScore:24,rightScore:25});check(lose!==null&&scoreContract({stats:lose,elapsed:90,sessionMode:"duel",legacyScore:scorer}).score===lose.finalScore);
 const ledger=finalLedger(),events=Array.from({length:25},(_,i)=>({kind:"bonus",t:i*100,player:1,cpu:1,delta:200})),parts=ledger.packets({...s,itemEvents:{right:events}});
 check(parts.length===3&&parts.every(p=>JSON.stringify({v:1,kind:"ready",seq:123,data:p}).length<2048));check(ledger.accept(parts[2])&&ledger.read(s.frame)===null);check(ledger.accept(parts[0])&&ledger.accept(parts[1])&&JSON.stringify(ledger.read(s.frame))===JSON.stringify(events));check(!ledger.accept({...parts[0],frame:9998}));check(finalLedger().packets({...s,itemEvents:{right:[]}}).length===1);
 check(soloDestination("https://baeguindex.com")==="https://baeguindex.com/teacher-volleyball.html");check(soloDestination("http://127.0.0.1:8766")==="https://baeguindex.com/teacher-volleyball.html");
 let room={ok:true,roomId:"a",role:"host",status:"paired",revision:1,mySchool:"A",opponentSchool:"B"},calls=[],onPeer=[],closed=0;
 const storage={getItem:()=>"token",setItem(){},removeItem(){}};
 const ctl=U({storage,request:async(a,b)=>{calls.push({a,b});if(a==="cancel"){room={...room,status:"cancelled",revision:room.revision+1};return room;}return room;},makeTransport:o=>{onPeer.push(o);return {start:async()=>{},close(){closed++;}};}});
 check(await ctl.run("resume"));onPeer[0].onState("connected");check(ctl.state().connection==="connected");onPeer[0].onState("failed");await ctl.tick();check(calls.some(x=>x.a==="cancel"&&x.b.roomId==="a")&&ctl.state().room.status==="cancelled"&&closed===1);
 room={...room,roomId:"b",status:"paired",revision:1};check(await ctl.run("resume"));onPeer[1].onState("connected");onPeer[0].onState("failed");check(ctl.state().connection==="connected");await ctl.tick();check(calls.filter(x=>x.a==="cancel").length===1);
 const emitted=[];const f=F({emit:e=>emitted.push(e)});f.collect("right","salary",0);f.collect("right","report",300);check(emitted[0].delta===100&&emitted[1].delta===-100);
 // New host terminal ledger transmission uses reliable control before final snapshot.
 const out=[];let ended=false;
 const body={x:100,y:200,vx:0,vy:0};
 const mk=()=>{let state={phase:"ready",frame:0,leftScore:0,rightScore:0,activeTenths:0,left:body,right:body,balls:[body]};return {capture:()=>state,start(){state={...state,phase:"playing"}},step(){state={...s,left:body,right:body,balls:[body]};},setInput(){},releaseInput(){},pause(){},remoteInput(){}};};
 const host=M({role:"host",makeEngine:mk,makeBridge:({engine,send})=>({publish:()=>send("finish",{type:"snapshot",...engine.capture()}),receive:()=>true,disconnect(){}}),send:(kind,data)=>{out.push({kind,data});return true},render(){},now:()=>1});
 host.connected();host.receive({kind:"ready",data:{type:"ready"}});host.tick();check(host.state().phase==="finished"&&out.findIndex(x=>x.data.type==="item_ledger")<out.findIndex(x=>x.kind==="finish"));check(out.some(x=>x.data.type==="item_ledger"));
 return n;
}
console.log(await verify({officialStats,scoreContract,finalLedger,soloDestination,scorer,U,F,E,M}));
