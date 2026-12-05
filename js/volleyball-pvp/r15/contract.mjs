export function officialStats(snapshot){
 if(snapshot?.phase!=="finished")return null;
 const p=snapshot.leftScore,c=snapshot.rightScore,t=snapshot.activeTenths;
 if(!Number.isSafeInteger(p)||!Number.isSafeInteger(c)||p<0||c<0||p>25||c>25||(p===25)===(c===25)||!Number.isSafeInteger(t)||t<Math.max(40,(p+c-1)*10)||t>36000)return null;
 const delta=snapshot.effects?.power?.find(x=>x.side==="left")?.itemScore;
 const events=snapshot.itemEvents?.left;
 if(!Number.isSafeInteger(delta)||!Array.isArray(events)||events.length>256||events.length>Math.floor(t/10/3)+3)return null;
 let sum=0,last=-1,lp=0,lc=0;
 for(const e of events){
  if(!e||!["salary","bonus","bullying","report"].includes(e.kind)||!Number.isSafeInteger(e.t)||e.t<last||e.t>t*6+5||e.t<0||!Number.isSafeInteger(e.player)||e.player<lp||e.player>p||!Number.isSafeInteger(e.cpu)||e.cpu<lc||e.cpu>c)return null;
  const current=Math.max(0,Math.max(0,e.player*100-e.cpu*50)+Math.min(900,Math.floor(e.t/60))*4+sum);
  const d=e.kind==="salary"?100:e.kind==="bonus"?200:-Math.ceil(current*(e.kind==="bullying"?.1:.25));
  if(e.delta!==d)return null;sum+=d;last=e.t;lp=e.player;lc=e.cpu;
 }
 if(sum!==delta||Math.abs(sum)>50000)return null;
 const baseScore=Math.max(0,p*100-c*50),survivalBonus=Math.min(900,Math.floor(t/10))*4,victory=p===25,multiplier=victory?1+Math.floor((25-c)/5):1,finalScore=Math.max(0,baseScore*multiplier+survivalBonus+delta);
 if(finalScore>100000)return null;
 return {player:p,cpu:c,baseScore,survivalBonus,multiplier,itemScoreDelta:delta,itemScoreEvents:events.map(e=>({...e})),finalScore,victory,endedEarly:false,activeTenths:t};
}
export function scoreContract({stats,elapsed,sessionMode,legacyScore}){
 // sessionMode must come from an authorized server session binding, not client stats.
 // Independent contract only, not an installed server function.
 if(!["single","duel"].includes(sessionMode)||typeof legacyScore!=="function")throw Error("session_mode_unavailable");
 const normal=legacyScore(stats,elapsed),factor=sessionMode==="duel"&&stats.victory===true?2:1;
 return {score:normal*factor,normal,duelMultiplier:factor};
}
export function finalLedger({maxEvents=256,chunkSize=12}={}){
 let frame=null,total=null,chunks=new Map();
 function packets(s){
  const events=s?.itemEvents?.right;
  if(s?.phase!=="finished"||!Array.isArray(events)||events.length>maxEvents)return [];
  const count=Math.max(1,Math.ceil(events.length/chunkSize));
  return Array.from({length:count},(_,i)=>({type:"item_ledger",frame:s.frame,index:i,total:count,events:events.slice(i*chunkSize,(i+1)*chunkSize).map(e=>[e.kind,e.t,e.player,e.cpu,e.delta])}));
 }
 function accept(p){
  if(p?.type!=="item_ledger"||!Number.isSafeInteger(p.frame)||p.frame<0||!Number.isSafeInteger(p.total)||p.total<1||p.total>Math.ceil(maxEvents/chunkSize)||!Number.isSafeInteger(p.index)||p.index<0||p.index>=p.total||!Array.isArray(p.events)||p.events.length>chunkSize||p.index<p.total-1&&p.events.length!==chunkSize||!p.events.every(e=>Array.isArray(e)&&e.length===5&&["salary","bonus","bullying","report"].includes(e[0])&&e.slice(1).every(Number.isSafeInteger)))return false;
  if(frame!==null&&(frame!==p.frame||total!==p.total))return false;
  frame=p.frame;total=p.total;chunks.set(p.index,p.events.map(e=>[...e]));return true;
 }
 function read(f){if(frame!==f||total===null||chunks.size!==total)return null;const a=Array.from({length:total},(_,i)=>chunks.get(i)).flat();if(a.length>maxEvents)return null;return a.map(([kind,t,player,cpu,delta])=>({kind,t,player,cpu,delta}));}
 return {packets,accept,read};
}
export function soloDestination(origin){return ["https://baeguindex.com","https://www.baeguindex.com","https://noam0127.github.io"].includes(origin)?origin+"/teacher-volleyball.html":"https://baeguindex.com/teacher-volleyball.html";}
