import {engine} from './engine.mjs';
import {releaseSlot} from './release-slot.mjs';
import {runtime} from './runtime.mjs';
async function verify(engine,releaseSlot,runtime){
 let n=0;const check=x=>{if(!x)throw Error("R8 assertion "+(n+1));n++;};
 let impacts=0,points=0,finished=0;const e=engine({onPoint:()=>points++,onFinish:()=>finished++,onImpact:()=>impacts++});
 check(e.capture().phase==="ready");check(e.start()&&!e.start());check(e.setInput("left",{x:1,y:0,jump:true})&&e.setInput("right",{x:-1,y:0,jump:true}));
 e.step();let s=e.capture();check(s.left.x===220&&s.right.x===680);check(s.left.y===s.right.y&&s.left.y<420);
 check(e.setInput("left",{x:1,y:0,dashPressed:true})&&e.setInput("right",{x:-1,y:0,dashPressed:true}));e.step();s=e.capture();check(s.left.vx===-s.right.vx&&Math.abs(s.left.vx)===20.5);
 check(!e.setInput("left",{x:2,y:0})&&!e.setInput("wrong",{x:0,y:0}));
 const g=engine({onPoint:()=>points++,onFinish:()=>finished++});g.start();let count=0;
 while(g.capture().phase!=="finished"&&count++<30000)g.step();
 s=g.capture();check(s.phase==="finished");check(Math.max(s.leftScore,s.rightScore)===25&&Math.min(s.leftScore,s.rightScore)<25);check(points===s.leftScore+s.rightScore&&finished===1);const fr=s.frame;check(!g.step()&&g.capture().frame===fr);
 e.pause();check(e.capture().phase==="paused"&&!e.step());
 let calls=[],mode=0;const slot=releaseSlot({roomId:"r",request:async(a,b)=>{calls.push([a,b]);if(a==="finish")return mode===1?{ok:true,roomId:"r",status:"finished"}:{ok:false};return {ok:true,roomId:"r"};}});
 check(!await slot.finish()&&!slot.confirmed());mode=1;const p=slot.finish(),q=slot.finish();check(p===q);check(await p&&slot.confirmed());const before=calls.length;check(await slot.finish()&&calls.length===before);
 const lost=releaseSlot({roomId:"r",request:async a=>a==="finish"?{ok:false}:{ok:true,room:null}});check(await lost.finish());
 let time=0,st=0,paused=0,rel=0,signals=[],sent=0,allow=false;
 const fake={start(){},capture:()=>({leftScore:st,rightScore:0,phase:st===25?"finished":"playing"}),step(){st=25},releaseInput(){},pause(){paused++}};
 const br={publish:o=>{signals.push(o);return allow;},receive:()=>true,disconnect(){}};
 const rt=runtime({role:"host",engine:fake,bridge:br,release:{finish:async()=>{rel++;return true}},now:()=>time,onState:()=>sent++});
 check(rt.start());rt.tick();check(rt.state().ended&&rt.state().pendingFinal&&signals[0].reliable);check(!await rt.settle()&&rel===0);allow=true;check(await rt.settle()&&rel===1);check(await rt.settle()&&rel===1);
 const rt2=runtime({role:"host",engine:fake,bridge:br,release:{finish:async()=>true},now:()=>time});rt2.start();time=3001;rt2.tick();check(!rt2.state().active&&paused===1);return n;
}
console.log('PASS '+await verify(engine,releaseSlot,runtime)+' R8 assertions');
