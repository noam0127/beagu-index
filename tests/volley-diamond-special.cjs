'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const window={};
vm.runInNewContext(fs.readFileSync('js/volley-diamond-special-v1.js','utf8'),{window,Math,Number,Object,Array});
const special=window.BeaguVolleySpecial;
assert.ok(special,'special controller is exported');
for(const name of ['create','samplePath','chargeFor'])assert.equal(typeof special[name],'function',name);

const contact={vx:-5,vy:2,ballY:230,playerVx:0,playerVy:0,accuracy:.8,x:240,y:230,opponentX:700};
const hardContact={...contact,vx:-18,vy:12,ballY:385,y:385,playerVx:8,playerVy:7,accuracy:.45};
const near=(actual,expected,label)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<1e-8,label+': '+actual+' != '+expected);
const finitePosition=(point,label)=>{
 assert.ok(point&&Number.isFinite(point.x)&&Number.isFinite(point.y),label);
};
function fill(controller,value=contact){
 for(let i=0;i<100&&controller.view().gauge<100;i++)controller.charge(value);
 assert.equal(controller.view().gauge,100,'valid contacts eventually fill the gauge');
 assert.equal(controller.view().ready,true,'full gauge is ready before arming');
}
function cast(difficulty='normal',random=()=>0,reducedMotion=false){
 const controller=special.create({random,reducedMotion});
 fill(controller);
 assert.equal(controller.arm(),true);
 assert.equal(controller.start(contact,difficulty),true);
 return controller;
}
function finish(controller,limit=100){
 const events=[];
 let frames=0;
 for(;frames<limit;frames++){
  const event=controller.step();
  if(event){events.push(event);frames++;break;}
 }
 assert.equal(events.length,1,'a cast completes with one terminal event');
 for(let i=0;i<20;i++)assert.equal(controller.step(),null,'terminal event never repeats');
 return {event:events[0],frames};
}

// Charge is earned from a real contact; waiting and rendering cannot fill it.
const idle=special.create({random:()=>0});
for(let i=0;i<120;i++)assert.equal(idle.step(),null);
assert.equal(idle.view().gauge,0);
assert.equal(idle.view().ready,false);
assert.equal(idle.arm(),false);
assert.equal(idle.start(contact,'normal'),false);
const ordinaryCharge=special.chargeFor(contact),difficultCharge=special.chargeFor(hardContact);
assert.ok(ordinaryCharge>0&&ordinaryCharge<=100,'ordinary successful toss earns charge');
assert.ok(difficultCharge>ordinaryCharge&&difficultCharge<=100,'fast low rescue earns more charge');
const firstCharge=idle.charge(contact);
near(firstCharge,ordinaryCharge,'reported charge matches accepted gain');
near(idle.view().gauge,firstCharge,'gauge reflects accepted gain');
assert.equal(idle.arm(),false,'partial charge cannot arm');
fill(idle);
assert.equal(idle.charge(hardContact),0,'full gauge cannot overflow');
assert.equal(idle.view().gauge,100);
assert.equal(idle.arm(),true);
assert.equal(idle.view().gauge,100,'arming consumes nothing before the next contact');
assert.equal(idle.view().armed,true);
assert.equal(idle.arm(),false,'repeated button press cannot rearm');
assert.equal(idle.charge(contact),0,'armed charge stays frozen');
assert.equal(idle.start(contact,'normal'),true);
assert.equal(idle.view().gauge,0,'next contact consumes the full gauge once');
assert.equal(idle.view().phase,'cutin');
assert.equal(idle.start(contact,'normal'),false,'duplicate contact cannot launch another cast');
assert.equal(idle.arm(),false);
assert.equal(idle.charge(hardContact),0,'cinematic cannot refill itself');

// Each cast uses one difficulty decision, independent of the number of frames.
const rates={easy:.98,normal:.90,hard:.78,very_hard:.62,extreme:.46};
for(const [difficulty,rate] of Object.entries(rates)){
 near(special.successRates[difficulty],rate,difficulty+' success rate');
 for(const [roll,succeeds] of [[rate-1e-8,true],[rate,false]]){
  let calls=0;
  const controller=cast(difficulty,()=>{calls++;return roll;});
  assert.equal(calls,1,'one random decision on launch');
  assert.equal(controller.view().success,succeeds,difficulty+' threshold');
  const {event,frames}=finish(controller);
  assert.equal(calls,1,'stepping cannot reroll success');
  assert.equal(frames,48,'default animation lasts 48 simulation frames');
  assert.equal(event.type,succeeds?'score':'defended',difficulty+' terminal outcome');
  finitePosition(event.position,'finite terminal position');
 }
}

