import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import "../js/teacher-run-cast-v2.js";
import "../js/teacher-run-semester-v1.js";
const {levels,create,LIMIT,END,distance,phase}=globalThis.TeacherSemester;
assert.equal(distance(-90,0,90,0),0);
assert.equal(distance(-90,10,90,10),10);
assert.equal(distance(3,4,3,4),5);
assert.throws(()=>create("invalid"));
assert.equal(phase(180).warning,true);
for(const tier of levels){
  const peaks=[];
  for(const plan of ["idle","path","graze"]){
    const {s,step,path}=create(tier);
    const alerts=new Set(),bosses=new Set(),kinds=new Set();
    let peak=0,rest=0,maxSpeed=0,shield=false;
    while(!s.done){
      const x=path((s.tick+1)/60);
      maxSpeed=Math.max(maxSpeed,Math.abs(x-path(s.tick/60))*60);
      const old=s.tick,wasRest=s.phase.rest,before=s.hp,prior=s.graze;
      step(plan==="idle"?0:x+(plan==="graze"?25 - 3*s.rank:0)-s.x);
      if(!wasRest&&s.phase.rest){
        assert.equal(s.shots.length,0);
        assert.equal(s.hp,Math.min(before+14,s.maxHP));rest++;
      }
      assert.equal(s.tick,old+1);
      assert.equal(s.age,24+Math.floor(s.tick/300));
      if(s.phase.warning)alerts.add(s.phase.index);
      if(s.phase.boss)bosses.add(s.phase.index);
      if(s.shield)shield=true;
      assert.ok(s.graze>=prior);
      assert.ok(s.shots.length<=LIMIT&&s.sparks.length<=32);
      peak=Math.max(peak,s.shots.length);
      for(const b of s.shots){
        assert.ok(Number.isFinite(b.x)&&Number.isFinite(b.y));
        kinds.add(b.type);
      }
    }
    assert.ok(maxSpeed<115);
    if(plan==="path"){
      assert.equal(s.hits,0);assert.equal(s.win,true);assert.equal(s.tick,END);
      assert.equal(s.score,2*s.base);assert.equal(s.cleared,5);
      assert.equal(kinds.size,5);assert.equal(bosses.size,5);assert.equal(alerts.size,5);assert.equal(rest,7);
    }
    if(plan==="idle"){assert.ok(s.hits>0);assert.equal(s.win,false);assert.equal(s.lives,0);}
    if(plan==="graze"){assert.ok(s.graze>=12);assert.equal(shield,true);}
    const final=JSON.stringify(s);step(5,5);assert.equal(JSON.stringify(s),final);
    peaks.push(peak);
    console.log("PASS",tier,plan,"ticks",s.tick,"hits",s.hits,"graze",s.graze,"peak",peak,"score",s.score);
  }
}
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const html=read("teacher-run.html");
assert.match(html,/!recordingMode && window.TeacherSemesterUI/);
for(const p of ["teacher-run-cast-v2","teacher-run-semester-v1","teacher-run-stars-v1","teacher-run-semester-ui-v1"]){
  const code=read("js/"+p+".js");
  new vm.Script(code);
  assert.doesNotMatch(code,/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|requestAnimationFrame|setInterval|setTimeout|arcade_award|ArcadeLeaderboard)\b/);
}
const requests=[];
const sandbox={window:{dispatchEvent(){}},localStorage:{removeItem(){},getItem(){return "a".repeat(64);}},
  CustomEvent:class{},fetch:async (url,args)=>{requests.push(JSON.parse(args.body).action);return {ok:true,json:async()=>({awarded:true,delta:1})};}};
