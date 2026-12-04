export function gameBridge({role,send,engine,onError=()=>{}}){
 if(!["host","guest"].includes(role))throw Error("role");
 let closed=false,lastInput=-1,lastFrame=-1,localSeq=0,spike=0,dash=0,remoteSpike=0,remoteDash=0;
 const finite=(n,min,max)=>typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max;
 const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 const body=p=>p&&finite(p.x,0,900)&&finite(p.y,0,500)&&finite(p.vx,-150,150)&&finite(p.vy,-150,150);
 const match=s=>s&&integer(s.frame,0,Number.MAX_SAFE_INTEGER)&&integer(s.leftScore,0,25)&&integer(s.rightScore,0,25)&&!(s.leftScore===25&&s.rightScore===25)&&["playing","point","paused","finished"].includes(s.phase)&&(s.phase==="finished"?(s.leftScore===25||s.rightScore===25):(s.leftScore<25&&s.rightScore<25))&&body(s.left)&&body(s.right)&&Array.isArray(s.balls)&&s.balls.length>=1&&s.balls.length<=5&&s.balls.every(body);
 function copyBody(p){return {x:p.x,y:p.y,vx:p.vx,vy:p.vy};}
 function snapshot(s){return {frame:s.frame,phase:s.phase,leftScore:s.leftScore,rightScore:s.rightScore,left:copyBody(s.left),right:copyBody(s.right),balls:s.balls.map(copyBody)};}
 function input({x=0,y=0,jump=false,spikePressed=false,dashPressed=false}={}){
  if(closed||role!=="guest"||!finite(x,-1,1)||!finite(y,-1,1)||typeof jump!=="boolean")return false;
  if(spikePressed)spike++;if(dashPressed)dash++;
  return send("motion",{type:"input",seq:++localSeq,x,y,jump,spike,dash});
 }
 function publish({reliable=false}={}){
  if(closed||role!=="host")return false;
  const s=engine.capture();if(!match(s))return false;
  return send(reliable?(s.phase==="finished"?"finish":"point"):"motion",{type:"snapshot",...snapshot(s)});
 }
 function receive(packet){
  if(closed)return false;
  const d=packet?.data;
  if(role==="host"){
   if(packet.kind!=="motion"||d?.type!=="input"||!integer(d.seq,0,Number.MAX_SAFE_INTEGER)||d.seq<=lastInput||!finite(d.x,-1,1)||!finite(d.y,-1,1)||typeof d.jump!=="boolean"||!integer(d.spike,remoteSpike,Number.MAX_SAFE_INTEGER)||!integer(d.dash,remoteDash,Number.MAX_SAFE_INTEGER))return false;
   lastInput=d.seq;
   // Guest input is expressed in guest-facing coordinates. Mirror horizontal direction only.
   engine.remoteInput({x:-d.x,y:d.y,jump:d.jump,spikePressed:d.spike>remoteSpike,dashPressed:d.dash>remoteDash});
   remoteSpike=d.spike;remoteDash=d.dash;return true;
  }
  if(!["motion","point","finish"].includes(packet?.kind)||d?.type!=="snapshot"||!match(d)||d.frame<lastFrame||d.frame===lastFrame&&packet.kind==="motion")return false;
  lastFrame=d.frame;
  // Guest renders its own side on the left; avoid running a second collision/scoring simulation.
  const mirror=p=>({...p,x:900-p.x,vx:-p.vx});
  engine.present({...snapshot(d),leftScore:d.rightScore,rightScore:d.leftScore,left:mirror(d.right),right:mirror(d.left),balls:d.balls.map(mirror)});
  return true;
 }
 function disconnect(){if(closed)return;closed=true;engine.releaseInput();engine.pause();onError("connection_lost");}
 return {input,publish,receive,disconnect};
}
