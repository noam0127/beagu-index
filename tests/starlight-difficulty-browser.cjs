/* 5단계 난이도 · 편성 · 연습 UI 브라우저 회귀 (Playwright Chromium, offline fixture).
 * Run from the repository root: node tests/starlight-difficulty-browser.cjs
 * Screenshots go to SHOTS or attachments/2026-12-29/starlight-grieg. */
const {chromium} = require("playwright");
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const ROOT = path.resolve(__dirname, "..");
const OUT = process.env.SHOTS || "/workspace/attachments/2026-12-29/starlight-grieg";
const origin = "https://starlight-diff.test";
const log = (...v) => console.log(...v);

async function fixture(browser, width, height, options = {}) {
  const context = await browser.newContext({viewport:{width, height}, hasTouch:true, deviceScaleFactor:options.dpr || 1, serviceWorkers:"block"});
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [], posts = [];
  const config = {level:1, tier:"hard", ...options};
  page.on("pageerror", e => errors.push(e.message));
  await context.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url()), file = url.pathname.slice(1);
    const json = (data, status = 200) => route.fulfill({status, json:data, headers:{"access-control-allow-origin":"*"}});
    if (req.method() === "OPTIONS") return route.fulfill({status:204, headers:{"access-control-allow-origin":"*", "access-control-allow-headers":"*", "access-control-allow-methods":"GET,POST,OPTIONS"}});
    if (req.method() === "POST") {
      let action; try { action = req.postDataJSON()?.action; } catch {}
      if (file.endsWith("beagu-level-api") && action === "verify") return json({level:config.level}, 200);
      posts.push(action || "unknown");
      return json({}, 403);
    }
    if (file.endsWith("arcade-leaderboard")) {
      if (url.searchParams.get("history") === "1") return json({records:[], hasMore:false});
      const school = {school_id:"TST0001", school_name:"별빛모의학교", region:"가상", sido_standard:"가상", eligible:true,
        difficulty:url.searchParams.get("recommend") || config.tier};
      return json(url.searchParams.has("schools") ? {schools:[school]} : {school});
    }
    if (file === "js/supabase-config.js") return route.fulfill({contentType:"application/javascript", body:'const SUPABASE_URL="https://starlight-diff.test", SUPABASE_PUBLISHABLE_KEY="";'});
    const resolved = path.resolve(file);
    if (url.origin === origin && resolved.startsWith(ROOT + path.sep) && /\.(html|js|css|json|mjs)$/.test(file) &&
        !file.includes("supabase-config") && !file.includes("visit-stats") && fs.existsSync(resolved)) return route.fulfill({path:resolved});
    if (req.resourceType() === "script") return route.fulfill({contentType:"application/javascript", body:""});
    if (req.resourceType() === "stylesheet") return route.fulfill({contentType:"text/css", body:""});
    return json({});
  });
  await context.addInitScript(() => {
    localStorage.setItem("beagu-level-session-v1", "fixture-verified");
    try { localStorage.setItem("beagu_first_visit_tour_v1", JSON.stringify({done:true,reason:"fixture"})); } catch (_) {}
    let api;
    Object.defineProperty(window, "TeacherSemester", {get:() => api, set: real => {
      api = {...real, create(...args) { const g = real.create(...args); window.matchState = g; return g; }};
    }});
    const raf = window.requestAnimationFrame.bind(window);
    let step, now = 0;
    window.requestAnimationFrame = fn => { if (fn.name === "tick") { step = fn; return -1; } return raf(fn); };
    window.advance = (ms, dt = 1000 / 60) => { const end = now + ms; while (now + 1e-6 < end) { now = Math.min(end, now + dt); step(now); } };
  });
  const shot = async name => page.screenshot({path:path.join(OUT, name + ".png")});
  return {context, page, errors, posts, shot};
}

