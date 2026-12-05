export function inputAdapter({doc,win,joystick,thumb,spike,dash,active}){
 const keys=new Set(),actions={left:{spike:false,dash:false},right:{spike:false,dash:false}},listeners=[];
 let pointer=null,x=0,y=0;
 const on=(el,type,fn)=>{el.addEventListener(type,fn);listeners.push(()=>el.removeEventListener(type,fn));};
 const dirs={left:{l:["KeyA","ArrowLeft"],r:["KeyD","ArrowRight"],u:["KeyW","ArrowUp","Space"],d:["KeyS","ArrowDown"]},right:{l:["KeyF"],r:["KeyH"],u:["KeyT"],d:["KeyG"]}};
 const moves=new Set(Object.values(dirs).flatMap(a=>Object.values(a).flat()));
 const press={KeyJ:["left","spike"],ShiftLeft:["left","dash"],ShiftRight:["left","dash"],KeyK:["left","dash"],KeyU:["right","spike"],KeyY:["right","dash"]};
 const updateThumb=radius=>{thumb.style.setProperty("--jx",x*radius+"px");thumb.style.setProperty("--jy",y*radius+"px");};
 function reset(){keys.clear();pointer=null;x=y=0;for(const a of Object.values(actions))a.spike=a.dash=false;updateThumb(0);}
 on(doc,"keydown",e=>{if(!active()||e.target?.closest?.("input,textarea,select,button,[contenteditable]"))return;if(!moves.has(e.code)&&!press[e.code])return;e.preventDefault();if(press[e.code]){if(!e.repeat){const [side,k]=press[e.code];actions[side][k]=true;}}else keys.add(e.code);});
 on(doc,"keyup",e=>keys.delete(e.code));
 function vector(e){const r=joystick.getBoundingClientRect(),radius=Math.max(1,Math.min(r.width,r.height)*.39),dx=(e.clientX-r.left-r.width/2)/radius,dy=(e.clientY-r.top-r.height/2)/radius,len=Math.hypot(dx,dy),strength=len<=.18?0:Math.min(1,(len-.18)/.82);x=len?dx/len*strength:0;y=len?dy/len*strength:0;updateThumb(radius);}
 on(joystick,"pointerdown",e=>{if(!active()||pointer!==null)return;e.preventDefault();pointer=e.pointerId;vector(e);joystick.setPointerCapture?.(pointer);});
 on(joystick,"pointermove",e=>{if(pointer!==e.pointerId)return;e.preventDefault();vector(e);});
 for(const type of ["pointerup","pointercancel","lostpointercapture"])on(joystick,type,e=>{if(pointer===e.pointerId){pointer=null;x=y=0;updateThumb(0);}});
 for(const [el,k] of [[spike,"spike"],[dash,"dash"]]){on(el,"pointerdown",e=>{if(active()){e.preventDefault();actions.left[k]=true;}});on(el,"click",e=>{if(active()&&e.detail===0)actions.left[k]=true;});}
 on(win,"blur",reset);on(doc,"visibilitychange",()=>{if(doc.hidden)reset();});
 function sample(side){const d=dirs[side],has=a=>a.some(k=>keys.has(k)),a=actions[side],touch=side==="left"&&pointer!==null;const v={x:touch?x:Number(has(d.r))-Number(has(d.l)),y:touch?y:Number(has(d.d))-Number(has(d.u)),jump:touch?y<-.58:has(d.u),spikePressed:a.spike,dashPressed:a.dash};a.spike=a.dash=false;return active()?v:{x:0,y:0,jump:false,spikePressed:false,dashPressed:false};}
 return {sample,reset,dispose(){reset();for(const off of listeners)off();}};
}
export function makeLoop({engine,input,renderer,onFrame=()=>{},onDrop=()=>{}}){
 let last=null,acc=0;
 return {reset(){last=null;acc=0;input.reset();},frame(t){
 if(!Number.isFinite(t))return false;
 if(last===null)last=t;const dt=Math.max(0,(t-last)/1000);last=t;
 if(dt>.25){acc=0;input.reset();onDrop();}
 else acc+=Math.min(dt,.06);
 let loops=0;while(acc>=1/60&&loops<4){if(engine.capture().phase==="playing"){engine.setInput("left",input.sample("left"));engine.setInput("right",input.sample("right"));}engine.step();acc-=1/60;loops++;}
 const s=engine.capture();renderer.draw(s);onFrame(s);return true;
 }};
}
