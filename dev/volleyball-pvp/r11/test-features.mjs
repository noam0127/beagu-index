import {features} from './features.mjs';
function verify(features){
 let n=0;const check=x=>{if(!x)throw Error("R11 "+(n+1));n++};const events=[],f=features({random:()=>.3,emit:e=>events.push(e)}),players={left:{x:210,y:420},right:{x:690,y:420}};
 check(!f.tap("left")&&!f.tap("right"));for(let i=0;i<10;i++)f.advance(players,[]);check(f.tap("left")&&f.tap("right"));
 check(f.state().power.every(x=>x.charged&&x.cooldown===1200));const l=f.attack("left",false),r=f.attack("right",false);check(l.charged&&r.charged&&l.attack===23.5&&r.attack===23.5);check(!f.attack("left",false).charged&&!f.attack("right",false).charged);
 for(const s of ["left","right"]){check(f.collect(s,"wings")&&f.movement(s).wings);check(f.collect(s,"shackle")&&f.movement(s).shackle&&!f.movement(s).wings);check(f.collect(s,"complaint")&&f.movement(s).speed===.65);check(f.collect(s,"letter")&&f.movement(s).speed===1.35);check(f.collect(s,"rapid_smash")&&f.attack(s,true).rapid);check(f.collect(s,"salary")&&f.collect(s,"bonus")&&f.state().power.find(p=>p.side===s).itemScore===300);check(f.collect(s,"bullying",700)&&f.state().power.find(p=>p.side===s).itemScore===200);check(f.collect(s,"friends"));}
 f.advance(players,[]);check(f.state().allies.length===2);const b={x:260,y:400,vx:-5,vy:3,cooldown:0},c={x:640,y:400,vx:5,vy:3,cooldown:0};check(f.allyHit("left",b)&&f.allyHit("right",c)&&b.vx===-c.vx);check(!f.allyHit("left",b));f.collect("right","conflict");f.advance(players,[]);check(f.state().allies.length===1&&f.state().allies[0].side==="left");
 for(let i=0;i<8;i++)f.collect("left","ball_add");check(f.count()===5);for(let i=0;i<8;i++)f.collect("right","ball_remove");check(f.count()===1);
 for(let i=0;i<900;i++)f.advance({left:{x:35,y:30},right:{x:865,y:30}},[]);check(f.state().drops.length===2);check(!f.state().drops.some(x=>Object.hasOwn(x,"id")));check(f.state().allies.length===0);check(f.movement("left").speed===1);
 return n;
}
console.log('PASS '+verify(features)+' R11 feature assertions');