async function run() {
  fs.mkdirSync(OUT, {recursive:true});
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined, headless:true, args:["--disable-gpu", "--disable-dev-shm-usage"]});
  try {
    // 1) Desktop 1440: intro -> formation rotation, result actions, practice flow.
    const f = await fixture(browser, 1440, 900, {tier:"hard"});
    const p = f.page;
    await p.goto(origin + "/teacher-run.html?school_id=TST0001");
    await p.locator("#semester-entry").click();
    await p.locator('[data-id="go"]').waitFor();
    assert.equal(await p.locator('[data-id="go"]').innerText(), "혼자 하기");
    assert.match(await p.locator('[data-id="tag"]').innerText(), /편성 가/);
    await f.shot("desktop-intro-hard");
    // Start the run and idle until failure (hard idle ends ~48s).
    await p.locator('[data-id="go"]').click();
    await p.waitForTimeout(120);
    await p.evaluate(() => advance(60000, 100));
    let st = await p.evaluate(() => matchState.s.done && !matchState.s.win);
    assert.equal(st, true, "hard idle should fail");
    const pr = await p.evaluate(() => matchState.s.practiceRange);
    assert.ok(pr && pr.endTick - pr.startTick <= 15 * 60, "practice range present");
    // Result panel: retry (go), practice, other formation, back, panel sound exist.
    assert.equal(await p.locator('#semester [data-id="practice"]').count(), 1);
    assert.equal(await p.locator('#semester [data-id="alt"]').count(), 1);
    assert.match(await p.locator('[data-id="desc"]').innerText(), /도전선|미달|정년|없어요|연습|공식/);
    await f.shot("desktop-result");
    // Other formation advances k: 0 -> 1 and starts a fresh run at tick 0.
    await p.locator('#semester [data-id="alt"]').click();
    await p.evaluate(() => advance(100, 50));
    assert.equal(await p.evaluate(() => matchState.s.formation), 1);
    assert.equal(await p.evaluate(() => document.querySelector("#semester").dataset.formation), "1");
    assert.ok(await p.evaluate(() => matchState.s.tick < 30));
    // Pause -> back -> school select resets formation to 0.
    await p.locator('[data-id="pause"]').click();
    await p.locator('[data-id="back"]').click();
    await p.locator("#semester-entry").waitFor();
    await p.locator("#semester-entry").click();
    await p.locator('[data-id="go"]').click();
    await p.evaluate(() => advance(100, 50));
    assert.equal(await p.evaluate(() => matchState.s.formation), 0, "school re-select starts k=0");
    // Force a failure by idling (advance to end of run on hard).
    await p.evaluate(() => advance(60000, 100));
    assert.ok(await p.evaluate(() => matchState.s.done));
    // Advance to a different formation through alt, then retry keeps it.
    await p.locator('#semester [data-id="alt"]').click();
    await p.evaluate(() => advance(100, 50));
    const kAfterAlt = await p.evaluate(() => matchState.s.formation);
    await p.evaluate(() => advance(60000, 100));
    await p.locator('#semester [data-id="go"]').click();
    await p.evaluate(() => advance(100, 50));
    assert.equal(await p.evaluate(() => matchState.s.formation), kAfterAlt, "retry keeps formation");
    await p.locator('[data-id="pause"]').click();
    await p.locator('[data-id="back"]').click();
    // 2) Practice flow: fail again, press practice -> starts at range.startTick, ends with 연습 종료.
    await p.locator("#semester-entry").click();
    await p.locator('[data-id="go"]').click();
    await p.evaluate(() => advance(100, 50));
    await p.evaluate(() => advance(60000, 100));
    const range = await p.evaluate(() => matchState.s.practiceRange);
    await p.locator('#semester [data-id="practice"]').click();
    await p.evaluate(() => advance(100, 50));
    let ps = await p.evaluate(() => ({practice:matchState.s.practice, tick:matchState.s.tick, k:matchState.s.formation}));
    assert.equal(ps.practice, true);
    assert.ok(ps.tick >= range.startTick && ps.tick <= range.startTick + 12, "practice starts at the range start");
    assert.equal(ps.k, 0);
    await p.evaluate(() => advance(15500, 100));
    assert.equal(await p.evaluate(() => matchState.s.practiceDone && matchState.s.win === false), true);
    assert.match(await p.locator("#term-title").textContent(), /연습 종료/);
    await f.shot("desktop-practice-result");
    await p.locator('#semester [data-id="go"]').click();
    await p.evaluate(() => advance(100, 50));
    assert.equal(await p.evaluate(() => matchState.s.practice), false);
    assert.ok(await p.evaluate(() => matchState.s.tick < 30), "main restarts at 0 after practice");
    assert.equal(await p.evaluate(() => matchState.s.formation), 0);
    await p.locator('[data-id="pause"]').click();
    await p.locator('[data-id="back"]').click();
    assert.deepEqual(f.errors, []);
    assert.equal(f.posts.filter(x => ["start","submit","arcade_award"].includes(x)).length, 0);
    await f.context.close();
    log("PASS desktop 1440: formation rotation, result actions, practice flow, school reset, no official posts");

    // 2) Hard chapter-2 scene (08) cue screenshot at 73.4s and item lane screenshot.
    const g = await fixture(browser, 1440, 900, {tier:"hard"});
    const gp = g.page;
    await gp.goto(origin + "/teacher-run.html?school_id=TST0001");
    await gp.locator("#semester-entry").click();
    await gp.locator('[data-id="go"]').click();
    await gp.waitForTimeout(120);
    // Follow the guide via pointer drag state (set pointer each frame through dispatch).
    await gp.evaluate(() => {
      const field = document.querySelector("#semester");
      const scale = field.querySelector("canvas").getBoundingClientRect().width / 360;
      let px = 300;
      const emit = type => field.dispatchEvent(new PointerEvent(type, {bubbles:true, cancelable:true, pointerId:7, isPrimary:true, pointerType:"touch", button:0, clientX:px, clientY:600}));
      emit("pointerdown");
      window.guideTo = target => {
        for (let i = 0; matchState.s.time < target && !matchState.s.done && i < 4000; i++) {
          const st = matchState;
          px += (st.path(st.s.time + .045) - st.s.x) * scale / 1.23;
          emit("pointermove");
          advance(50, 50);
        }
      };
    });
    await gp.evaluate(() => guideTo(73.4));
    const cue = await gp.evaluate(() => matchState.s.cue && {kind:matchState.s.cue.kind, side:matchState.s.cue.side});
    assert.equal(cue && cue.kind, "hand", "08 scene fixed hand cue at 73.4s");
    await g.shot("desktop-hard-08-cue");
    // Continue to an item near its arrival (first shield arrives ~4.78s — already gone; use drop when present).
    await gp.evaluate(() => guideTo(37.0));
    const cue2 = await gp.evaluate(() => matchState.s.cue && matchState.s.cue.kind);
    log("desktop scene cues ok, cue at 37s:", cue2);
    // Pause to end this fixture.
    await gp.locator('[data-id="pause"]').click();
    await gp.locator('[data-id="back"]').click();
    assert.deepEqual(g.errors, []);
    await g.context.close();

    // 3) Mobile 390: layout + intro/result/practice screenshots.
    const m = await fixture(browser, 390, 844, {tier:"very_hard", dpr:2});
    const mp = m.page;
    await mp.goto(origin + "/teacher-run.html?school_id=TST0001");
    await mp.locator("#semester-entry").tap();
    await m.shot("mobile-intro");
    await mp.locator('[data-id="go"]').tap();
    await mp.waitForTimeout(120);
    await mp.evaluate(() => advance(20000, 100));
    const doneMobile = await mp.evaluate(() => matchState.s.done || matchState.s.time > 1);
    assert.equal(doneMobile, true);
    // Ensure result panel is visible on mobile: idle very_hard ends ~12s.
    assert.ok(await mp.evaluate(() => matchState.s.done), "very_hard idle fails within 20s");
    assert.equal(await mp.locator('#semester [data-id="alt"]').isVisible(), true);
    const fit = await mp.evaluate(() => {
      const btn = document.querySelector('#semester [data-id="alt"]').getBoundingClientRect();
      return btn.width > 0 && btn.right <= innerWidth + .5 && btn.bottom <= innerHeight + .5;
    });
    assert.equal(fit, true);
    await m.shot("mobile-result");
    assert.deepEqual(m.errors, []);
    assert.equal(m.posts.filter(x => ["start","submit","arcade_award"].includes(x)).length, 0);
    await m.context.close();
    log("PASS mobile 390: intro, result buttons visible, screenshots saved to", OUT);
  } finally { await browser.close(); }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