// Arc-length interpolation keeps speed even across unequal straight segments.
const path=[{x:0,y:0},{x:3,y:0},{x:3,y:4}];
for(const [progress,x,y] of [[0,0,0],[3/7,3,0],[.5,3,.5],[1,3,4]]){
 const point=special.samplePath(path,progress);
 near(point.x,x,'sample x at '+progress);near(point.y,y,'sample y at '+progress);
}
const flight=cast('normal',()=>0);
const announced=flight.view().path;
assert.ok(Array.isArray(announced)&&announced.length>=3,'preview includes an angled segment route');
announced.forEach(point=>finitePosition(point,'finite announced path'));
const destination=announced[announced.length-1];
assert.ok(destination.x>450&&destination.x<=852,'target is inside the opposing court');
near(destination.y,403,'target touches the existing floor at the ball radius');
let flightSamples=0;
const phases=new Set([flight.view().phase]);
let scoreEvent=null;
for(let frame=1;frame<=48;frame++){
 const event=flight.step(),view=flight.view();
 phases.add(view.phase);
 if(view.phase==='flight'){
  assert.ok(view.travelProgress>=0&&view.travelProgress<=1,'bounded travel progress');
  const expected=special.samplePath(announced,view.travelProgress);
  near(view.position.x,expected.x,'flight follows advertised x');
  near(view.position.y,expected.y,'flight follows advertised y');
  flightSamples++;
 }
 if(event){assert.equal(scoreEvent,null,'one score event');scoreEvent=event;}
}
for(const phase of ['cutin','preview','flight','impact'])assert.ok(phases.has(phase),'visible '+phase+' phase');
assert.ok(flightSamples>1,'flight advances over multiple frames');
assert.ok(scoreEvent);assert.equal(scoreEvent.type,'score');
near(scoreEvent.position.x,destination.x,'successful shot reaches target x');
near(scoreEvent.position.y,destination.y,'successful shot reaches target y');
assert.equal(flight.step(),null);

const defended=cast('extreme',()=>1);
const defensePath=defended.view().path,penultimate=defensePath[defensePath.length-2],end=defensePath[defensePath.length-1];
const defense=finish(defended).event;
assert.equal(defense.type,'defended','defense produces no score event');
near(defense.position.x,penultimate.x+(end.x-penultimate.x)*.88,'defense stops on final segment x');
near(defense.position.y,penultimate.y+(end.y-penultimate.y)*.88,'defense stops on final segment y');
assert.ok(defense.position.y<403,'defense occurs before the ball hits the floor');

const reduced=cast('normal',()=>0,true);
assert.equal(reduced.view().reducedMotion,true);
assert.equal(finish(reduced).frames,32,'reduced-motion timing is shorter and bounded');

// Rally changes cancel reservations and animation without deleting earned charge.
const cancelled=special.create({random:()=>0});
cancelled.charge(contact);const earned=cancelled.view().gauge;
cancelled.cancelRally();near(cancelled.view().gauge,earned,'cancel preserves earned charge');
fill(cancelled);assert.equal(cancelled.arm(),true);cancelled.cancelRally();
assert.equal(cancelled.view().gauge,100);assert.equal(cancelled.view().armed,false);
assert.equal(cancelled.view().phase,'idle');assert.equal(cancelled.start(contact,'normal'),false);
assert.equal(cancelled.arm(),true);assert.equal(cancelled.start(contact,'normal'),true);
cancelled.step();cancelled.cancelRally();assert.equal(cancelled.view().phase,'idle');
assert.equal(cancelled.view().armed,false);assert.equal(cancelled.view().gauge,0);
for(let i=0;i<60;i++)assert.equal(cancelled.step(),null,'cancelled cast cannot emit delayed score');
fill(cancelled);assert.equal(cancelled.arm(),true);cancelled.reset();
assert.equal(cancelled.view().gauge,0);assert.equal(cancelled.view().ready,false);
assert.equal(cancelled.view().armed,false);assert.equal(cancelled.view().phase,'idle');

// Malformed/non-finite contact values must never poison the game state.
for(const value of [null,undefined,{}, {...contact,vx:NaN}, {...contact,vy:Infinity}, {...contact,x:-Infinity}, {...contact,ballY:NaN}, {...contact,accuracy:Infinity}]){
 const controller=special.create({random:()=>0});
 assert.doesNotThrow(()=>special.chargeFor(value));
 assert.doesNotThrow(()=>controller.charge(value));
 const gauge=controller.view().gauge;
 assert.ok(Number.isFinite(gauge)&&gauge>=0&&gauge<=100,'invalid contact leaves bounded gauge');
 assert.doesNotThrow(()=>controller.start(value,'normal'));
 assert.equal(controller.view().phase,'idle','unarmed invalid start cannot begin a cast');
}

console.log('PASS diamond special: earned gauge, difficult toss bonus, arm/contact gating, tier odds, one RNG draw, announced flight, one score, defense, reduced motion, rally cancellation and reset');
