/* Page adapter. The page owns the frame clock, gate, school picker and fullscreen toggle. */
(function (root) {
  "use strict";
  const engine = root.TeacherSemester, cast = root.TeacherCast;
  if (!engine || !cast || !root.TeacherSemesterScene) return;
  const directions = {ArrowLeft:[-1,0],KeyA:[-1,0],ArrowRight:[1,0],KeyD:[1,0],
    ArrowUp:[0,-1],KeyW:[0,-1],ArrowDown:[0,1],KeyS:[0,1]};
  const labels = ["쉬움","보통","어려움","매우 어려움","극한"];
  const format = n => n.toLocaleString("ko-KR");

  // The game clock owns the score and timing. Audio can fail, lag or be disabled.
  function soundtrack(music, state) {
    let track = null, ticket = 0, fallback = false, checkAt = 0;
    function legacy(active) {
      try { music(active, active ? state().phase.index : 0); } catch (_) {}
    }
    function stop(release = false) {
      ticket++; // Ignore delayed rejections, including pause/play races.
      if (track) {
        track.onerror = track.onplaying = null;
        try { track.pause(); } catch (_) {}
        if (release) {
          try { track.removeAttribute("src"); track.load(); } catch (_) {}
          track = null;
        }
      }
      legacy(false);
    }
    function align(tolerance) {
      const t = state().time;
      checkAt = t + 2;
      try {
        if (track.readyState >= 1 && Math.abs(track.currentTime - t) > tolerance)
          track.currentTime = t;
      } catch (_) {} // Metadata or a seekable range may still be unavailable.
    }
    function start() {
      if (fallback) { legacy(true); return; }
      const id = ++ticket;
      function failed() {
        if (id !== ticket) return;
        stop(true);
        fallback = true;
        if (!document.hidden) legacy(true);
      }
      try {
        if (!track) {
          track = new root.Audio();
          track.loop = false;
          track.volume = .55;
          track.src = "assets/audio/starlight-grieg-v1.mp3";
        }
        track.onerror = failed;
        track.onplaying = () => { if (id === ticket) align(.35); };
        if (track.error) { failed(); return; }
        align(0);
        track.play()?.catch(failed);
      } catch (_) { failed(); }
    }
    function update() {
      if (fallback) legacy(true);
      else if (track && state().time >= checkAt && !track.seeking && !track.paused) align(.65);
    }
    legacy(false); // The host may already have unlocked its audio context.
    return {start, stop, update};
  }

  function open({stage, gate, school, full, leave, music}) {
    const area = document.createElement("section");
    area.id = "semester";
    area.setAttribute("aria-label", "별빛교직");
    area.innerHTML = `
      <header class="term-top">
        <div class="term-career">
          <span><i data-id="player"></i> <b data-id="tier"></b></span>
          <strong><b data-id="age">24</b>세 <small> / 62세</small></strong>
          <div class="term-track"><i data-id="progress"></i></div>
        </div>
        <div class="term-points"><span>점수</span><strong data-id="points">0</strong></div>
        <div class="term-keys" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));width:clamp(116px,34vw,144px);max-width:100%;gap:4px">
          <button data-id="pause" style="min-width:0" type="button" aria-label="일시정지">Ⅱ</button>
          <button data-id="sound" style="min-width:0" type="button" aria-label="별빛교직 배경음악"></button>
          <button data-id="full" style="min-width:0" type="button" aria-label="전체화면">⛶</button>
        </div>
      </header>
      <div class="term-field" data-id="field">
        <div class="term-path" aria-hidden="true">게임 목표　·　62세 정년</div>
        <canvas tabindex="0" aria-label="별빛교직. 한 손가락으로 끌거나 방향키 또는 WASD로 흰 점을 움직이세요."></canvas>
        <div class="term-pad" aria-hidden="true">↔　여기서도 드래그</div>
      </div>
      <div class="term-info">
        <div class="term-life">
          <span data-id="lives"></span>
          <div class="term-track"><i data-id="bar"></i></div>
          <b data-id="hp"></b>
        </div>
        <div class="term-phase"><span data-id="chapter"></span><strong data-id="phase" role="status"></strong></div>
        <div class="term-skill"><b data-id="near"></b><span data-id="message"></span></div>
      </div>
      <div class="term-veil" data-id="veil" role="dialog" aria-labelledby="term-title">
        <div class="term-card">
          <canvas class="cast-art" data-id="portrait" width="600" height="200" aria-hidden="true"></canvas>
          <span data-id="tag"></span><h2 id="term-title"></h2>
          <div class="faculty" data-id="choose">
            <div class="faculty-grid" data-id="staff" role="group" aria-label="플레이할 초등교사 선택"></div>
            <div class="faculty-bio" aria-live="polite" aria-atomic="true">
              <strong data-id="post"></strong>
              <span data-id="reason"></span>
            </div>
          </div>
          <p data-id="desc"></p><div class="term-actions">
            <button data-id="go" type="button"></button>
            <button data-id="back" type="button">학교 선택</button>
            <button data-id="panelSound" style="flex:0 0 44px" type="button" aria-label="별빛교직 배경음악"></button>
          </div>
        </div>
      </div>`;
    const el = id => area.querySelector('[data-id="'+id+'"]');
    const field = el("field"), canvas = area.querySelector("canvas"), veil = el("veil");
    const view = root.TeacherSemesterScene(canvas, matchMedia("(prefers-reduced-motion: reduce)").matches);
    const elements = Object.fromEntries(Array.from(area.querySelectorAll("[data-id]"), n => [n.dataset.id,n]));
    const set = (id, text) => {
      const n = elements[id];
      if (n.textContent !== text) n.textContent = text;
    };
    const tier = school.difficulty, bestKey = "beagu.teacher.semester.v2." + tier;
    let formation = 0, practiceRange = null;
    let game = engine.create(tier, {formation}), status = "intro", last = null, accumulator = 0;
    let pointer = null, scale = 1, dpr = 0, painted = false, closed = false;
    const keys = new Set(), detach = [];
    const listen = (node, name, fn, opts) => {
      node.addEventListener(name, fn, opts);
      detach.push(() => node.removeEventListener(name, fn, opts));
    };
    const scoreMusic = soundtrack(music, () => game.s);
    // v20270101-gamefun: tiny synthesized sound-effects layer (WebAudio; no files, no timers).
    // Created only from a trusted user gesture and only while sound is on.
    let audioCtx = null;
    function ensureAudio(event) {
      if (audioCtx) {
        if (audioCtx.state === "suspended") { try { const p = audioCtx.resume(); if (p && p.catch) p.catch(() => {}); } catch (_) {} }
        return audioCtx;
      }
      if (event && event.isTrusted === false) return null;
      try {
        const Ctx = root.AudioContext || root.webkitAudioContext;
        if (!Ctx) return null;
        audioCtx = new Ctx();
        if (audioCtx.state === "suspended") { const p = audioCtx.resume(); if (p && p.catch) p.catch(() => {}); }
      } catch (_) { audioCtx = null; }
      return audioCtx;
    }
    function tone(freq, dur, type, vol, delay, slide) {
      if (!audioCtx || !sound || document.hidden) return;
      try {
        const t = audioCtx.currentTime + (delay || 0);
        const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
        osc.type = type || "sine";
        osc.frequency.setValueAtTime(freq, t);
        if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t + dur);
        gain.gain.setValueAtTime(.0001, t);
        gain.gain.exponentialRampToValueAtTime(vol || .04, t + .012);
        gain.gain.exponentialRampToValueAtTime(.0001, t + dur);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(t); osc.stop(t + dur + .03);
      } catch (_) {}
    }
    function chord(freqs, gap, dur, vol, type) {
      for (let i = 0; i < freqs.length; i++) tone(freqs[i], dur, type, vol, i * gap);
    }
    const heardFx = typeof WeakSet === "function" ? new WeakSet() : null;
    let prevPhase = null;
    function playFx(f) {
      switch (f.kind) {
        case "graze": tone(620 + Math.min(11, game.s.streak) * 46, .045, "sine", .035); break;
        case "bonus": chord([880, 1175, 1568], .06, .12, .05, "triangle"); break;
        case "shield": chord([659, 988], .07, .16, .05, "triangle"); break;
        case "pickup": {
          const name = f.text || "";
          if (name.indexOf("커피") === 0) chord([659, 880], .05, .1, .045, "sine");
          else if (name.indexOf("간식") === 0) chord([587, 784], .05, .1, .045, "sine");
          else if (name.indexOf("방학") === 0) chord([659, 880, 1175], .05, .14, .045, "triangle");
          else chord([523, 784], .06, .14, .045, "triangle");
          break;
        }
        case "block": tone(880, .12, "triangle", .055); tone(1320, .1, "sine", .035, .05); break;
        case "hit": tone(196, .16, "square", .05, 0, 82); break;
      }
    }
    function soundEvents() {
      const s = game.s, p = s.phase;
      if (s.fx && heardFx) for (const f of s.fx) { if (heardFx.has(f)) continue; heardFx.add(f); playFx(f); }
      if (!prevPhase) { prevPhase = {index: p.index, boss: p.boss, warning: p.warning, rest: p.rest}; return; }
      if (p.index !== prevPhase.index) chord([392, 523], .07, .16, .035, "sine");
      if (p.warning && !prevPhase.warning) { tone(392, .1, "square", .04); tone(294, .14, "square", .04, .13); }
      if (p.boss && !prevPhase.boss) chord([196, 233, 294], .08, .2, .05, "sawtooth");
      if (p.rest && !prevPhase.rest) chord([523, 659, 784], .07, .18, .045, "triangle");
      prevPhase = {index: p.index, boss: p.boss, warning: p.warning, rest: p.rest};
    }
    // Read the cabinet preference once. This mode's switches are session-only.
    let sound = document.getElementById("sound")?.getAttribute("aria-pressed") !== "false";
    try {
      const saved = localStorage.getItem("teacherRunSoundV2");
      if (saved !== null) sound = saved === "1";
    } catch (_) {}
    function paintSound() {
      for (const button of [el("sound"), el("panelSound")]) {
        button.setAttribute("aria-pressed", String(sound));
        button.title = sound ? "배경음악 끄기" : "배경음악 켜기";
        button.innerHTML = `<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 9h4l5-4v14l-5-4H3z"/><path d="${sound ? "M16 8q4 4 0 8M19 5q7 7 0 14" : "M16 9l6 6m0-6-6 6"}"/></svg>`;
      }
    }
    function toggleSound() {
      sound = !sound;
      paintSound();
      if (!sound) scoreMusic.stop();
      else if (status === "play" && !closed && !gate.hidden && !document.hidden) scoreMusic.start();
    }
    paintSound();
    listen(el("sound"), "click", (event) => { toggleSound(); if (sound) ensureAudio(event); });
    listen(el("panelSound"), "click", (event) => { toggleSound(); if (sound) ensureAudio(event); });
    function reset() {
      const id = pointer?.id;
      pointer = null; keys.clear(); accumulator = 0; last = null;
      if (id != null && area.hasPointerCapture?.(id)) area.releasePointerCapture(id);
    }
    function close() {
      if (closed) return;
      closed = true;
      scoreMusic.stop(true);
      if (audioCtx) { try { audioCtx.close(); } catch (_) {} audioCtx = null; }
      reset();
      for (const remove of detach) remove();
      resizeObserver?.disconnect();
      gateWatch.disconnect();
      if (document.fullscreenElement===stage || document.webkitFullscreenElement===stage ||
          stage.classList.contains("arcade-fullscreen-fallback")) full.click();
      area.remove();
      stage.classList.remove("term-open");
      document.documentElement.classList.remove("term-locked");
      root.ArcadePlayLock?.sync(false);
      leave();
    }
    function layout() {
      if (closed) return;
      const rect = field.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      dpr = devicePixelRatio || 1;
      scale = view.resize(rect.width,rect.height,dpr);
      field.classList.toggle("term-tall",rect.height-engine.H*scale>116);
      reset();
      painted = false;
    }
    const mainCard=veil.firstElementChild;
    const teachers=cast.teachers;
    let hero=teachers[0];
    const choices=teachers.map(person=>{
      const btn=document.createElement("button"),art=document.createElement("canvas");
      btn.type="button";
      art.width=art.height=144;
      art.setAttribute("aria-hidden","true");
      cast.paint(art.getContext("2d"),person.index,72,72,142,true);
      btn.style.setProperty("--person",cast.tints[person.index]);
      btn.append(art,document.createTextNode(person.n));
      el("staff").append(btn);
      listen(btn,"click",()=>choose(person));
      return btn;
    });
    function choose(person){
      if(status!=="intro")return;
      hero=person;
      for(let i=0;i<choices.length;i++)choices[i].setAttribute("aria-pressed",String(teachers[i]===hero));
      set("player",hero.n);
      set("post",hero.role);
      set("reason","“"+hero.goal+"”");
      el("choose").style.setProperty("--person",cast.tints[hero.index]);
      painted=false;
    }
    function panel(tag, title, desc, label) {
      area.classList.add("term-stopped");
      const icon=el("portrait"), c=icon.getContext("2d");
      icon.hidden=status!=="result";
      mainCard.classList.toggle("choosing",status==="intro");
      el("choose").hidden=status!=="intro";
      c.clearRect(0,0,600,200);
      if(status==="result"){
        cast.paint(c,hero.index,game.s.win?300:220,100,190,true);
        if(!game.s.win)cast.paint(c,game.s.phase.index,380,100,190,false);
      }
      set("tag",tag);
      area.querySelector("h2").textContent = title;
      set("desc",desc);
      set("go",label);
      for (const id of ["practice","alt"]) el(id)?.remove();
      const result = status === "result";
      const actions = el("go").parentElement, back = el("back");
      if (result && !game.s.practice) {
        if (practiceRange) {
          const practice = document.createElement("button");
          practice.type = "button"; practice.dataset.id = "practice"; practice.textContent = "이 고비 연습";
          practice.onclick = startPractice;
          actions.insertBefore(practice, back);
        }
        const alt = document.createElement("button");
        alt.type = "button"; alt.dataset.id = "alt"; alt.textContent = "다른 편성";
        alt.onclick = otherFormation;
        actions.insertBefore(alt, back);
      }
      veil.hidden = false;veil.scrollTop=0;
      el("pause").disabled = true;
      el("go").focus({preventScroll:true});
    }
    function pause() {
      if (status !== "play" || closed) return;
      status = "pause";
      reset(); scoreMusic.stop();
      panel(hero.n+" · "+game.s.age+"세", "잠시 멈춤",
        "드래그 · 방향키 · WASD\n스침 12회 · 한 번 방어\n커피는 체력과 속도, 간식은 체력 회복\n보호막은 한 번 방어, 방학은 5초 무적", "계속");
    }
    function beginRun() {
      reset(); status = "play"; painted = false;
      lastScore = -1; prevPhase = null;
      area.classList.remove("term-newbest");
      area.classList.remove("term-stopped");veil.hidden = true; el("pause").disabled = false;
      canvas.focus({preventScroll:true});
      if (sound) scoreMusic.start();
    }
    function start() {
      if (closed || status === "play" || gate.hidden || document.hidden) return;
      if (status === "result") {
        practiceRange = null;
        game = engine.create(tier, {formation});
      }
      beginRun();
    }
    function startPractice() {
      if (closed || status === "play" || gate.hidden || document.hidden || !practiceRange) return;
      game = engine.create(tier, {formation, practice:practiceRange});
      practiceRange = null;
      beginRun();
    }
    function otherFormation() {
      if (closed || status === "play" || gate.hidden || document.hidden) return;
      formation = (formation + 1) % (engine.FORMATIONS || 3);
      practiceRange = null;
      game = engine.create(tier, {formation});
      beginRun();
    }
    function finish() {
      if (status !== "play") return;
      status = "result";
      reset(); scoreMusic.stop();
      const s = game.s;
      if (s.win) chord([523, 659, 784, 1047], .09, .22, .05, "triangle");
      else if (!s.practice) chord([330, 262, 196], .1, .24, .045, "triangle");
      if (s.practice) {
        practiceRange = null;
        panel("별빛교직 연습 · "+labels[s.rank], "연습 종료",
          "방금 막힌 구간만 다시 해 봤어요\n연습에는 기록·보상이 없어요\n본판은 0초부터 다시 시작합니다", "본판 시작");
        return;
      }
      practiceRange = s.win ? null : (s.practiceRange || null);
      let record, newBest = false;
      try {
        const old = Number(localStorage.getItem(bestKey));
        const best = Number.isSafeInteger(old) && old >= 0 ? old : 0;
        if (s.score > best) { newBest = true; localStorage.setItem(bestKey, String(s.score)); }
        record = (newBest ? "새 최고점 " : "기기 최고 ") + format(Math.max(best,s.score)) + "점";
      } catch (_) { record = "이 기기에 저장할 수 없어요"; }
      const goal = [12000, 12500, 13000, 13500, 14000][s.rank];
      const goalLine = s.win ? "\n✦ 숙련자 도전선 " + format(goal) + "점 · " + (s.score >= goal ? "달성" : "미달") : "";
      const adviceLine = !s.win && s.advice ? "\n“" + s.advice + "”" : "";
      panel((s.win ? "정년 보너스 ×2" : s.age+"세 · "+Math.floor(s.time)+"초 생존")+"  /  "+labels[s.rank],
        s.win ? "62세 정년 달성!" : "오늘의 수업 끝",
        (s.win?hero.n+"\n“"+hero.last+"”":cast.chapters[s.phase.index].retry)+adviceLine+"\n"+
        format(s.score)+"점 · 획득 "+s.picked+"개 · 고비 "+s.cleared+"/5"+goalLine+"\n"+record+"\n공식 순위·보상 제외", "다시 하기");
      const descEl = el("desc");
      if (descEl) {
        const statLine = "스침 " + s.graze + "번 · 연속 스침 최고 " + (s.bestChain || 0) + (s.blocks ? " · 막기 " + s.blocks : "");
        descEl.textContent = descEl.textContent.replace("공식 순위·보상 제외", statLine + "\n공식 순위·보상 제외");
      }
      area.classList.toggle("term-newbest", newBest);
    }
    let lastPattern = -1, lineText = "", lineUntil = 0, lastScore = -1;
    function cueText(cue) {
      if (cue.kind === "hand") return "손 표시 반대쪽으로";
      if (cue.kind === "candidates") return "다음 손 표시를 봐요";
      if (cue.kind === "return") return "원래 흐름으로 복귀";
      if (cue.kind === "fork") return "열린 쪽으로 이동";
      return "조준 고정 · 옆으로";
    }
    function hud() {
      const s = game.s, p = s.phase;
      set("age",String(s.age));set("points",format(s.score));set("lives","♥".repeat(s.lives)||"♡");
      if (s.score !== lastScore) {
        if (lastScore >= 0) { const pe = el("points"); pe.classList.remove("is-pop"); void pe.offsetWidth; pe.classList.add("is-pop"); }
        lastScore = s.score;
      }
      set("hp",s.hp+" / "+s.maxHP);
      el("bar").style.width = (100*s.hp/s.maxHP)+"%";
      el("progress").style.width = (100*s.tick/engine.END)+"%";
      set("chapter","0"+(p.index+1)+"   "+p.title);
      const b=cast.chapters[p.index];
      area.dataset.pickups=String(s.picked);
      area.dataset.formation=String(formation);
      area.dataset.pattern=String(s.patternId);
      set("phase",(p.warning?"⚠ ":p.boss?"◆ ":p.rest?"✦ ":"")+p.name);
      area.dataset.phase = p.warning || p.boss ? "crisis" : p.rest ? "rest" : "run";
      set("near",s.vacation>0?"방학 "+Math.ceil(s.vacation/60)+"초":s.shield?(s.guardItem?"교권 보호막":"동료 도움"):"스침 "+s.streak+"/12");
      if (s.patternId !== lastPattern) {
        lastPattern = s.patternId;
        if (hero.patternLine && hero.patternLine.id === s.patternId) { lineText = hero.patternLine.text; lineUntil = s.tick + 195; }
      }
      const heroLine = lineText && s.tick < lineUntil ? lineText : "";
      set("message",p.warning?b.hint:heroLine || s.note || (p.rest?b.exit:s.coffee?"커피 · 속도 ↑ "+Math.ceil(s.coffee/60)+"초":s.vacation>0?"무적 · 새 스침 없음":s.cue?cueText(s.cue):s.drop?s.drop.name+(s.drop.far?" · 옆길":" · 가까운 길"):p.boss?b.hint:s.time<6?"흰 점을 화살표 사이로":s.form));
    }
    function move() {
      let dx=0,dy=0;
      for(const code of keys){dx+=directions[code][0];dy+=directions[code][1];}
      if (dx || dy) {
        const length = Math.hypot(dx,dy);
        dx=dx/length*5;dy=dy/length*5;
      } else if (pointer) {
        dx = pointer.x-game.s.x;dy = pointer.y-game.s.y;
      }
      game.step(dx,dy);
    }
    function frame(time) {
      if (closed) return;
      if (gate.hidden) {close();return;}
      if (devicePixelRatio !== dpr) layout();
      if (status === "play") {
        if (document.hidden || (last != null && time-last>500)) {pause();return;}
        accumulator += last == null ? 0 : Math.max(0,Math.min(time-last,100))*engine.HZ;
        last = time;
        while (accumulator >= 1000 && !game.s.done) {move();accumulator-=1000;}
        soundEvents();
        if (game.s.done) finish();
        else if (sound) scoreMusic.update();
      } else if (painted) return;
      view.draw(game,hero);
      hud(); painted=true;
    }

    stage.classList.add("term-open");
    stage.append(area);
    document.documentElement.classList.add("term-locked");
    root.ArcadePlayLock?.sync(true);
    set("tier",labels[game.s.rank]);
    const gateWatch = new MutationObserver(() => {if (gate.hidden) close();});
    gateWatch.observe(gate,{attributes:true,attributeFilter:["hidden"]});
    const resizeObserver = root.ResizeObserver ? new ResizeObserver(layout) : null;
    resizeObserver?.observe(field);
    listen(root,"resize",layout);
    if (root.visualViewport) listen(root.visualViewport,"resize",layout);
    choose(hero);
    listen(el("go"),"click",(event)=>{ ensureAudio(event); start(); });
    listen(el("pause"),"click",pause);
    listen(el("back"),"click",close);
    listen(el("full"),"click",()=>full.click());
    const fullWatch = new MutationObserver(()=>{
      const on = full.getAttribute("aria-pressed")==="true";
      el("full").setAttribute("aria-pressed",String(on));
      el("full").setAttribute("aria-label",on?"전체화면 종료":"전체화면");
    });
    fullWatch.observe(full,{attributes:true,attributeFilter:["aria-pressed"]});
    detach.push(()=>fullWatch.disconnect());
    listen(root,"blur",pause);
    listen(root,"pagehide",pause);
    listen(root,"pageshow",()=>{if(!closed)root.ArcadePlayLock?.sync(true);});
    listen(document,"visibilitychange",()=>{if(document.hidden)pause();});
    listen(root,"keydown",e=>{
      if(e.isComposing || e.altKey || e.ctrlKey || e.metaKey)return;
      if(e.code==="Tab"){
        const focus = (status==="play" ? [canvas,el("pause"),el("sound"),el("full")] : [...(status==="intro"?choices:[]),el("go"),el("practice"),el("alt"),el("back"),el("panelSound")].filter(Boolean));
        const n = focus.indexOf(document.activeElement);
        e.preventDefault();
        focus[(n+(e.shiftKey?-1:1)+focus.length)%focus.length].focus({preventScroll:true});
      }else if(e.code==="Escape"){
        if (document.fullscreenElement || document.webkitFullscreenElement || stage.classList.contains("arcade-fullscreen-fallback"))return;
        e.preventDefault();
        if (!e.repeat && status==="play")pause();
      }else if(status==="play" && Object.hasOwn(directions,e.code)){
        e.preventDefault();keys.add(e.code);
      }
    });
    listen(root,"keyup",e=>keys.delete(e.code));
    listen(area,"pointerdown",e=>{
      if(status!=="play"||pointer||e.button!==0||!e.isPrimary||e.target.closest("button"))return;
      e.preventDefault();
      pointer={id:e.pointerId,clientX:e.clientX,clientY:e.clientY,x:game.s.x,y:game.s.y};
      try{area.setPointerCapture(e.pointerId);}catch(_){/* window listeners also handle capture loss */}
    });
    listen(root,"pointermove",e=>{
      if(e.pointerId!==pointer?.id || status!=="play")return;
      if (e.cancelable)e.preventDefault();
      const factor = 1.23/scale;
      pointer.x=Math.max(12,Math.min(engine.W-12,pointer.x+(e.clientX-pointer.clientX)*factor));
      pointer.y=Math.max(78,Math.min(engine.H-18,pointer.y+(e.clientY-pointer.clientY)*factor));
      pointer.clientX=e.clientX;pointer.clientY=e.clientY;
    },{passive:false});
    const release = e=>{if(e.pointerId===pointer?.id)pointer=null;};
    for(const name of ["pointerup","pointercancel","lostpointercapture"])listen(root,name,release);
    listen(area,"contextmenu",e=>e.preventDefault());
    layout();
    panel("별빛교직 · "+labels[game.s.rank]+" · 편성 "+["가","나","다"][formation]+" · 24세 → 62세 정년","초등교사 선택",
      "드래그 · 방향키 · WASD로 흰 점 이동\n＋ 표시는 다가가서 획득\n기기 최고점만 저장 · 공식 순위·보상 제외","혼자 하기");
    return {frame,close};
  }
  root.TeacherSemesterUI = {open};
})(globalThis);
