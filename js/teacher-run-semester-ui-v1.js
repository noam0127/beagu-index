/* Page adapter. The page owns the frame clock, gate, school picker and fullscreen toggle. */
(function (root) {
  "use strict";
  const engine = root.TeacherSemester, cast = root.TeacherCast;
  if (!engine || !cast || !root.TeacherSemesterScene) return;
  const directions = {ArrowLeft:[-1,0],KeyA:[-1,0],ArrowRight:[1,0],KeyD:[1,0],
    ArrowUp:[0,-1],KeyW:[0,-1],ArrowDown:[0,1],KeyS:[0,1]};
  const labels = ["EASY","NORMAL","HARD","VERY HARD","EXTREME"];
  const format = n => n.toLocaleString("ko-KR");
  function open({stage, gate, school, full, leave, music}) {
    const area = document.createElement("section");
    area.id = "semester";
    area.setAttribute("aria-label", "별빛교직");
    area.innerHTML = `
      <header class="term-top">
        <div class="term-career">
          <span>별빛교직 <b data-id="tier"></b></span>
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
        <div class="term-path" aria-hidden="true">24세 임용　✦　학교생활　✦　62세 정년</div>
        <canvas tabindex="0" aria-label="별빛교직. 한 손가락으로 끌거나 방향키 또는 WASD로 흰 점을 움직이세요."></canvas>
        <div class="term-pad" aria-hidden="true">↔　여기서도 끌어 보세요</div>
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
          <p data-id="desc"></p><div class="term-actions">
            <button data-id="go" type="button"></button>
            <button data-id="back" type="button">학교 선택으로</button>
          </div>
          <button type="button" id="cast-link" data-id="book">인물 도감</button>
        </div>
        <div class="term-card term-catalog" data-id="catalog" hidden>
          <div class="cast-heading">
            <canvas class="cast-portrait" data-id="art" width="240" height="240" aria-hidden="true"></canvas>
            <div><span data-id="number"></span><h2 id="cast-title" aria-live="polite"></h2><span data-id="role"></span></div>
          </div>
          <div class="cast-text" data-id="reader" tabindex="0" role="region" aria-label="인물 소개">
            <p data-id="tale"></p>
            <div class="cast-facts">
              <p data-id="hobby"></p>
              <p data-id="like"></p>
            </div>
          </div>
          <div class="term-actions">
            <button data-id="prev" type="button" aria-label="이전 인물">‹</button>
            <button data-id="return" type="button">돌아가기</button>
            <button data-id="next" type="button" aria-label="다음 인물">›</button>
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
    let page=0;
    function showPage(index){
      const count=cast.book.length;
      page=(index+count)%count;
      const b=cast.book[page],c=el("art").getContext("2d");
      c.clearRect(0,0,240,240);
      cast.paint(c,b.index,120,120,233,b.human);
      el("catalog").style.setProperty("--ink",cast.tints[b.index]);
      set("number","별빛교직   /   "+String(page+1).padStart(2,"0")+"  ·  "+count);
      area.querySelector("#cast-title").textContent=b.n;
      set("role",b.human?b.role:b.role+"  ·  "+b.move);
      set("tale",b.card);
      set("hobby","취미: "+b.hobby);
      set("like","좋아하는 것: "+b.like);
      el("reader").scrollTop=0;veil.scrollTop=0;
    }
    function catalog(on){
      mainCard.hidden=on;
      el("catalog").hidden=!on;
      veil.setAttribute("aria-labelledby",on?"cast-title":"term-title");
      if(on){
        const p=game.s.phase;
        showPage(status==="intro"?0:p.index*2+(p.warning||p.boss?2:1));
      }
      el(on?"return":"book").focus({preventScroll:true});
      veil.scrollTop=0;
    }
    function panel(tag, title, desc, label) {
      area.classList.add("term-stopped");
      const icon=el("portrait"), c=icon.getContext("2d");
      icon.hidden=status==="pause";
      c.clearRect(0,0,600,200);
      if(status==="intro"){
        cast.paint(c,0,130,104,142,false);
        cast.paint(c,5,300,102,213,true);
        cast.paint(c,4,470,104,142,false);
      }else{
        cast.paint(c,5,220,100,190,true);
        cast.paint(c,game.s.phase.index,380,100,190,game.s.win);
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
      panel("별빛교직 · "+game.s.age+"세", "잠시 멈춤",
        "화면을 끌거나 방향키로 움직여요.\n작은 흰 점만 닿지 않으면 안전해요.", "계속 달리기");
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
        (s.win?"시계  “"+cast.book[10].exit+"”\n해봄  “"+cast.book[9].exit+"”\n복도 끝에서 종이 울렸다. 이번엔 여울도 들었다.\n여울  “"+cast.book[0].exit+"”\n":cast.chapters[s.phase.index].retry+"\n")+format(s.score)+"점 · 스침 "+s.graze+"회 · 위기 "+s.cleared+"/5\n"+record+"\n개인전 · 공식 순위와 보상 제외", "다시 달리기");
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
      set("near",s.shield?"◇ 보호막 ON":"스침 "+s.streak+"/12");
      set("message",p.warning?b.hint:p.rest && p.end-s.time<=2.5?b.exit:s.note || (p.boss?b.hint:s.time<9?"흰 점을 화살표 사이로":s.shield?"다음 피격 1회 방어":"바짝 피하면 보호막 충전"));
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
      view.draw(game);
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
        const focus = (status==="play" ? [canvas,el("pause"),el("full")] : el("catalog").hidden ? [el("go"),el("back"),el("book")] : [el("reader"),el("prev"),el("return"),el("next")]);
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
    panel("TEACHER RUN    /    "+labels[game.s.rank],"별빛교직",
      "첫 출근 날, 여울이 보리차를 한 잔 따랐다.\n“"+cast.book[0].enter+"”\n한 손가락 또는 방향키·WASD로 흰 점을 움직여\n탄막을 피해 62세까지 달려요.\n개인전 · 공식 순위와 보상 제외","혼자 하기");
    return {frame,close};
  }
  root.TeacherSemesterUI = {open};
})(globalThis);
