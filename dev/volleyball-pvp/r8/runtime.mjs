export function runtime({role,engine,bridge,release,now=()=>Date.now(),onState=()=>{}}){
 let active=false,ended=false,lastRemote=now(),lastPublish=-Infinity,pendingFinal=false,releasePending=false;
 function start(){if(active||ended)return false;active=true;if(role==="host")engine.start();onState("playing");return true;}
 function receive(packet){if(!active)return false;const ok=bridge.receive(packet);if(ok)lastRemote=now();return ok;}
 function tick(){
  if(!active)return;
  if(now()-lastRemote>3000){active=false;engine.releaseInput();engine.pause();bridge.disconnect();onState("connection_lost");return;}
  if(role!=="host")return;
  const old=engine.capture();engine.step();const next=engine.capture();
  if(next.leftScore!==old.leftScore||next.rightScore!==old.rightScore){const ok=bridge.publish({reliable:true});if(next.phase==="finished"){active=false;ended=true;pendingFinal=!ok;releasePending=true;onState("finished");}}
  else if(now()-lastPublish>=50){bridge.publish();lastPublish=now();}
 }
 async function settle(){if(!ended||role!=="host")return false;if(pendingFinal){pendingFinal=!bridge.publish({reliable:true});if(pendingFinal)return false;}if(releasePending)releasePending=!await release.finish();return !releasePending;}
 function stop(){active=false;engine.releaseInput();engine.pause();bridge.disconnect();}
 return {start,receive,tick,settle,stop,state:()=>({active,ended,pendingFinal,releasePending})};
}
