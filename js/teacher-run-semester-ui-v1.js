/* Page adapter. The page owns the frame clock, gate, school picker and fullscreen toggle. */
(function (root) {
  "use strict";
  const engine = root.TeacherSemester, cast = root.TeacherCast;
  if (!engine || !cast || !root.TeacherSemesterScene) return;
  const directions = {ArrowLeft:[-1,0],KeyA:[-1,0],ArrowRight:[1,0],KeyD:[1,0],
    ArrowUp:[0,-1],KeyW:[0,-1],ArrowDown:[0,1],KeyS:[0,1]};
  const labels = ["쉬움","보통","어려움","매우 어려움","극한"];
  const format = n => n.toLocaleString("ko-KR");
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
        <div class="term-keys">
          <button data-id="pause" type="button" aria-label="일시정지">Ⅱ</button>
          <button data-id="full" type="button" aria-label="전체화면">⛶</button>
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
          </div>
          <button type="button" id="cast-link" data-id="book">교사와 고비 도감</button>
        </div>
        <div class="term-card term-catalog" data-id="catalog" hidden>
          <div class="cast-heading">
            <canvas class="cast-portrait" data-id="art" width="240" height="240" aria-hidden="true"></canvas>
            <div><span data-id="number"></span><h2 id="cast-title" aria-live="polite"></h2><span data-id="role"></span></div>
          </div>
          <div class="cast-text" data-id="reader" tabindex="0" role="region" aria-label="교사와 고비 소개">
            <p data-id="tale"></p>
            <div class="cast-facts">
              <p data-id="hobby"></p>
              <p data-id="like"></p>
            </div>
          </div>
          <div class="term-actions">
            <button data-id="prev" type="button" aria-label="이전 카드">‹</button>
            <button data-id="return" type="button">돌아가기</button>
            <button data-id="next" type="button" aria-label="다음 카드">›</button>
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
    let game = engine.create(tier), status = "intro", last = null, accumulator = 0;
    let pointer = null, scale = 1, dpr = 0, painted = false, closed = false;
    const keys = new Set(), detach = [];
    const listen = (node, name, fn, opts) => {
      node.addEventListener(name, fn, opts);
      detach.push(() => node.removeEventListener(name, fn, opts));
    };
    function reset() {
      const id = pointer?.id;
      pointer = null; keys.clear(); accumulator = 0; last = null;
      if (id != null && area.hasPointerCapture?.(id)) area.releasePointerCapture(id);
    }
    function close() {
      if (closed) return;
      closed = true;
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
      music(false,0);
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
    let hero=teachers[0],page=0;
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
      if(status!=="intro"||!el("catalog").hidden)return;
      hero=person;
      for(let i=0;i<choices.length;i++)choices[i].setAttribute("aria-pressed",String(teachers[i]===hero));
      set("player",hero.n);
      set("post",hero.role);
      set("reason","“"+hero.goal+"”");
      el("choose").style.setProperty("--person",cast.tints[hero.index]);
      painted=false;
    }
    function showPage(index){
      const count=cast.book.length;
      page=(index+count)%count;
      const b=cast.book[page],c=el("art").getContext("2d");
      c.clearRect(0,0,240,240);
      cast.paint(c,b.index,120,120,233,b.human);
      el("catalog").style.setProperty("--ink",cast.tints[b.index]);
      set("number",(b.human?"초등교사":"고비")+" · "+(page+1)+"/"+count);
      area.querySelector("#cast-title").textContent=b.n;
      set("role",b.role);
      set("tale",b.card);
      set("hobby",b.human?"취미: "+b.hobby:"움직임: "+b.move);
      set("like",b.human?"좋아하는 것: "+b.like:b.hint);
      el("reader").scrollTop=0;veil.scrollTop=0;
    }
    function catalog(on){
      mainCard.hidden=on;
      el("catalog").hidden=!on;
      veil.setAttribute("aria-labelledby",on?"cast-title":"term-title");
      if(on){
        const p=game.s.phase;
        showPage(status==="intro"||status==="result"?cast.book.indexOf(hero):p.index*2+(p.warning||p.boss?2:1));
      }
      el(on?"return":"book").focus({preventScroll:true});
      veil.scrollTop=0;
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
      veil.hidden = false;veil.scrollTop=0;
      el("pause").disabled = true;
      el("go").focus({preventScroll:true});
    }
    function pause() {
      if (status !== "play" || closed) return;
      status = "pause";
      reset(); music(false,0);
      panel(hero.n+" · "+game.s.age+"세", "잠시 멈춤",
        "드래그 · 방향키 · WASD\n흰 점이 닿으면 체력이 줄어요.\n스침 12회로 한 번 막아요.", "계속");
    }
    function start() {
      if (!el("catalog").hidden || closed || status === "play" || gate.hidden || document.hidden) return;
      if (status === "result") game = engine.create(tier);
      reset(); status = "play"; painted = false;
      area.classList.remove("term-stopped");veil.hidden = true; el("pause").disabled = false;
      canvas.focus({preventScroll:true});
      music(true,game.s.phase.index);
    }
    function finish() {
      if (status !== "play") return;
      status = "result";
      reset(); music(false,0);
      const s = game.s;
      let record;
      try {
        const old = Number(localStorage.getItem(bestKey));
        const best = Number.isSafeInteger(old) && old >= 0 ? old : 0;
        if (s.score > best) localStorage.setItem(bestKey, String(s.score));
        record = (s.score > best ? "새 최고점 " : "기기 최고 ") + format(Math.max(best,s.score)) + "점";
      } catch (_) { record = "이 기기에 저장할 수 없어요"; }
      panel((s.win ? "정년 보너스 ×2" : s.age+"세 · "+Math.floor(s.time)+"초 생존")+"  /  "+labels[s.rank],
        s.win ? "62세 정년 달성!" : "오늘의 수업 끝",
        (s.win?hero.n+"\n“"+hero.last+"”":cast.chapters[s.phase.index].retry)+"\n"+
        format(s.score)+"점 · 스침 "+s.graze+"회 · 고비 "+s.cleared+"/5\n"+record+"\n공식 순위·보상 제외", "다시 하기");
    }
    function hud() {
      const s = game.s, p = s.phase;
      set("age",String(s.age));set("points",format(s.score));set("lives","♥".repeat(s.lives)||"♡");
      set("hp",s.hp+" / "+s.maxHP);
      el("bar").style.width = (100*s.hp/s.maxHP)+"%";
      el("progress").style.width = (100*s.tick/engine.END)+"%";
      set("chapter","0"+(p.index+1)+"   "+p.title);
      const b=cast.chapters[p.index];
      set("phase",(p.warning?"⚠ ":p.boss?"◆ ":p.rest?"✦ ":"")+p.name);
      area.dataset.phase = p.warning || p.boss ? "crisis" : p.rest ? "rest" : "run";
      set("near",s.shield?"동료 도움":"스침 "+s.streak+"/12");
      set("message",p.warning?b.hint:p.rest && p.end-s.time<=2.5?b.exit:s.note || (p.boss?b.hint:s.time<9?"흰 점을 화살표 사이로":s.shield?"한 번 막아 줘요":"스치면 동료 도움 충전"));
    }
    function move() {
      let dx=0,dy=0;
      for(const code of keys){dx+=directions[code][0];dy+=directions[code][1];}
      if (dx || dy) {
        const length = Math.hypot(dx,dy);
        dx=dx/length*4;dy=dy/length*4;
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
        if (game.s.done) finish();
        else music(true,game.s.phase.index);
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
    listen(el("book"),"click",()=>catalog(true));
    listen(el("return"),"click",()=>catalog(false));
    listen(el("prev"),"click",()=>showPage(page-1));
    listen(el("next"),"click",()=>showPage(page+1));
    listen(el("go"),"click",start);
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
        const focus = (status==="play" ? [canvas,el("pause"),el("full")] : el("catalog").hidden ? [...(status==="intro"?choices:[]),el("go"),el("back"),el("book")] : [el("reader"),el("prev"),el("return"),el("next")]);
        const n = focus.indexOf(document.activeElement);
        e.preventDefault();
        focus[(n+(e.shiftKey?-1:1)+focus.length)%focus.length].focus({preventScroll:true});
      }else if(!el("catalog").hidden && (e.code==="ArrowLeft"||e.code==="ArrowRight")){
        e.preventDefault();if(!e.repeat)showPage(page+(e.code==="ArrowRight"?1:-1));
      }else if(e.code==="Escape"){
        if (!el("catalog").hidden){e.preventDefault();catalog(false);return;}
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
    panel("별빛교직 · 24세 임용 → 62세 정년","초등교사 선택",
      "흰 점 이동 · 드래그 / 방향키 / WASD\n기기 최고점만 저장 · 공식 순위·보상 제외","혼자 하기");
    return {frame,close};
  }
  root.TeacherSemesterUI = {open};
})(globalThis);
