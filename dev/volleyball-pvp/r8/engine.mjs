export function engine({onPoint=()=>{},onFinish=()=>{},onImpact=()=>{}}={}){
 const W=900,FLOOR=451,NET=450,TOP=342,NW=14,R=48,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
 const body=(side)=>({side,x:side==="left"?210:690,y:FLOOR-31,vx:0,vy:0,jumpLock:false,spike:0,dash:0,cooldown:0,dashDir:side==="left"?1:-1,dir:side==="left"?1:-1});
 const left=body("left"),right=body("right"),balls=[{x:215,y:223,vx:6.1,vy:-6.3,cooldown:0,spin:0}];
 let frame=0,phase="ready",leftScore=0,rightScore=0,serveLeft=true,pointTicks=0,hitStop=0;
 const blank=()=>({x:0,y:0,jump:false,spikePressed:false,dashPressed:false});
 const inputs={left:blank(),right:blank()};
 function setInput(side,x={}){
  if(!Object.hasOwn(inputs,side)||!Number.isFinite(x.x)||Math.abs(x.x)>1||!Number.isFinite(x.y)||Math.abs(x.y)>1)return false;
  const p=inputs[side];inputs[side]={x:x.x,y:x.y,jump:!!x.jump,spikePressed:p.spikePressed||!!x.spikePressed,dashPressed:p.dashPressed||!!x.dashPressed};return true;
 }
 function reset(){Object.assign(left,body("left"));Object.assign(right,body("right"));Object.assign(balls[0],{x:serveLeft?215:685,y:223,vx:serveLeft?6.1:-6.1,vy:-6.3,cooldown:0,spin:0});hitStop=0;inputs.left=blank();inputs.right=blank();}
 function start(){if(phase!=="ready")return false;reset();phase="playing";return true;}
 function releaseInput(){inputs.left=blank();inputs.right=blank();}
 function pause(){if(phase==="playing"||phase==="point"){phase="paused";releaseInput();}}
 function move(p){
  const i=inputs[p.side];if(p.spike>0)p.spike--;if(p.cooldown>0)p.cooldown--;
  if(Math.abs(i.x)>.2)p.dir=Math.sign(i.x);
  if(i.spikePressed)p.spike=19;
  if(i.dashPressed&&p.cooldown===0){p.dash=8;p.cooldown=102;p.dashDir=Math.abs(i.x)>.2?Math.sign(i.x):p.dir;}
  i.spikePressed=i.dashPressed=false;
  p.vx=(p.dash>0?p.dashDir:i.x)*10*(p.dash>0?2.05:1);p.x=clamp(p.x+p.vx,p.side==="left"?35:NET+NW/2+36,p.side==="left"?NET-NW/2-36:W-35);
  const jump=i.jump||i.y<-.58,ground=p.y>=FLOOR-31-.1;
  if(jump&&ground&&!p.jumpLock){p.vy=-15.8;p.jumpLock=true;}if(!jump)p.jumpLock=false;
  p.vy+=.49;p.y+=p.vy;if(p.y>FLOOR-31){p.y=FLOOR-31;p.vy=0;}if(p.dash>0)p.dash--;
 }
 function hit(p,b){
  const sign=p.side==="left"?1:-1,handX=p.x+sign*29,handY=p.y-15,dx=b.x-handX,dy=b.y-handY,d=Math.hypot(dx,dy),reach=43*.75;
  if(b.cooldown>0||d>reach+R)return;
  const incomingVy=b.vy,spike=p.spike>0,precise=1-d/(reach+R)>.42&&Math.abs(p.vx)>2.2,attack=spike?16.5:11.5;
  b.vx=sign*attack+clamp(p.vx,-12,12)*.16+(precise?sign*1.9:0);
  const diagonal=sign*p.vx>3&&Math.abs(p.vy)>3,down=diagonal&&p.vy>0;
  b.vy=diagonal?(down?Math.max(5.5,Math.min(14,attack*.62)):-Math.max(8,Math.min(19,attack*.72))):spike?-7.4:-11.8;
  const push=Math.min(12,Math.max(0,reach+R-d+1));b.x+=(d>1?dx/Math.max(1,d):sign)*push;b.y+=(d>1?dy/Math.max(1,d):-.35)*push;
  b.vy+=clamp((handY-b.y)*.025,-1.25,1.25)-clamp(incomingVy*.09,-1.2,1.2);if(p.vy<-2)b.vy-=1.1;
  if(!down&&sign*(NET-b.x)>0&&Math.abs(b.vx)>1){const f=clamp((NET-b.x)/b.vx,4,45);b.vy=clamp(Math.min(b.vy,(TOP-R-14-b.y-.15*f*(f+1))/f),-19,-4);}
  b.cooldown=10;if(spike){p.spike=0;hitStop=3;}onImpact({side:p.side,spike,precise,x:b.x,y:b.y});
 }
 function score(side){
  if(phase!=="playing"||!["left","right"].includes(side))return false;
  if(side==="left")leftScore++;else rightScore++;
  serveLeft=side!=="left";const final=leftScore===25||rightScore===25;
  phase=final?"finished":"point";pointTicks=24;releaseInput();onPoint(capture());
  if(final)onFinish(capture());return true;
 }
 function step(){
  if(!["playing","point"].includes(phase))return false;frame++;
  if(hitStop>0){hitStop--;return true;}
  if(phase==="point"){if(--pointTicks<=0){reset();phase="playing";}return true;}
  move(left);move(right);
  const b=balls[0],px=b.x,py=b.y;b.vy+=.30;b.x+=b.vx;b.y+=b.vy;b.spin+=b.vx*.009;b.vx*=.999;if(b.cooldown>0)b.cooldown--;
  if(b.x-R<0){b.x=R;b.vx=Math.abs(b.vx)*.94;}if(b.x+R>W){b.x=W-R;b.vx=-Math.abs(b.vx)*.94;}
  if(b.y-R<25){b.y=R+25;b.vy=Math.abs(b.vy)*.85;}
  if(Math.abs(b.x-NET)<NW/2+R&&b.y+R>=TOP&&b.y-R<FLOOR){
   if(py+R<=TOP+4&&b.vy>0){b.y=TOP-R;b.vy=-Math.max(3.7,Math.abs(b.vy)*.7);}
   else if(px<=NET){b.x=NET-NW/2-R;b.vx=-Math.max(2.8,Math.abs(b.vx)*.85);}
   else{b.x=NET+NW/2+R;b.vx=Math.max(2.8,Math.abs(b.vx)*.85);}
  }
  hit(left,b);hit(right,b);if(b.y+R>=FLOOR){b.y=FLOOR-R;score(b.x>=NET?"left":"right");}
  return true;
 }
 const view=p=>({x:p.x,y:p.y,vx:p.vx,vy:p.vy});
 function capture(){return {frame,phase,leftScore,rightScore,left:view(left),right:view(right),balls:balls.map(view)};}
 return {start,step,setInput,capture,releaseInput,pause,remoteInput:i=>setInput("right",i)};
}
