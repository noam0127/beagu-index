/* 별빛교직. Pure, local, fixed-step simulation. One logical field on every display. */
(function (root) {
  "use strict";
  const W = 360, H = 450, HOME = 382, HZ = 60, END = 190 * HZ, LIMIT = 210;
  const levels = ["easy", "normal", "hard", "very_hard", "extreme"];
  if(!root.TeacherCast) return;
  const bounds = [0,30,80,130,180,190];
  const chapters = root.TeacherCast.chapters.map((c,i)=>[bounds[i],bounds[i+1],c.title,c.pattern,c.name]);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  // Relative segment, including the case where both objects cross in a single step.
  function distance(ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const u = clamp(-(ax * dx + ay * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(ax + dx * u, ay + dy * u);
  }
  function phase(t) {
    let index = 0;
    while (index < 4 && t >= chapters[index][1]) index++;
    const [start, end, title, pattern, crisis] = chapters[index];
    const left = end - t;
    const rest = index < 4 && (left <= 2.5 || (end - start === 50 && t - start >= 20 && t - start < 22));
    const warning = !rest && ((left <= 12 && left > 10) || (index === 4 && t < 181.5));
    const boss = !rest && !warning && left <= 10;
    return {index, title, start, end, rest, warning, boss,
      name: rest ? "쉬는 시간" : warning ? "곧 " + crisis : boss ? crisis : pattern};
  }
  function create(tier) {
    const rank = levels.indexOf(tier);
    if (rank < 0) throw new RangeError("Unknown school difficulty");
    const hp = [150, 125, 100, 90, 78][rank];
    const s = {
      tick: 0, time: 0, age: 24, score: 0, base: 0, phase: phase(0), tier, rank,
      x: 180, y: HOME, hp, maxHP: hp, lives: [3, 2, 2, 1, 1][rank],
      hits: 0, graze: 0, streak: 0, shield: 0, inv: 0, waves: 0, cleared: 0,
      done: false, win: false, shots: [], sparks: [], note: "", noteUntil: 0
    };
    let next = 60;
    // A moving corridor. |dx/dt| < 115 units/s at every tier, movement allows 224.
    // At HOME every projectile is outside the same gap even where waves overlap.
    const path = t => 180 + (65 + rank * 6) * Math.sin(t * .87)
      + (10 + rank * 2) * Math.sin(t * 2.01);
    const note = (label, duration = 70) => { s.note = label; s.noteUntil = s.tick + duration; };
    function spark(x, y, kind) {
      if (s.sparks.length < 32) s.sparks.push({x, y, kind, start: s.tick});
    }
    function position(b) {
      const a = (s.tick - b.start) / HZ;
      const y = b.origin + b.v * a;
      const center = path(s.time + (HOME - y) / b.v);
      const twist = b.angle + a * (b.type === 2 ? 2.8 : 1.55);
      let offset;
      switch (b.type) {
        case 0: offset = b.i * 26 + 8 * (1 + Math.cos(twist)); break; // ruled paper
        case 1: offset = b.i * 22 + 15 * (1 + Math.sin(twist)); break; // check marks
        case 2: offset = 27 + b.band * 72 + 27 * Math.cos(twist); break;
        case 3: offset = b.i * (14 + Math.min(19, a * 7)) + 8 * (1 + Math.sin(twist)); break;
        default: offset = 32 + b.band * 80 + 32 * Math.cos(twist);
      }
      let pulse = b.type === 2 || b.type === 4 ? 29 * Math.sin(twist) : 0;
      // Each puppet has a distinct geometry. Only outward displacements
      // are permitted. Compute the common opening at the displaced y.
      if (b.boss) {
        const q=b.i, phi = b.angle + a*1.9;
        switch(b.type){
          case 0: // paper wings, hinged at the inside edge
            offset=q*(18+6*Math.cos(a*2.2))+4*(1+Math.sin(phi));
            pulse=-q*(5+4*Math.sin(a*2.2)); break;
          case 1: // ripples from both sides of the bell
            offset=20*q+10*(1+Math.sin(phi));
            pulse=19*Math.sin(q*.72-a*2.4+b.side*.9); break;
          case 2: // paired spiral coils, drawn from a conch
            offset=b.band*75+34+(22+q)*Math.cos(phi);
            pulse=(22+q)*Math.sin(phi); break;
          case 3: // a row of forked road signs
            offset=21*q+8*(1+Math.cos(a*2.6+b.side));
            pulse=-17*Math.abs((q%6)-3); break;
          case 4: // two clock fans swing in opposite directions
            offset=24*q*(.84+.16*Math.cos(a*2.8));
            pulse=5*q*Math.sin(a*2.8+b.side*1.6); break;
        }
      }
      b.y = y + pulse;
      // Use the actual vertical coordinate to keep the safe lane continuous through rosettes.
      b.x = (pulse ? path(s.time + (HOME - b.y) / b.v) : center) + b.side * (b.gap + offset);
    }
    function wave() {
      const p = s.phase, waveId = s.waves++;
      const type = p.index;
      const v = 101 + 15 * rank + 9 * p.index + (p.boss ? 20 : 0);
      const ring = type === 2 || (type === 4 && !p.boss);
      const count = ring ? 7 + rank : 8 + rank;
      const gap = 42 - rank * 3 - (p.boss ? 5 : 0) - p.index;
      for (const side of [-1, 1]) {
        for (let i = 0; i < count; i++) {
          if (s.shots.length >= LIMIT) return;
          const band = ring && i >= Math.ceil(count * .62) ? 1 : 0;
          const angle = ring ? i * Math.PI * 2 / (band ? count - Math.ceil(count * .62) : Math.ceil(count * .62))
             + waveId * .72 : i * .84 + waveId * .92 + side * .4;
          const origin = p.boss ? (type===4?-62:type===2?-38:-24) : ring ? -37 - band * 31 : -9 - (type === 1 ? i * 9 : type === 3 ? Math.abs(i - 4) * 12 : Math.sin(angle) * 11 + 11);
          const b = {side, i, type, boss:p.boss, band, angle, origin, start: s.tick, v, gap, r: ring ? 5 : 5.5, near: false};
          position(b);
          s.shots.push(b);
        }
      }
    }
    function hit(b) {
      s.streak = 0;
      s.inv = 82;
      if (s.shield) {
        s.shield = 0;
        spark(s.x, s.y, "guard");
        note("동료의 응원 · 방어!");
        return;
      }
      s.hits++;
      s.hp = Math.max(0, s.hp - [21, 23, 24, 26, 28][rank]);
      spark(b.x, b.y, "hit");
      note("피격 · 잠시 무적");
      if (s.hp === 0) {
        if (--s.lives <= 0) s.done = true;
        else { s.hp = s.maxHP; s.inv = 136; note("다시 교실로 · 체력 충전"); }
      }
    }
    function step(dx = 0, dy = 0) {
      if (s.done) return;
      const oldX = s.x, oldY = s.y, previous = s.phase;
      const speed = 224 / HZ, k = Math.min(1, speed / (Math.hypot(dx, dy) || 1));
      s.x = clamp(s.x + dx * k, 12, W - 12);
      s.y = clamp(s.y + dy * k, 78, H - 18);
      s.tick++;
      s.time = s.tick / HZ;
      s.age = 24 + Math.floor(s.time / 5);
      s.phase = phase(s.time);
      s.inv = Math.max(0, s.inv - 1);
      if (s.tick % 6 === 0) s.base += 2;
      // Retirement is reached at the end boundary, before any new contact.
      if (s.tick === END) {
        s.cleared++;
        s.base += 350;
        s.score = s.base * 2;
        s.done = s.win = true;
        return;
      }
      if (s.phase.rest && !previous.rest) {
        s.shots.length = 0;
        const healed = Math.min(s.maxHP - s.hp, 14);
        s.hp += healed;
        if (previous.boss) { s.cleared++; s.base += 350; }
        note(healed ? "교무실 휴식 · 체력 +" + healed : "교무실 휴식 · 체력 가득", 105);
      }
      if (s.phase.warning && !previous.warning) {
        s.shots.length = 0;
        next = s.tick + (s.phase.index === 4 ? 90 : 120);
      }
      if (!s.phase.rest && !s.phase.warning && s.tick >= next) {
        wave();
        next = s.tick + (s.tick < 540 ? 106 : Math.max(30, 85 - rank * 7 - s.phase.index * 3 - (s.phase.boss ? 15 : 0)));
      }
      for (let i = s.shots.length - 1; i >= 0 && !s.done; i--) {
        const b = s.shots[i], x = b.x, y = b.y;
        position(b);
        const d = distance(x - oldX, y - oldY, b.x - s.x, b.y - s.y);
        const contact = d <= b.r + 3;
        // Credit a pass only after the dot has cleared the hazard. A collision
        // on the way in must never earn its own shield or graze award.
        if (contact && !s.inv) hit(b);
        if (s.inv) b.pending = false;
        if (!contact && !s.inv && !b.near && d <= b.r + 16) b.pending = true;
        if (b.pending && d > b.r + 16) {
          b.pending = false;
          b.near = true;
          s.graze++;
          s.base += 12;
          spark(b.x, b.y, "graze");
          if (++s.streak >= 12) {
            s.streak = 0;
            if (!s.shield) { s.shield = 1; note("스침 12회 · 보호막 획득"); }
            else { s.base += 120; note("연속 회피 · 120점"); }
          }
        }
        if (contact || b.y > H + 45) s.shots.splice(i, 1);
      }
      while (s.sparks.length && s.tick - s.sparks[0].start > 28) s.sparks.shift();
      s.score = s.base;
      if (s.tick >= s.noteUntil) s.note = "";
    }
    return {s, step, path};
  }
  root.TeacherSemester = Object.freeze({create, distance, phase, levels: Object.freeze(levels),
    W, H, HOME, HZ, END, LIMIT});
})(globalThis);
