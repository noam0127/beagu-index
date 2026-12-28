/* Run at project root. Needs Playwright Chromium. No request leaves the fixture. */
const {chromium}=require("playwright");
const fs=require("node:fs");
const path=require("node:path");
const assert=require("node:assert/strict");
const origin="https://semester.test";
const log=(...v)=>console.log(...v);
const artifacts=process.env.SHOTS;
let browser;
async function fixture(width=390,height=844,options={}){
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,
    deviceScaleFactor:options.dpr || 1,serviceWorkers:"block"});
  const page=await context.newPage();
  page.setDefaultTimeout(3600);
  const errors=[],posts=[],warnings=[];
  const config={level:1,tier:"normal",...options};
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")warnings.push(m.text().slice(0,90));});
  await context.route("**/*",async route=>{
    const req=route.request(), url=new URL(req.url()), file=url.pathname.slice(1);
    const json=(data,status=200)=>route.fulfill({status,json:data,headers:{"access-control-allow-origin":"*"}});
    if(req.method()==="OPTIONS")return route.fulfill({status:204,headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,POST,OPTIONS"}});
    if(req.method()==="POST"){
      let action;try{action=req.postDataJSON()?.action;}catch{}
      posts.push(action||"unknown");
      if(file.endsWith("beagu-level-api")&&action==="verify")
        return json({level:config.level},config.expired?401:200);
      return json({},403);
    }
    if(file.endsWith("arcade-leaderboard")){
      if(config.offline)return json({},503);
      if(url.searchParams.get("history")==="1")return json({records:[],hasMore:false});
      const school={school_id:"TST0001",school_name:"별빛모의학교",region:"가상",sido_standard:"가상",
        eligible:!config.ineligible,difficulty:url.searchParams.get("recommend")||config.tier};
      return json(url.searchParams.has("schools")?{schools:[school]}:{school});
    }
    if(url.origin===origin&&file==="host.html")return route.fulfill({contentType:"text/html",body:`
      <style>*{border:0;margin:0}iframe{width:100%;height:90vh}iframe.big{height:100vh}</style>
      <iframe id="teacher-run-frame" src="teacher-run.html?school_id=TST0001" allowfullscreen></iframe>
      <script>
        const f=document.querySelector('iframe');
        window.signals=[];
        addEventListener('message',e=>{
          if(e.origin!==location.origin||e.source!==f.contentWindow)return;
          signals.push(e.data);
          if(e.data.type==='arcade:fullscreen-request'){
            f.classList.toggle('big',e.data.active);
            f.contentWindow.postMessage({type:'arcade:fullscreen-state',active:e.data.active},location.origin);
          }
        })
      </script>`});
    if(config.missing===file)return route.fulfill({status:404,body:""});
    const resolved=path.resolve(file);
    if(url.origin===origin&&resolved.startsWith(process.cwd()+path.sep)&&
       /\.(html|js|css|json|mjs)$/.test(file)&& !file.includes("supabase-config")&&
       !file.includes("visit-stats")&&fs.existsSync(resolved))return route.fulfill({path:resolved});
    if(req.resourceType()==="script")return route.fulfill({contentType:"application/javascript",body:""});
    if(req.resourceType()==="stylesheet")return route.fulfill({contentType:"text/css",body:""});
    return json({});
  });
  await context.addInitScript(({guest,manual,storageFailure})=>{
    if(!guest)localStorage.setItem("beagu-level-session-v1","fixture-verified");
    localStorage.setItem("teacherRun4PreviewBestV1","12345");
    if(storageFailure){
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(k.startsWith("beagu.teacher.semester"))throw Error("Fixture storage disabled");
        return set.call(this,k,v);
      };
    }
    // Observe the simulation from the test context. No production debug API.
    let api;
    Object.defineProperty(window,"TeacherSemester",{get:()=>api,set:real=>{
      api={...real,create(...args){const g=real.create(...args);window.matchState=g;return g;}};
    }});
    if(manual){
      const raf=window.requestAnimationFrame.bind(window);
      let step,now=0;
      window.requestAnimationFrame=fn=>{
        if(fn.name==="tick"){step=fn;return -1;}
        return raf(fn);
      };
      window.advance=(ms,dt=1000/60)=>{
        const end=now+ms;
        while(now+1e-6<end){now=Math.min(end,now+dt);step(now);}
      };
    }
  },config);
  async function shot(name){
    if(artifacts)await page.screenshot({path:path.join(artifacts,name+".png")});
  }
  async function done(){
    assert.deepEqual(errors,[],"Uncaught exceptions: "+errors.join(", "));
    assert.equal(posts.filter(x=>["start","submit","arcade_award"].includes(x)).length,0);
    assert.equal(await page.evaluate(()=>localStorage.getItem("teacherRun4PreviewBestV1")),"12345");
    await context.close();
  }
  return {context,page,config,posts,errors,warnings,shot,done};
}
async function start(f){
  await f.locator("#semester-entry").waitFor();
  assert.equal(await f.locator("#choices button").first().getAttribute("id"),"semester-entry");
  await f.locator("#choices button").first().click();
  assert.equal(await f.locator('[data-id="go"]').innerText(),"혼자 하기");
  await f.locator('[data-id="go"]').click();
}
const match=f=>f.evaluate(()=>{const {x,y,tick,age,hits,graze,done,score,win}=matchState.s;return {x,y,tick,age,hits,graze,done,score,win};});
const url=origin+"/teacher-run.html", ready=url+"?school_id=TST0001";
const advance=(p,ms,dt)=>p.evaluate(([ms,dt])=>advance(ms,dt),[ms,dt]);
const ctl=(p,name)=>p.locator('[data-id="'+name+'"]');
async function fits(p) {
  await p.waitForTimeout(130);
  const state=await p.evaluate(()=>{
    const get=q=>document.querySelector(q).getBoundingClientRect();
    const controls=["#semester","#semester canvas",".term-top",".term-info",".term-keys button",".term-phase strong",".term-life b",".term-skill span"];
    const bad=controls.filter(q=>{const r=get(q);return r.left<-.5 || r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5||r.width<=0||r.height<=0;});
    const a=get(".term-top"),b=get("#semester canvas"),c=get(".term-info");
    const gap=(a,b)=>a.bottom<=b.top+.5 || a.right<=b.left+.5;
    const mid=get('[data-id="pause"]');
    return {bad,overlap:!gap(a,b)||!gap(b,c),ratio:b.width/b.height,
      unobstructed:!!document.elementFromPoint(mid.x+10,mid.y+10)?.closest('[data-id="pause"]'),
      w:innerWidth,h:innerHeight,logical:[Math.round(b.width),Math.round(b.height)]};
  });
  assert.deepEqual(state.bad,[],JSON.stringify(state));
  assert.ok(!state.overlap&&state.unobstructed&&Math.abs(state.ratio-.8)<.01,JSON.stringify(state));
  log("PASS fit",state.w,state.h,"canvas",...state.logical);
}
async function routes(){
  const f=await fixture(1440,900),p=f.page;
  await p.goto(origin+"/index.html");
  const home=p.locator('a[href="games.html"]:visible').first();
  if(!await home.count())log("home route", (await p.locator("body").innerText()).slice(0,220),f.errors);
  await home.click();
  await p.waitForURL("**/games.html");
  await p.locator('a[href="teacher-run.html"]').first().click();
  await p.waitForURL("**/teacher-run.html");
  await p.locator(".arcade-school-input").fill("별빛");
  await p.locator(".arcade-school-option").first().click();
  await p.locator("#semester-entry").waitFor();
  await f.shot("school");
  await start(p);
  await fits(p);
  await p.keyboard.down("ArrowRight");await p.waitForTimeout(250);await p.keyboard.up("ArrowRight");
  assert.ok((await match(p)).x>195);
  await p.keyboard.down("w");await p.waitForTimeout(240);await p.keyboard.up("w");
  assert.ok((await match(p)).y<370);
  await p.keyboard.press("Escape");
  const frozen=await match(p);await p.waitForTimeout(180);assert.deepEqual(await match(p),frozen);
  await ctl(p,"go").click();
  await ctl(p,"full").click();
  await p.waitForFunction(()=>document.fullscreenElement||document.querySelector(".arcade-fullscreen-fallback"));
  await fits(p);
  await ctl(p,"full").click();
  await p.waitForFunction(()=>!document.fullscreenElement&&!document.querySelector(".arcade-fullscreen-fallback"));
  await ctl(p,"pause").click();await ctl(p,"back").click();
  assert.equal(await p.locator("#semester").count(),0);
  const original=p.getByRole("button",{name:"▶ 이 학교로 시작",exact:true});
  assert.equal(await original.getAttribute("id"),"classic-entry");
  assert.equal(await original.locator("small").innerText(),"기존 티쳐런");
  await original.click();
  assert.equal(await p.title(),"험난한 교직생활 — 정년까지 살아남아라 | 배구지수");
  await p.locator("#pause").click();
  assert.equal(await p.locator("#overlay").isVisible(),true);
  assert.ok(await p.locator("#overlay").innerText().then(t=>t.includes("계속")));
  log("PASS home -> Playcourt -> school search -> new game, keys, pause, fullscreen, return to classic");
  await f.done();
}
async function mobileHome(){
  const f=await fixture(390,844,{dpr:2}),p=f.page;
  await p.goto(origin+"/index.html");
  const link=p.locator('#bollySideMenu a[href="games.html"]');
  await p.locator("#bollyMenuToggle").click();
  await link.click();
  await p.waitForURL("**/games.html");
  await p.locator('a[href="teacher-run.html"]').first().click();
  await p.waitForURL("**/teacher-run.html");
  await p.locator(".arcade-school-recommend").selectOption("easy");
  await start(p);
  await fits(p);
  await ctl(p,"pause").click();await ctl(p,"back").click();
  const summary=p.locator("#run-history-disclosure summary");
  await summary.click();
  const history=p.locator("#run-history-disclosure iframe");
  await history.waitFor();
  assert.match(await history.getAttribute("src"),/arcade-history.html[?]game=teacher_run_retirement&embed=1/);
  const historyFrame=p.frameLocator("#run-history-disclosure iframe");
  await historyFrame.getByText("아직 상위 100위 기록이 없습니다.",{exact:true}).waitFor({state:"attached"});
  f.config.offline=true;
  await p.frames().find(q=>q.url().includes("arcade-history.html")).evaluate(()=>location.reload());
  await historyFrame.getByText(/기록을 불러오지 못했습니다/).waitFor({state:"attached"});
  await summary.click();await summary.click();
  assert.equal(await history.count(),1);
  await p.locator("#classic-entry").tap();
  assert.equal(await p.title(),"험난한 교직생활 — 정년까지 살아남아라 | 배구지수");
  await p.locator("#pause").tap();
  assert.ok((await p.locator("#overlay").innerText()).includes("계속"));
  await f.done();log("PASS mobile home menu to game, easy, return, existing history opens once");
}
async function touch(){
  const f=await fixture(390,844,{dpr:3}),p=f.page;
  await p.goto(ready);await start(p);
  const cdp=await f.context.newCDPSession(p);
  const send=(type,touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
  await fits(p);
  await send("touchStart",[{x:89,y:685,id:4}]);await p.waitForTimeout(110);
  assert.ok(Math.abs((await match(p)).x-180)<1,"touchdown must not teleport");
  await send("touchMove",[{x:146,y:641,id:4}]);await p.waitForTimeout(620);
  const dragged=await match(p);assert.ok(dragged.x>202&&dragged.y<370);
  await send("touchStart",[{x:146,y:641,id:4},{x:288,y:476,id:7}]);
  await send("touchMove",[{x:146,y:641,id:4},{x:146,y:450,id:7}]);await p.waitForTimeout(90);
  assert.ok(Math.abs((await match(p)).x-dragged.x)<5);
  await send("touchCancel",[]);
  const released=await match(p);
  await p.waitForTimeout(150);
  assert.equal((await match(p)).x,released.x);
  await send("touchStart",[{x:205,y:535,id:9}]);
  await send("touchMove",[{x:140,y:535,id:9}]);await p.waitForTimeout(290);
  await send("touchEnd",[]);
  assert.ok((await match(p)).x<released.x-22);
  await f.shot("touch");
  await p.mouse.move(180,380);await p.mouse.down();await p.mouse.move(-50,380);await p.mouse.up();
  await p.waitForTimeout(90);
  const stopped=await match(p);await p.waitForTimeout(100);assert.equal((await match(p)).x,stopped.x);
  for(const [width,height] of [[320,568],[360,740],[430,932],[568,320],[844,390],[1024,768],[1366,768]]){
    await p.setViewportSize({width,height});await fits(p);
  }
  await p.keyboard.down("d");
  await p.evaluate(()=>dispatchEvent(new Event("blur")));
  const frozen=await match(p);await p.waitForTimeout(160);assert.deepEqual(await match(p),frozen);
  await ctl(p,"go").click();await p.waitForTimeout(120);await p.keyboard.up("d");
  assert.equal((await match(p)).x,frozen.x);
  await f.done();
  log("PASS relative touch, second finger ignored, cancel/recovery, pointer exit, DPR3, rotate, blur");
}
async function access(){
  for(const cfg of [{guest:true},{level:0},{expired:true},{ineligible:true},{offline:true}]){
    const f=await fixture(375,667,cfg),p=f.page;
    await p.goto(ready);await p.waitForTimeout(260);
    assert.ok(!await p.locator("#semester-entry").isVisible());
    if(cfg.ineligible||cfg.offline){
      assert.match(await p.locator(".arcade-school-status").innerText(),cfg.ineligible?/조사 자료 없음/:/실패/);
    }else assert.ok(await p.locator("#teacher-run-lv1-gate").isVisible());
    await f.done();
    log("PASS deny",Object.keys(cfg)[0]);
  }
  const f=await fixture(390,844),p=f.page;
  await p.goto(url);
  await p.locator(".arcade-school-recommend").selectOption("very_hard");
  await start(p);assert.equal(await ctl(p,"tier").textContent(),"매우 어려움");
  f.config.expired=true;
  await p.evaluate(()=>dispatchEvent(new Event("beagu:level-state-change")));
  await p.locator("#teacher-run-lv1-gate").waitFor();
  assert.equal(await p.locator("#semester").count(),0);
  assert.equal(await p.evaluate(()=>document.documentElement.classList.contains("term-locked")),false);
  await f.done();
  const r=await fixture();
  await r.page.goto(ready+"&recording=1");
  await r.page.getByText("▶ 이 학교로 시작",{exact:true}).waitFor();
  assert.equal(await r.page.title(),"험난한 교직생활 — 정년까지 살아남아라 | 배구지수");
  assert.equal(await r.page.locator("#semester-entry").count(),0);await r.done();
  log("PASS recommendation, in-play expiry closes, replay isolation");
}
async function fallback(){
  for(const missing of ["js/teacher-run-cast-v2.js","js/teacher-run-stars-v1.js","styles/teacher-run-semester-v1.css"]){
    const f=await fixture(390,844,{missing}),p=f.page;
    await p.goto(ready);
    await p.getByText("▶ 이 학교로 시작",{exact:true}).waitFor();
    assert.equal(await p.locator("#semester-entry").count(),0);
    await p.getByText("▶ 이 학교로 시작",{exact:true}).click();
    await p.locator("#pause").waitFor();
    await f.done();
  }
  log("PASS missing stylesheet or game script leaves classic available");
}
async function embed(){
  const f=await fixture(390,844),p=f.page;
  await p.goto(origin+"/host.html");
  const child=p.frames().find(frame=>frame.url().includes("teacher-run"));
  await start(child);
  await ctl(child,"full").click();
  await child.locator(".arcade-fullscreen-fallback").waitFor();
  await fits(child);
  await ctl(child,"full").click();
  await child.locator(".arcade-fullscreen-fallback").waitFor({state:"detached"});
  await ctl(child,"pause").click();await ctl(child,"back").click();
  await p.waitForFunction(()=>signals.some(m=>m.type==="arcade:play-state" && !m.active));
  const signals=await p.evaluate(()=>signals);
  assert.ok(signals.some(r=>r.type==="teacher-run:resize"&&r.height>0));
  for(const type of ["arcade:play-state","arcade:fullscreen-request"])
    assert.deepEqual(signals.filter(r=>r.type===type).map(r=>r.active),[true,false]);
  await start(child);
  await ctl(child,"full").click();
  await child.locator(".arcade-fullscreen-fallback").waitFor();
  await ctl(child,"pause").click();await ctl(child,"back").click();
  await child.locator(".arcade-fullscreen-fallback").waitFor({state:"detached"});
  await p.waitForFunction(()=>!document.querySelector("iframe").classList.contains("big"));
  await f.done();
  log("PASS same-origin iframe resize, play state, fallback fullscreen on/off");
}
async function controlled(){
  const f=await fixture(1280,720,{tier:"extreme",manual:true,storageFailure:true}),p=f.page;
  await p.goto(ready);await start(p);await p.waitForTimeout(200);
  await advance(p,1000,1000/120);const one=await match(p);
  assert.ok(one.tick>=58&&one.tick<=60);
  await advance(p,900,900);assert.equal((await match(p)).tick,one.tick);
  await ctl(p,"go").click();await advance(p,250,20);
  await p.evaluate(()=>{Object.defineProperty(document,"hidden",{value:true,configurable:true});document.dispatchEvent(new Event("visibilitychange"));});
  const frozen=await match(p);await advance(p,20000,100);
  await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event("visibilitychange"));});
  assert.deepEqual(await match(p),frozen);
  await ctl(p,"go").click();await advance(p,11500,100);
  let over=await match(p);assert.ok(over.done&&!over.win&&over.hits>0);
  assert.match(await ctl(p,"desc").innerText(),/저장할 수 없어요/);
  await f.shot("over");
  for(let i=0;i<3;i++){
    await ctl(p,"go").click();assert.equal((await match(p)).tick,0);
    await advance(p,1050,50);assert.equal((await match(p)).tick,60);
    await advance(p,12000,100);assert.deepEqual(await match(p),over);
  }
  await f.done();
  log("PASS 120Hz, delayed frame, visibility return, hit/over, storage failure, 3 restarts");
}
async function retire(){
  const f=await fixture(1280,800,{manual:true,tier:"hard"}),p=f.page;
  await p.goto(ready);await start(p);await p.waitForTimeout(190);
  // Drive only event handlers and the display clock. Never set HP, time or position.
  for(const target of [2,5,19,26,29,55,69,75,96,119,124,131,135,147,169,174,181,183,187,191]){
    await p.evaluate(target=>{
      const field=document.querySelector("#semester");
      const scale=field.querySelector("canvas").getBoundingClientRect().width/360;
      let px=300;
      const emit=type=>field.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,
        pointerId:23,isPrimary:true,pointerType:"touch",button:0,clientX:px,clientY:600}));
      emit("pointerdown");
      for(let i=0;matchState.s.time<target&&!matchState.s.done&&i<1700;i++){
        const g=matchState;
        px+=(g.path(g.s.time+.045)-g.s.x)*scale/1.23;
        emit("pointermove");advance(50,50);
      }
      emit("pointerup");
    },target);
    const state=await match(p);assert.ok(state.age>=24+Math.floor(Math.min(target,190)/5),JSON.stringify(state));
    if([19,69,119,169,181].includes(target)){
      assert.equal(await p.evaluate(()=>matchState.s.phase.warning && !matchState.s.shots.length),true);
    }
    if([26,75,124,174,187].includes(target)){
      assert.equal(await p.evaluate(()=>matchState.s.phase.boss && matchState.s.shots.length>0),true);
      const snapshot=await match(p);
      await ctl(p,"pause").click();await ctl(p,"book").click();await advance(p,5000,100);
      assert.deepEqual(await match(p),snapshot);
      await ctl(p,"return").click();await ctl(p,"go").click();
    }
    if([2,5,19,29,131,135,181,183,187].includes(target)){
     const line=await p.evaluate(()=>TeacherCast.storyFrame(matchState.s.phase,matchState.s.time)?.line);
     if(target===183)assert.equal(await p.evaluate(()=>TeacherCast.storyFrame(matchState.s.phase,matchState.s.time).heading),"은정 선생님");
     assert.ok(line);log("PASS story",target,line);
    }
    await f.shot("phase"+target);
  }
  const result=await match(p);
  assert.ok(result.win&&result.age===62&&result.tick===11400);
  assert.match(await p.locator("#term-title").textContent(),/정년 달성/);
  assert.match(await ctl(p,"desc").innerText(),/지민 선생님/);
  assert.equal(await p.evaluate(()=>Number(localStorage.getItem("beagu.teacher.semester.v2.hard"))),result.score);
  log("PASS 190s retirement via relative moves",result);
  await f.done();
}
async function faculty(){
 const names=["지민 선생님","현우 선생님","수경 선생님","민서 선생님","준호 선생님","은정 선생님"];
 for(const [width,height] of [[320,568],[568,320],[390,844],[844,390],[1366,768]]){
  const f=await fixture(width,height,{tier:"extreme",manual:true}),p=f.page;
  await p.goto(ready);await p.locator("#semester-entry").tap();
  const choices=p.locator(".faculty-grid button");
  assert.deepEqual(await choices.allTextContents(),names);
  for(let i=0;i<6;i++){
   const who=await p.evaluate(i=>TeacherCast.teachers[i],i);
   if(width<1000)await choices.nth(i).tap();else await choices.nth(i).click();
   assert.equal(await p.locator('.faculty-grid [aria-pressed=true]').textContent(),names[i]);
   assert.equal(await ctl(p,"post").innerText(),who.role);
   assert.equal(await ctl(p,"reason").innerText(),"“"+who.goal+"”");
   assert.equal(await ctl(p,"player").textContent(),who.n);
   const fits=await p.evaluate(()=>{
    const items=document.querySelectorAll(".choosing,.choosing button,.faculty-bio,.choosing p,.faculty-grid canvas");
    return [...items].every(n=>{const r=n.getBoundingClientRect();
     return r.left>=-.5&&r.top>=-.5&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5&&r.width>0&&r.height>0&&n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1;
    });
   });
   assert.ok(fits,JSON.stringify({width,height,i}));
   if(i===0||i===2||i===5)await f.shot("choose-"+width+"-"+i);
   await ctl(p,"book").click();
   assert.equal(await p.locator("#cast-title").innerText(),who.n);
   await ctl(p,"return").click();
  }
  await ctl(p,"go").click();await advance(p,2100,50);
  await ctl(p,"pause").click();assert.match(await ctl(p,"tag").textContent(),/은정 선생님/);
  await ctl(p,"go").click();await advance(p,12000,50);
  assert.ok((await match(p)).done);
  await ctl(p,"go").click();await advance(p,300,50);
  assert.equal(await ctl(p,"player").textContent(),names[5]);
  assert.ok(!(await match(p)).done);
  await f.done();log("PASS six choices, bios, teacher-specific gallery, pause and retry",width);
 }
}
async function gallery(){
  for(const [width,height] of [[320,568],[568,320],[390,844],[1366,768]]){
   const f=await fixture(width,height),p=f.page;
   await p.goto(ready);
   await p.locator("#semester-entry").waitFor();
   const first=p.locator("#choices button").first();
   assert.equal(await first.getAttribute("id"),"semester-entry");
   const classic=p.getByRole("button",{name:"▶ 이 학교로 시작",exact:true});
   assert.equal(await classic.count(),1);
   assert.ok(await classic.locator("#classic-mode").isVisible());
   assert.ok(await classic.evaluate(n=>n.scrollHeight<=n.clientHeight+1&&n.scrollWidth<=n.clientWidth+1));
   await f.shot("entry"+width);
   await first.tap(); await ctl(p,"book").tap();
   assert.ok((await p.title()).includes("별빛교직"));
   assert.ok((await first.innerText()).includes("별빛교직"));
   const titles=new Set();
   for(let i=0;i<11;i++){
     const name=await p.locator("#cast-title").innerText();
     titles.add(name);
     const expected=await p.evaluate(i=>TeacherCast.book[i],i);
     assert.equal(name,expected.n);
     assert.equal(await ctl(p,"tale").innerText(),expected.card);
     assert.equal(await ctl(p,"role").innerText(),expected.role);
     assert.equal(await ctl(p,"hobby").innerText(),expected.human?"취미: "+expected.hobby:"움직임: "+expected.move);
     assert.equal(await ctl(p,"like").innerText(),expected.human?"좋아하는 것: "+expected.like:expected.hint);
     const checks=await p.evaluate(()=>{
       const root=document.querySelector(".term-catalog");
       const rect=q=>root.querySelector(q).getBoundingClientRect();
       const inside=[root,...root.querySelectorAll("button,h2,.cast-heading,.cast-portrait,.cast-text,p")].every(el=>{
         const r=el.getBoundingClientRect();
         return r.top>=-.5&&r.bottom<=innerHeight+.5&&r.left>=-.5&&r.right<=innerWidth+.5&&r.width>0&&r.height>0&&el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1;
       });
       return {inside,text:root.querySelectorAll("p").length,
        noOverlap:rect('[data-id="tale"]').bottom<=rect('[data-id="hobby"]').top&&(rect('[data-id="hobby"]').bottom<=rect('[data-id="like"]').top||rect('[data-id="hobby"]').right<=rect('[data-id="like"]').left)&&rect('[data-id="like"]').bottom<=rect('.term-actions').top,
        multi:!!document.querySelector("#bell-duo,#bell-team,[data-id=duo]")};
     });
     assert.deepEqual(checks,{inside:true,text:3,noOverlap:true,multi:false},JSON.stringify({width,height,name,checks}));
     await f.shot("card-"+width+"-"+i);
     await ctl(p,"next").tap();
   }
   assert.equal(titles.size,11);
   await p.keyboard.press("Escape");await ctl(p,"go").tap();await fits(p);
   await f.done();log("PASS latest name, default first, 11 compact profiles, no overlap or network option",width);
  }
}
async function run(){
  browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,headless:true,args:["--disable-gpu","--disable-dev-shm-usage"]});
  try{
    for(const job of [faculty,gallery,routes,mobileHome,touch,access,fallback,embed,controlled,retire]){
      if(process.argv[2]&& !process.argv.slice(2).includes(job.name))continue;
      try{await job();}catch(e){console.error("FAIL",job.name,e);process.exitCode=1;}
    }
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
