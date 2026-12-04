export function features({random=Math.random,emit=()=>{}}={}){
 const ids=["shackle","complaint","bullying","report","conflict","ball_add","wings","letter","salary","friends","bonus","ball_remove","rapid_smash"];
 const sides=["left","right"],p={left:{},right:{}};let clock=0,next=900,drops=[],ballCount=1,serial=0,scoreDelta={left:0,right:0},allies={left:null,right:null};
 const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
 for(const side of sides)p[side]={buffs:{},charge:0,cooldown:0,lastTap:-1000};
 const has=(side,key)=>(p[side].buffs[key]||0)>clock;
 function tap(side){const s=p[side];if(!s)return false;const double=clock-s.lastTap<=19;s.lastTap=double?-1000:clock;if(double&&s.cooldown<=clock&&s.charge<=clock){s.cooldown=clock+1200;s.charge=clock+450;emit({kind:"super_ready",side});return true;}return false;}
 function attack(side,spike){const s=p[side],charged=s.charge>clock;if(charged)s.charge=0;return {charged,spike:spike||charged,attack:charged?23.5:spike?16.5:11.5,rapid:(spike||charged)&&has(side,"rapid_smash")};}
 function collect(side,id,base=0){
  if(!sides.includes(side)||!ids.includes(id))return false;
  const before=scoreDelta[side],b=p[side].buffs,opposites={shackle:"wings",wings:"shackle",complaint:"letter",letter:"complaint",conflict:"friends",friends:"conflict"};
  if(Object.hasOwn(opposites,id)){b[id]=clock+(["friends","conflict"].includes(id)?840:660);b[opposites[id]]=0;}
  else if(id==="rapid_smash")b[id]=clock+300;
  else if(id==="ball_add"||id==="ball_remove")ballCount=clamp(ballCount+(id==="ball_add"?1:-1),1,5);
  else if(id==="salary"||id==="bonus")scoreDelta[side]+=id==="salary"?100:200;
  else if(id==="bullying"||id==="report")scoreDelta[side]-=Math.ceil(Math.max(0,base+scoreDelta[side])*(id==="bullying"?.1:.25));
  emit({kind:"item",side,id,delta:scoreDelta[side]-before});return true;
 }
 function advance(players,balls,baseScore=()=>0){
  clock++;
  if(clock>=next){next=clock+900+Math.floor(random()*420);
   if(drops.length<=2){
    // Same distribution and mirror placement; separate mystery effects on collection.
    for(const side of sides){const id=ids[Math.min(ids.length-1,Math.floor(random()*ids.length))];const x=130+random()*220;drops.push({id,side,x:side==="left"?x:900-x,y:90,ttl:610,serial:++serial});}
   }
  }
  for(let i=drops.length-1;i>=0;i--){const d=drops[i];d.y=Math.min(432,d.y+2.6);d.ttl--;const q=players[d.side];if(q&&Math.hypot(d.x-q.x,d.y-(q.y-23))<49){drops.splice(i,1);collect(d.side,d.id,baseScore(d.side));}else if(d.ttl<=0)drops.splice(i,1);}
  for(const side of sides){
   if(!has(side,"friends")||has(side,"conflict")){allies[side]=null;continue;}
   const sign=side==="left"?1:-1,lo=side==="left"?58:511,hi=side==="left"?389:842;
   const a=allies[side]??(allies[side]={x:side==="left"?260:640,y:420,vx:0,vy:0,cooldown:0});
   if(a.cooldown>0)a.cooldown--;const incoming=balls.filter(b=>sign*b.vx<0&&sign*(450-b.x)>26&&b.y>120).sort((a1,a2)=>Math.abs(a1.x-a.x)-Math.abs(a2.x-a.x))[0];
   if(incoming){const old=a.x;a.x=clamp(a.x+clamp(incoming.x+incoming.vx*clamp((391-incoming.y)/Math.max(3,Math.abs(incoming.vy)+4),1,10)-a.x,-7.8,7.8),lo,hi);a.vx=a.x-old;}else a.vx=0;
  }
 }
 function allyHit(side,b){
  const a=allies[side];if(!a||a.cooldown>0||b.cooldown>0)return false;
  const sign=side==="left"?1:-1;if(sign*(b.x-450)>48)return false;
  const dx=b.x-clamp(b.x,a.x-30,a.x+30),dy=b.y-clamp(b.y,a.y-54,a.y+33);if(dx*dx+dy*dy>48*48)return false;
  b.vx=sign*(sign*b.vx<0?10.2:clamp(Math.abs(b.vx),7.6,12.2));b.vy=-10.4;b.x=clamp(b.x+sign*12,side==="left"?48:507,side==="left"?393:852);b.y=Math.min(b.y,a.y-17);b.cooldown=9;a.cooldown=16;emit({kind:"ally_hit",side,x:b.x,y:b.y});return true;
 }
 function movement(side){return {wings:has(side,"wings"),shackle:has(side,"shackle"),speed:has(side,"complaint")?.65:has(side,"letter")?1.35:1};}
 function state(){return {drops:drops.map(({id,side,x,y,serial})=>({side,x,y,serial,good:["wings","letter","salary","friends","bonus","ball_remove","rapid_smash"].includes(id)})),allies:sides.filter(s=>allies[s]).map(s=>({side:s,x:allies[s].x,y:allies[s].y})),power:sides.map(side=>({side,charged:p[side].charge>clock,cooldown:Math.max(0,p[side].cooldown-clock),wings:has(side,"wings"),shackle:has(side,"shackle"),itemScore:scoreDelta[side]})),ballCount};}
 return {tap,attack,collect,advance,allyHit,movement,state,count:()=>ballCount};
}
