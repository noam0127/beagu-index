import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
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
for(const p of ["teacher-run-semester-v1","teacher-run-stars-v1","teacher-run-semester-ui-v1"]){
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
