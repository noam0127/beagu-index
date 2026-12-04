import {inputAdapter,makeLoop} from './controls.mjs';
function verify(inputAdapter,makeLoop){
 let n=0;const check=x=>{if(!x)throw Error("R9 assert "+(n+1));n++};
 class El{constructor(){this.events={};this.style={setProperty:(k,v)=>{this[k]=v}};}addEventListener(t,f){(this.events[t]??=[]).push(f);}removeEventListener(t,f){this.events[t]=this.events[t].filter(x=>x!==f);}emit(t,e={}){for(const f of this.events[t]||[])f({preventDefault(){},...e});}getBoundingClientRect(){return {left:0,top:0,width:100,height:100};}setPointerCapture(i){this.captured=i;}}
 const doc=new El(),win=new El(),joystick=new El(),thumb=new El(),spike=new El(),dash=new El();let active=true;
 const i=inputAdapter({doc,win,joystick,thumb,spike,dash,active:()=>active});
 doc.emit("keydown",{code:"ArrowRight"});doc.emit("keydown",{code:"Space"});doc.emit("keydown",{code:"KeyJ"});let s=i.sample("left");check(s.x===1&&s.jump&&s.spikePressed);check(!i.sample("left").spikePressed);
 doc.emit("keydown",{code:"KeyF"});doc.emit("keydown",{code:"KeyU"});check(i.sample("right").x===-1);doc.emit("keydown",{code:"KeyY"});check(i.sample("right").dashPressed);
 doc.emit("keyup",{code:"ArrowRight"});check(i.sample("left").x===0);
 joystick.emit("pointerdown",{pointerId:1,clientX:89,clientY:50});check(i.sample("left").x===1&&joystick.captured===1);
 spike.emit("pointerdown");dash.emit("pointerdown");s=i.sample("left");check(s.x===1&&s.spikePressed&&s.dashPressed);
 joystick.emit("pointermove",{pointerId:2,clientX:0,clientY:50});check(i.sample("left").x===1);
 joystick.emit("pointercancel",{pointerId:1});check(i.sample("left").x===0);
 doc.emit("keydown",{code:"KeyK",target:{closest:()=>true}});check(!i.sample("left").dashPressed);
 win.emit("blur");check(i.sample("left").x===0&&!i.sample("left").jump&&i.sample("right").x===0);
 active=false;doc.emit("keydown",{code:"KeyD"});check(i.sample("left").x===0);active=true;
 let steps=0,draws=0,sets=0,drops=0;const eng={capture:()=>({phase:"playing",frame:steps}),step:()=>steps++,setInput:()=>sets++};
 const l=makeLoop({engine:eng,input:i,renderer:{draw:()=>draws++},onDrop:()=>drops++});
 l.frame(0);l.frame(17);check(steps===1&&sets===2&&draws===2);l.frame(34);check(steps===2);
 l.frame(1000);check(steps===2&&drops===1);check(!l.frame(NaN));i.dispose();doc.emit("keydown",{code:"KeyA"});check(i.sample("left").x===0);
 return n;
}
console.log('PASS '+verify(inputAdapter,makeLoop)+' R9 assertions');