vm.runInNewContext(read("js/arcade-leaderboard-v1.js"),sandbox);
for (const response of ["offline","expired","ok"]){
  requests.length=0;
  const board=Object.create(sandbox.window.ArcadeLeaderboard.prototype);
  Object.assign(board,{game:"teacher_run_retirement",session:"fixture-session",draw(){},
    async request(method,data){
      requests.push(data.action);
      if(response!=="ok")throw Error(response==="offline"?"network_unavailable":"session_expired");
      return {ranked:false,top10:[],recorded:true};
    }});
  await Promise.all([board.finish(1000,{}),board.finish(1000,{})]);
  await board.finish(1000,{});
  assert.deepEqual(requests,response==="ok"?["submit","arcade_award"]:["submit"]);
  assert.equal(board.isSubmitting,false);
  console.log("PASS legacy mock",response,"calls",requests.join(","));
}

// Only one key decision every 100ms. No HP overrides or future shots.
for(const tier of levels){
 const {s,step,path}=create(tier);
 let dir=0, old=-1, peak=0;
 const W=[0,0,0,0,0], B=new Set(), V=new Set();
 while(!s.done){
   if(s.tick%6===0){const d=path(s.time)-s.x;dir=Math.abs(d)>10?4*Math.sign(d):0;}
   step(dir);
   const p=s.phase;
   if(p.warning){W[p.index]++;assert.equal(s.shots.length,0);}
   if(p.boss){
      B.add(p.index);assert.ok(W[p.index]>=90);
      if(old!==p.index){old=p.index;V.add(s.shots.slice(0,5).map(b=>Math.round(b.y)).join(","));}
      assert.ok(s.shots.every(b=>b.boss&&b.type===p.index));
   }
   peak=Math.max(peak,s.shots.length);
 }
 assert.ok(s.win&&B.size===5&&V.size===5);assert.ok(peak<LIMIT);
 console.log("PASS key decisions 10 Hz",tier,"bosses",B.size,"shapes",V.size,"warnings",W,"hits",s.hits,"peak",peak);
}

const cast=globalThis.TeacherCast;
assert.equal(cast.book.length,11);
assert.deepEqual(cast.book.map(b=>b.n),["지민 선생님","현우 선생님","밀린 공문","수경 선생님","추가 안건","민서 선생님","부재중 전화","준호 선생님","인원 점검","은정 선생님","생기부 마감"]);
assert.deepEqual(cast.book.map(b=>b.index),[5,0,0,1,1,2,2,3,3,4,4]);
assert.equal(cast.people.length,6);
assert.equal(cast.teachers.length,6);
for(const key of ["n","role","hobby","like","goal","last","index"]){
 assert.equal(new Set(cast.teachers.map(b=>b[key])).size,6,key);
}
for(const b of cast.teachers){
 assert.match(b.n,/^[가-힣]{2} 선생님$/);
 assert.ok(b.human && b.goal.length<=34 && b.last.length<=30);
 for(const [t,answer] of [[2,5],[32,35],[82,85],[132,135],[183,187]]){
   const first=cast.storyFrame(phase(t),t,b),second=cast.storyFrame(phase(answer),answer,b);
   assert.notEqual(first.who,second.who);
   assert.ok([first.who,second.who].includes(b));
   assert.equal(first.heading,first.who.n);
   assert.equal(second.heading,second.who.n);
 }
}
console.log("PASS six teachers, distinct profiles and 30 two-speaker scenes");
assert.equal(cast.chapters.length,5);
assert.equal(new Set(cast.book.flatMap(x=>[x.enter,x.exit])).size,22);
const seen=new Set();
for(let i=0;i<END;i++){
 const frame=cast.storyFrame(phase(i/60),i/60);
 if(frame)seen.add(frame.line);
}
for(const b of cast.book.slice(1)){
 assert.ok(seen.has(b.enter),b.n);
 if(b.reply)assert.ok(seen.has(b.reply));
}
for(const b of cast.book){
 assert.match(b.card,/^[^.!?\n]{1,40}\.$/);
 if(b.human)assert.ok(b.hobby&&b.like&&b.hobby.length<=14&&b.like.length<=14);
 else assert.ok(b.move&&b.hint&&b.retry&&b.move.length<=10&&b.hint.length<=14);
 assert.ok(!("long" in b || "bridge" in b));
}
assert.equal(seen.size>=19,true);
console.log("PASS cast 11, unique opening and closing lines, 10 entrances, 5 replies, every tick checked");
