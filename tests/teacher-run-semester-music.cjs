/* Node + Playwright Chromium. Run from the candidate checkout. The audio element
 * is a deterministic test double. No assets, network or account are used. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {chromium} = require("playwright");
const base = path.resolve(process.env.STARLIGHT_BASE || path.join(__dirname, ".."));
const adapter = path.resolve(__dirname, "../js/teacher-run-semester-ui-v1.js");
const audioURL = "assets/audio/starlight-grieg-v1.mp3";
const origin = "https://starlight.test/";
assert.doesNotMatch(fs.readFileSync(adapter, "utf8"),
  /\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|requestAnimationFrame|setInterval|setTimeout|arcade_award|ArcadeLeaderboard)\b/);

async function run(browser) {
  const page = await browser.newPage({viewport:{width:320,height:568},hasTouch:true,serviceWorkers:"block"});
  const errors=[], requests=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",route=>{
    if(route.request().url()===origin)return route.fulfill({contentType:"text/html",body:
      '<!doctype html><html lang="ko"><meta charset="utf-8"><main id="teacher-run-protected"><div class="stage"></div><button id="sound" aria-pressed="true"></button><button id="full"></button></main></html>'});
    requests.push(route.request().url());
    return route.abort();
  });
  await page.goto(origin);
  const html = fs.readFileSync(path.join(base,"teacher-run.html"),"utf8");
  await page.addStyleTag({content:[...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join("\n")});
  await page.addStyleTag({path:path.join(base,"styles/teacher-run-semester-v1.css")});
  for (const js of ["teacher-run-cast-v2","teacher-run-semester-v1","teacher-run-stars-v1"])
    await page.addScriptTag({path:path.join(base,"js",js+".js")});
  await page.evaluate(()=>{
    const engine=TeacherSemester, renderer=TeacherSemesterScene;
    window.TeacherSemester = {...engine,create(tier){
      const g=engine.create(tier);
      window.actual=g;
      return {...g,step(dx,dy){
        g.step(follow ? g.path((g.s.tick+1)/engine.HZ)-g.s.x : dx,dy);
      }};
    }};
    // Keep the production resize logic. Skip the costly bitmap during long runs.
    window.TeacherSemesterScene=(...args)=>({...renderer(...args),draw(){}});
    const get=id=>document.querySelector('#semester [data-id="'+id+'"]');
    window.clickID=id=>get(id).click();
    window.gate=document.getElementById("teacher-run-protected");
    window.media=[];
    window.Audio=class {
      constructor(){
        if(mode==="throw")throw Error("disabled");
        this.currentTime=0;this.readyState=mode==="loading"?0:4;
        this.plays=[];this.paused=true;this.unloaded=false;media.push(this);
      }
      play(){
        this.plays.push(this.currentTime);this.paused=false;
        if(mode==="reject")return Promise.reject(Error("unsupported"));
        if(mode==="pending")return new Promise((_,reject)=>{window.rejectPlay=reject;});
        if(this.readyState>1)this.onplaying?.();
        return Promise.resolve();
      }
      pause(){this.paused=true;}
      removeAttribute(name){if(name==="src")this.src="";}
      load(){this.unloaded=true;}
    };
    localStorage.setItem("teacherRun4PreviewBestV1","98765");
    window.openGame=(setting=null,kind="ok",auto=true,tier="very_hard")=>{
      window.mode=kind;window.follow=auto;window.legacy=[];window.now=0;
      window.media=[];window.left=0;gate.hidden=false;
      if(setting===null)localStorage.removeItem("teacherRunSoundV2");
      else localStorage.setItem("teacherRunSoundV2",setting);
      document.getElementById("sound").setAttribute("aria-pressed",String(setting!=="0"));
      window.control=TeacherSemesterUI.open({
        stage:document.querySelector(".stage"),gate,full:document.getElementById("full"),
        school:{difficulty:tier},leave(){window.left++;},
        music(on,index){legacy.push([on,index]);if(window.host){
          host.setStage(index);host.setBoss(null);host.sync(on);
        }}
      });
    };
    window.pump=ms=>{
      control.frame(now);
      for(let t=0;t<ms;t+=100){
        const dt=Math.min(ms-t,100);
        for(const m of media)if(!m.paused&&m.readyState>1)m.currentTime+=dt/1000;
        now+=dt;control.frame(now);
      }
    };
    window.state=()=>({
      made:media.length,src:media[0]?.src,loop:media[0]?.loop,
      plays:media[0]?.plays,paused:media[0]?.paused,unloaded:media[0]?.unloaded,
      at:media[0]?.currentTime,game:actual.s.time,win:actual.s.win,done:actual.s.done,
      legacy:legacy.at(-1),legacyStarted:legacy.some(([on])=>on),left,
      setting:localStorage.getItem("teacherRunSoundV2"),
      sound:get("sound")?.getAttribute("aria-pressed"),panel:get("panelSound")?.getAttribute("aria-pressed")
    });
  });
  await page.addScriptTag({path:adapter});
  const snapshot=()=>page.evaluate(()=>state());
  const click=id=>page.locator('#semester [data-id="'+id+'"]').tap();
  for(const [width,height] of [[320,568],[360,740],[390,844],[568,320],[844,390],[1366,768]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>openGame());
    assert.equal((await snapshot()).made,0);
    for(const selector of [".choosing, .choosing button, .choosing p, .faculty-bio",".term-keys button, .term-top, .term-info, .term-field canvas"]) {
      const bad=await page.evaluate(sel=>Array.from(document.querySelectorAll(sel)).filter(n=>{
        const r=n.getBoundingClientRect();
        return r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||
          r.width<=0||r.height<=0||n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1||
          (n.tagName==="BUTTON"&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest("button")!==n);
      }).map(n=>n.className||n.dataset.id||n.tagName),selector);
      assert.deepEqual(bad,[],width+" × "+height+" "+bad);
      if(selector.startsWith(".choosing"))await click("go");
    }
    await page.evaluate(()=>control.close());
  }
  console.log("PASS portrait, landscape, desktop and button hit areas");
  await page.evaluate(()=>openGame("0"));
  await click("go");await page.evaluate(()=>pump(2500));
  assert.equal((await snapshot()).made,0);
  await click("sound");
  let s=await snapshot();
  assert.equal(s.src,audioURL);assert.equal(s.loop,false);assert.equal(s.legacyStarted,false);
  assert.deepEqual(s.plays,[2.5]);assert.equal(s.setting,"0");assert.equal(s.panel,"true");
  await page.evaluate(()=>pump(33000));
  assert.equal((await snapshot()).plays.length,1);
  await click("pause");s=await snapshot();assert.equal(s.paused,true);
  await page.evaluate(()=>pump(2000));assert.equal((await snapshot()).game,s.game);
  await click("panelSound");await click("go");assert.equal((await snapshot()).paused,true);
  await page.evaluate(()=>pump(500));await click("sound");s=await snapshot();
  assert.equal(s.plays.at(-1),s.game);assert.equal(s.made,1);
  await page.evaluate(()=>{Object.defineProperty(document,"hidden",{value:true,configurable:true});document.dispatchEvent(new Event("visibilitychange"));});
  assert.equal((await snapshot()).paused,true);
  await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event("visibilitychange"));pump(500);});
  assert.equal((await snapshot()).paused,true);await click("go");
  await page.evaluate(()=>pump(161000));s=await snapshot();
  assert.ok(s.win&&s.game===190&&s.paused&&!s.legacyStarted);
  await click("go");s=await snapshot();assert.equal(s.game,0);assert.equal(s.plays.at(-1),0);
  assert.equal(s.setting,"0");assert.equal(s.made,1);
  await page.evaluate(()=>{gate.hidden=true;});s=await snapshot();
  assert.ok(s.paused&&s.unloaded&&s.src===""&&s.left===1);
  console.log("PASS global mute, local toggle, single track, pause, tab, 190 s, retry, expired gate");

  await page.evaluate(()=>{openGame("1","loading",false,"extreme");clickID("go");pump(3000);media[0].readyState=4;media[0].onplaying();});
  s=await snapshot();assert.equal(s.at,s.game);
  await page.evaluate(()=>{media[0].currentTime=0;pump(2500);});s=await snapshot();
  assert.ok(Math.abs(s.at-s.game)<.1);
  await page.evaluate(()=>{dispatchEvent(new Event("pagehide"));});assert.equal((await snapshot()).paused,true);
  await page.evaluate(()=>{clickID("go");pump(20000);});s=await snapshot();assert.ok(s.done&&!s.win&&s.paused);
  await page.evaluate(()=>{clickID("go");pump(1000);control.frame(now+900);});assert.equal((await snapshot()).paused,true);
  await page.evaluate(()=>{clickID("back");});
  console.log("PASS late loading, drift correction, page hide, game over, frame interruption");
  for(const cause of ["throw","reject","error"]) {
    await page.evaluate(cause=>{openGame(null,cause);clickID("go");if(cause==="error")media[0].onerror();},cause);
    s=await snapshot();assert.deepEqual(s.legacy,[true,0]);if(s.made)assert.ok(s.paused&&s.unloaded);
    await page.evaluate(()=>pump(32000));assert.deepEqual((await snapshot()).legacy,[true,1]);
    await click("sound");await page.evaluate(()=>pump(1000));assert.deepEqual((await snapshot()).legacy,[false,0]);
    await page.evaluate(()=>control.close());
  }
  await page.evaluate(()=>{
    openGame("1","pending");clickID("go");clickID("pause");window.mode="ok";clickID("go");rejectPlay(Error("stale"));
  });
  s=await snapshot();assert.ok(!s.paused&&!s.legacyStarted&&s.made===1);
  await page.evaluate(()=>{clickID("pause");window.mode="pending";clickID("go");control.close();control.close();rejectPlay(Error("stale"));});
  s=await snapshot();assert.ok(s.left===1&&s.paused&&s.unloaded&&!s.legacyStarted);
  assert.equal(await page.evaluate(()=>localStorage.getItem("teacherRun4PreviewBestV1")),"98765");
  await page.addScriptTag({path:path.join(base,"js/arcade-fire-court-bgm-v1.js")});
  const voices=await page.evaluate(async()=>{
    // Mirror delayed host unlock. The legacy context must never schedule a voice.
    let started=0, complete;
    window.AudioContext=class {
      constructor(){this.state="suspended";this.currentTime=0;}
      createGain(){return {gain:{cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){}};}
      createOscillator(){started++;throw Error("Unexpected legacy voice");}
      resume(){return new Promise(resolve=>{complete=()=>{this.state="running";resolve();};});}
      close(){return Promise.resolve();}
    };
    window.host=BeaguFireCourtBgm.create("teacher_run");
    host.unlock();
    openGame("1");clickID("go");complete();await Promise.resolve();
    pump(1200);control.close();host.dispose();
    return started;
  });
  assert.equal(voices,0);
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  console.log("PASS fallback, stale rejection, delayed host unlock, no remote calls, classic record untouched");
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||undefined,
    args:["--disable-gpu","--disable-software-rasterizer","--disable-dev-shm-usage"]});
  try {await run(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
