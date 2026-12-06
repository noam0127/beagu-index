export function scheduler({tick,state,hidden=()=>false,setTimer=setTimeout,clearTimer=clearTimeout,now=()=>Date.now(),jitter=()=>Math.random()*300,onError=()=>{}}){
 let timer=null,running=false,inflight=false,generation=0,failures=0,urgent=false;
 function delay(){
  const s=state(),r=s.room;
  if(s.blockedUntil>now())return Math.max(1000,s.blockedUntil-now());
  const ms=s.connection==="connecting"?2000:s.connection==="connected"?15000:["waiting","queued"].includes(r?.status)?Math.min(10000,2000+Math.max(0,now()-r.createdAt)/15):10000;
  return Math.max(ms,Math.min(30000,1000*2**failures))+Math.max(0,Math.min(300,Number(jitter())||0));
 }
 function arm(ms){
  if(!running||hidden()||inflight)return;
  if(timer!==null)clearTimer(timer);
  const g=generation;timer=setTimer(()=>{timer=null;void run(g);},ms);
 }
 async function run(g){
  if(!running||g!==generation||hidden()||inflight)return;
  if(state().blockedUntil>now()){arm(delay());return;}
  inflight=true;
  try{await tick();failures=state().error?Math.min(5,failures+1):0;}catch(e){failures=Math.min(5,failures+1);onError(e);}
  finally{inflight=false;if(running&&!hidden()){const immediate=urgent;urgent=false;arm(immediate?0:delay());}}
 }
 function start(){if(running)return;running=true;generation++;arm(0);}
 function stop(){running=false;generation++;urgent=false;if(timer!==null){clearTimer(timer);timer=null;}}
 function wake(){if(!running)return;if(hidden()){if(timer!==null){clearTimer(timer);timer=null;}urgent=false;return;}if(inflight){urgent=true;return;}arm(0);}
 return {start,stop,wake,delay};
}
