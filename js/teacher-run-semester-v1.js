/* 별빛교직. Pure, local, fixed-step simulation. One logical field on every display.
 * Five school difficulties, three deterministic formations and 20 staff-life patterns. */
(function (root) {
  "use strict";
  const W = 360, H = 450, HOME = 382, HZ = 60, END = 190 * HZ, LIMIT = 210;
  const levels = ["easy", "normal", "hard", "very_hard", "extreme"];
  if (!root.TeacherCast) return;
  const bounds = [0, 30, 80, 130, 180, 190];
  const chapters = root.TeacherCast.chapters.map((c, i) => [bounds[i], bounds[i + 1], c.title, c.pattern, c.name]);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  // Relative segment, including the case where both objects cross in a single step.
  function distance(ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const u = clamp(-(ax * dx + ay * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(ax + dx * u, ay + dy * u);
  }
  function phase(t, rank = 0) {
    let index = 0;
    while (index < 4 && t >= chapters[index][1]) index++;
    const [start, end, title, pattern, crisis] = chapters[index];
    const left = end - t;
    const rest = index < 4 && (left <= 2.5 || (end - start === 50 && t - start >= 20 && t - start < 22));
    const warning = !rest && ((left <= 12 + (4 - rank) * .16 && left > 10 && index < 4) || (index === 4 && t < 181.5));
    const boss = !rest && !warning && left <= 10;
    return {index, title, start, end, rest, warning, boss,
      name: rest ? "쉬는 시간" : warning ? "곧 " + crisis : boss ? crisis : pattern};
  }
  // Each row is a rhythm, not a damage multiplier. Chapters rotate the lead
  // shape; the boss alternates its signature with a rank-specific counterline.
  const routes = [
    [[0,0,1],[1,1,0],[2,2,1],[3,0,3],[4,1]],
    [[1,0,1,3],[3,1,0],[2,3,2,0],[1,3,4],[4,3]],
    [[2,0,3,1],[1,5,2],[5,2,4,1],[3,5,0,2],[4,2,0]],
    [[3,1,5,0],[2,5,3,1],[4,2,5,0],[5,4,3,2],[4,5,1]],
    [[4,5,2,0,3],[5,1,4,3,2],[3,2,4,5,1],[2,4,0,5,3],[4,3,5,2]]
  ];
  const forms = ["공문 물결","회의 자료 부채","전화벨 고리","깃발 교차","시계 회전","결재선 조준"];
  const origin = [-34, -9, -38, -15, -78, -54];
  // Local counterparts of teacher-run-4-rules. No score or account effects.
  const goods = [
    {id:"shield",name:"교권 보호막"}, {id:"coffee",name:"따뜻한 커피"},
    {id:"snack",name:"동료의 간식"}, {id:"vacation",name:"방학"}
  ];
  // 20 staff-life patterns: a variation (A/B/C) in each of the five chapters and
  // one representative crisis per chapter. Local & deterministic, no account data.
  const PATTERNS = [null,
    {id:1,kind:"A",name:"사라진 인수인계서",rule:"빈칸을 지키고 두 번째 줄 뒤에 이동",advice:"빈칸을 지키고 두 번째 줄 뒤 옆 칸으로 가세요."},
    {id:2,kind:"B",name:"희망 학년 조사",rule:"배정 도장이 없는 쪽으로 이동",advice:"배정 도장이 없는 쪽으로 움직이세요."},
    {id:3,kind:"C",name:"작년에도 하셨죠",rule:"첫 줄을 넘긴 자리에서 한 박자 더 대기",advice:"첫 줄을 넘긴 자리에서 한 박자 더 기다리세요."},
    {id:4,kind:"고비",name:"밀린 공문",rule:"마지막 봉투가 지나면 옆으로",advice:"마지막 봉투가 지난 뒤 옆 칸으로 가세요."},
    {id:5,kind:"A",name:"회의자료 방금 공유",rule:"부채 끝을 쫓지 말고 안쪽으로",advice:"부채 끝을 쫓지 말고 안쪽으로 가세요."},
    {id:6,kind:"B",name:"이견 없으시죠",rule:"정지 표식이 풀린 쪽을 확인한 뒤 이동",advice:"정지 표식이 풀린 쪽을 확인한 뒤 움직이세요."},
    {id:7,kind:"C",name:"회의록은 누가",rule:"펜촉을 유도한 뒤 반대쪽으로 이동",advice:"펜촉을 유도한 뒤 반대쪽으로 움직이세요."},
    {id:8,kind:"고비",name:"추가 안건",rule:"마지막 손 표시를 보고 건너기",advice:"마지막 손 표시를 보고 건너가세요."},
    {id:9,kind:"A",name:"통화 중 대기",rule:"첫 틈을 지나고 다음 고리는 기다리기",advice:"첫 틈을 지나고 다음 고리는 기다리세요."},
    {id:10,kind:"B",name:"상담 시간 변경",rule:"취소선 쪽 빈칸으로 먼저 이동",advice:"취소선이 그어진 빈칸으로 먼저 움직이세요."},
    {id:11,kind:"C",name:"퇴근 후 메신저",rule:"긴 틈에 이동하고 두 번은 멈추기",advice:"긴 틈에 움직이고 두 번은 멈추세요."},
    {id:12,kind:"고비",name:"부재중 전화",rule:"두 번째 벨에 위치를 고정하고 이탈",advice:"두 번째 벨에 위치를 고정하고 이탈하세요."},
    {id:13,kind:"A",name:"버스 좌석표 수정",rule:"번호표가 바뀌면 한 칸만 이동",advice:"번호표가 바뀌면 한 칸만 움직이세요."},
    {id:14,kind:"B",name:"우천 시 대체 코스",rule:"교차점 앞에서 멈추고 뒤쪽으로 통과",advice:"교차점 앞에서 멈추고 뒤쪽으로 통과하세요."},
    {id:15,kind:"C",name:"견적서 다시 받기",rule:"작은 묶음 뒤 바깥쪽으로 나갔다 복귀",advice:"작은 묶음 뒤 바깥쪽으로 나갔다 돌아오세요."},
    {id:16,kind:"고비",name:"인원 점검",rule:"첫 교차선 밑에서 기다린 뒤 반대편으로",advice:"첫 교차선 밑에서 기다린 뒤 반대편으로 가세요."},
    {id:17,kind:"A",name:"맞춤법 일괄 검사",rule:"밑줄이 끊긴 안쪽에 잠시 머물기",advice:"밑줄이 끊긴 안쪽에 잠시 머무세요."},
    {id:18,kind:"B",name:"퇴근 직전 반려",rule:"도장을 보고 반대편으로 한 번 이동",advice:"도장을 보고 반대편으로 한 번 움직이세요."},
    {id:19,kind:"C",name:"마지막 서명 한 칸",rule:"바깥 칸에서 열린 가운데로 합류",advice:"바깥 칸에서 열린 가운데로 합류하세요."},
    {id:20,kind:"고비",name:"생기부 마감",rule:"바늘 사이를 지나 마지막 선까지 확인",advice:"바늘 사이를 지나 마지막 선까지 확인하세요."}
  ];
  const CUE_TIME = [1.40, 1.20, 1.00, 0.85, 0.75];
  const SHIFT = [22, 26, 32, 32, 34];
  const SHIFT_MOVE = [0.7, 0.7, 0.7, 0.75, 0.85];
  const ITEM_D = [8, 8.75, 9.5, 10.25, 11];
  const ITEM_V = [90, 97, 104, 111, 118];
  const FAR_DIFF = [38, 42, 46, 50, 54];
  const FAR_ORDER = [[7,14],[5,7,12,14],[4,5,7,10,12,14],[3,4,5,7,9,10,12,14],[3,4,5,6,7,9,10,11,12,14]];
  // Variation scripts. d = delay(seconds) after the action base time. The action
  // time is when the row passes the player's row; firing is back-calculated.
  const SCRIPTS = {
    1: [{d:0, form:0, count:7, sides:[1], gap:-2}, {d:.55, form:0, count:7, sides:[1], gap:-2}],
    2: [{d:0, form:3, count:8, gap:-4}, {d:.65, form:3, count:8, gap:-4}],
    3: [{d:0, form:0, count:8}, {d:.48, form:0, count:8}],
    5: [{d:0, form:1, count:8, gap:-5}, {d:.58, form:1, count:8, gap:-5}],
    6: [{d:0, form:3, count:8}, {d:1.05, form:3, count:8, sides:[1]}],
    7: [{d:0, form:5, count:8, aim:true}],
    9: [{d:0, form:2, count:9}, {d:.72, form:2, count:9}],
    10:[{d:0, form:4, count:9}, {d:.70, form:4, count:9}],
    11:[{d:0, form:0, count:7}, {d:1.00, form:0, count:7}, {d:1.35, form:0, count:7}],
    13:[{d:0, form:3, count:8, gap:-2}, {d:.60, form:3, count:8, gap:-2}],
    14:[{d:0, form:3, count:8}, {d:.60, form:3, count:8, flip:-1}],
    15:[{d:0, form:1, count:10}, {d:.55, form:1, count:6, vd:-12}],
    17:[{d:0, form:4, count:10, gap:-3}],
    18:[{d:0, form:4, count:10}, {d:.60, form:5, count:8, aim:true}],
    19:[{d:0, form:2, count:9, gap:-5}, {d:.58, form:2, count:9, gap:-5}]
  };
  function variationPattern(c, k) { return 4 * c + ((((c + k) % 3) + 1)); }
  function crisisPattern(c) { return 4 * c + 4; }

  // Smooth-ish deterministic lane choreography. Each event moves the survival
  // lane by delta (linear ramp, then hold, then back) while the guide, bullets
  // and cues all read the same path function.
  function laneEvents(rank, k) {
    const mag = SHIFT[rank], mv = SHIFT_MOVE[rank], ev = [];
    const dir = c => ((c + k) % 2 === 0 ? 1 : -1);
    for (let c = 0; c < 4; c++) {
      const baseT = c === 0 ? 7.0 : bounds[c] + 8.0;
      ev.push({at:baseT + 1.9, move:mv, hold:1.0, delta:dir(c) * mag, chapter:c, pattern:variationPattern(c, k), phase:"var"});
      if (c >= 1) ev.push({at:bounds[c] + 26.5 + 1.9, move:mv, hold:1.0, delta:-dir(c) * mag, chapter:c, pattern:variationPattern(c, k), phase:"var", repeat:true});
    }
    ev.push({at:26.6, move:0.5, hold:0.2, delta:dir(0) * mag * .8, chapter:0, pattern:4, phase:"crisis"});
    const empty = (1 + k) % 2 === 0 ? 1 : -1;
    ev.push({at:74.0, move:0.6, hold:1.5, delta:empty * mag, chapter:1, pattern:8, phase:"crisis", emptySide:empty});
    ev.push({at:123.5, move:mv, hold:0.8, delta:dir(2) * mag * .8, chapter:2, pattern:12, phase:"crisis"});
    ev.push({at:173.5, move:mv, hold:0.8, delta:dir(3) * mag * .8, chapter:3, pattern:16, phase:"crisis"});
    ev.push({at:185.9, move:mv, hold:0.8, delta:dir(4) * mag * .8, chapter:4, pattern:20, phase:"crisis"});
    return ev;
  }
  function shiftAt(t, events) {
    let sum = 0;
    for (const e of events) {
      const x = t - e.at;
      if (x <= 0) continue;
      if (x < e.move) sum += e.delta * (x / e.move);
      else if (x < e.move + e.hold) sum += e.delta;
      else if (x < e.move + e.hold + e.move) sum += e.delta * (1 - (x - e.move - e.hold) / e.move);
    }
    return sum;
  }
  function laneBusyAt(events, t) {
    for (const e of events) {
      if ((t >= e.at - .25 && t <= e.at + e.move + .1) ||
          (t >= e.at + e.move + e.hold - .1 && t <= e.at + e.move * 2 + e.hold + .25)) return true;
    }
    return false;
  }
  function baseV(rank, type, form, boss) {
    return 104 + rank * 15 + type * 9 + (boss ? 21 : 0) + (form === 3 ? 12 : 0);
  }
  function defaultGap(rank, type, boss) { return [43, 38, 34, 35, 29][rank] - type - (boss ? 4 : 0); }

  function prepareItems(rank, path) {
    const v = ITEM_V[rank], D = ITEM_D[rank], farSet = new Set(FAR_ORDER[rank]), list = [];
    const push = sec => {
      const spawnTick = Math.round(sec * HZ), n = list.length + 1;
      const at = spawnTick / HZ + (HOME - 65) / v;
      const far = farSet.has(n), diff = n === 1 ? 27 : far ? FAR_DIFF[rank] : 26;
      let side = n % 2 === 1 ? 1 : -1, x = path(at) + side * diff;
      if (x < 24 || x > W - 24) { side = -side; x = path(at) + side * diff; }
      list.push({spawnTick, v, n, far, diff, side, x:clamp(x, 24, W - 24), arrival:at, id:goods[(n - 1) % 4].id});
    };
    push(104 / HZ);
    push(104 / HZ + D);
    for (const t of [30, 80, 130]) { push(t); push(t + D); push(t + 22); push(t + 22 + D); }
    return list;
  }

  function create(tier, options) {
    const rank = levels.indexOf(tier);
    if (rank < 0) throw new RangeError("Unknown school difficulty");
    const opts = options || {};
    const k = clamp((opts.formation | 0), 0, 2);
    const practice = !!(opts.practice && Number.isFinite(opts.practice.startTick));
    const events = laneEvents(rank, k);
    const basePath = t => 180 + (70 + rank * 6) * Math.sin(t * (.44 + .02 * rank) + .3 * Math.sin(.42 * t))
      + (8 + rank * .5) * Math.sin(1.2 * t);
    const path = t => basePath(t) + shiftAt(t, events);
    const items = prepareItems(rank, path);
    const hp = [150, 125, 100, 90, 78][rank];
    const fanV = (HOME - origin[1]) / 2.4; // fired at 70.0, reaches the main lane at 72.4

    // Special waves (variation patterns, chapter 5 embedded variation, crisis 08).
    const specials = [];
    function addRow(patternId, baseT, row, chapter, kind, dir) {
      const boss = kind === "crisis";
      const v = baseV(rank, chapter, row.form, boss) + (row.vd || 0);
      const lead = (HOME - origin[row.form]) / v;
      const actionT = baseT + (row.d || 0);
      specials.push({spawnTick:Math.round((actionT - lead) * HZ), patternId, chapter, kind, dir, row, v, actionT});
    }
    for (let c = 0; c < 4; c++) {
      const p = variationPattern(c, k), dir = ((c + k) % 2 === 0 ? 1 : -1);
      const baseT = c === 0 ? 7.0 : bounds[c] + 8.0;
      const rows = SCRIPTS[p];
      rows.forEach((row, i) => addRow(p, baseT, {...row, last:i === rows.length - 1}, c, "variation", dir));
      if (c >= 1) {
        const baseT2 = bounds[c] + 26.5;
        rows.forEach((row, i) => addRow(p, baseT2, {...row, flip:row.flip != null ? -row.flip : row.flip, last:i === rows.length - 1}, c, "variation", -dir));
      }
    }
    const p4 = variationPattern(4, k), dir4 = ((4 + k) % 2 === 0 ? 1 : -1);
    for (const row of SCRIPTS[p4]) addRow(p4, 184.5, row, 4, "variation", dir4);

    // Crisis 08 (추가 안건): the regular fan rhythm runs through the boss; the
    // scene adds the small fan that covers the marked side at 74.8s.
    const empty = (1 + k) % 2 === 0 ? 1 : -1, marked = -empty;
    const v2 = baseV(rank, 1, 1, true), lead2 = (HOME - origin[1]) / v2;
    const small = {form:1, count:rank >= 2 ? 4 : 8, sides:rank >= 2 ? [marked] : undefined, flip:rank === 1 ? -1 : 1, gap:rank >= 2 ? -6 : 0};
    specials.push({spawnTick:Math.round((74.8 - lead2) * HZ), patternId:8, chapter:1, kind:"crisis", dir:1, v:v2, row:small});
    specials.sort((a, b) => a.spawnTick - b.spawnTick);

    // Cue timeline: direction cues at least CUE_TIME before a lane move; the
    // chapter 2 scene uses candidates -> fixed hand -> return.
    const cueEvents = [];
    for (const e of events) {
      const pat = e.pattern;
      if (pat === 8) continue;
      const cueTick = Math.round((e.at - CUE_TIME[rank]) * HZ);
      cueEvents.push({tick:cueTick, cue:{kind:"fork", pattern:pat, side:Math.sign(e.delta), x:path(e.at) + Math.sign(e.delta) * SHIFT[rank],
        until:Math.round((e.at + e.move + e.hold + e.move) * HZ)}});
    }
    cueEvents.push({tick:70 * HZ, cue:{kind:"candidates", pattern:8, x:path(70), mag:SHIFT[rank], empty, until:73 * HZ}});
    cueEvents.push({tick:73 * HZ, cue:{kind:"hand", pattern:8, x:path(73) + marked * SHIFT[rank], x2:path(73) + empty * SHIFT[rank],
      side:empty, empty, until:Math.round(75.1 * HZ)}});
    cueEvents.push({tick:Math.round(75.1 * HZ), cue:{kind:"return", pattern:8, x:path(76.7), side:empty, empty, until:Math.round(77.5 * HZ)}});
    cueEvents.sort((a, b) => a.tick - b.tick);

    const startTick = practice ? clamp(Math.round(opts.practice.startTick), 0, END - 1) : 0;
    const practiceEnd = practice ? clamp(Math.round(opts.practice.endTick), startTick + 1, END) : null;
    const s = {
      tick:0, time:0, age:24, score:0, base:0, phase:phase(0, rank), tier, rank,
      x:180, y:HOME, hp, maxHP:hp, lives:[3, 2, 2, 1, 1][rank],
      hits:0, blocks:0, graze:0, streak:0, shield:0, inv:0, waves:0, cleared:0,
      done:false, win:false, shots:[], sparks:[], note:"", noteUntil:0,
      cue:null, form:"", drop:null, picked:0, spawned:0, guardItem:false, coffee:0, vacation:0,
      formation:k, practice, practiceEnd, practiceDone:false,
      patternId:0, patternName:"", seenPatterns:[], advice:"", lastCause:null, practiceRange:null,
      bonusGroups:0,
      // v20270101-gamefun: presentation-only feedback (deterministic, never affects score or physics).
      // fx = short floating labels, banner = the current 2.3s milestone banner, shake = screen-shake ticks.
      fx:[], banner:null, shake:0, chain:0, bestChain:0
    };
    let next = 60, beat = 0, bossBeat = 0;
    const pending = [];
    let specialIndex = 0, cueIndex = 0, itemIndex = 0;
    if (practice) {
      s.tick = startTick; s.time = startTick / HZ; s.age = 24 + Math.floor(s.time / 5);
      s.phase = phase(s.time, rank); s.x = path(s.time);
      while (specialIndex < specials.length && specials[specialIndex].spawnTick < startTick) specialIndex++;
      while (cueIndex < cueEvents.length && cueEvents[cueIndex].tick < startTick) cueIndex++;
      while (itemIndex < items.length && items[itemIndex].spawnTick < startTick) itemIndex++;
      if (s.phase.warning) next = (s.phase.index === 4 ? 181.5 * HZ : (s.phase.end - 10) * HZ);
      else if (s.phase.boss) next = startTick;
      else next = startTick + 30;
      if (s.phase.boss) { markPattern(crisisPattern(s.phase.index)); s.lastCause = {type:"crisis", id:crisisPattern(s.phase.index)}; }
      else if (s.phase.warning) s.lastCause = {type:"crisis", id:crisisPattern(s.phase.index)};
    }
    function markPattern(id) {
      if (!s.seenPatterns.includes(id)) s.seenPatterns.push(id);
      if (id) { s.patternId = id; s.patternName = PATTERNS[id].name; note(PATTERNS[id].name, 190); }
    }
    function note(label, duration = 70) { s.note = label; s.noteUntil = s.tick + duration; }
    function spark(x, y, kind) { if (s.sparks.length < 32) s.sparks.push({x, y, kind, start:s.tick}); }
    function feedback(kind, text, x, y) {
      s.fx.push({kind, text, x:Math.round(x), y:Math.round(y), start:s.tick});
      if (s.fx.length > 16) s.fx.shift();
    }
    function banner(kind, title, sub) { s.banner = {kind, title, sub:sub || "", start:s.tick}; }
    if (!practice) banner("chapter", "01  " + s.phase.title, "24세 · 새 학기");

    function position(b) {
      const a = (s.tick - b.start) / HZ, q = b.i, side = b.side;
      const t = a * 1.85 + b.angle, u = Math.min(1, a * .75);
      let y = b.origin + b.v * a, x = 0;
      switch (b.form) {
        case 0:
          x = 24 * q + 10 * (1 + Math.cos(t + q * .73));
          y += 26 * Math.sin(q * .76 - t + side * .95); break;
        case 1:
          x = q * (10 + u * 17) + 7 * (1 + Math.sin(t + side));
          y -= q * q * .89 + q * 3 * (1 + side * b.flip); break;
        case 2: {
          const angle = q * 2 * Math.PI / b.group + b.angle + a * side * 2.2;
          x = 34 + 81 * Math.floor(q / b.group) + 31 * Math.cos(angle);
          y += 31 * Math.sin(angle) - Math.floor(q / b.group) * 22;
          break;
        }
        case 3:
          x = 21 * q + 7 * (1 + Math.cos(t + side));
          y -= Math.abs(q - b.mid) * 18 + (side === b.flip ? 0 : 34); break;
        case 4: {
          const arm = (q % 5) * 18, angle = a * 2.35 * b.flip + side + b.angle + Math.floor(q / 5) * Math.PI;
          x = 72 + arm * Math.cos(angle); y += arm * Math.sin(angle); break;
        }
        case 5:
          x = 17 * q + 3 * (1 + Math.cos(t));
          y -= q * 11; break;
      }
      b.y = y;
      const center = path(s.time + (HOME - y) / b.v);
      const away = clamp((HOME - y - 46) / 232, 0, 1);
      const edge = center + side * (b.gap + x);
      let top = edge;
      if (b.form === 1) top = 180 + side * (14 + 15 * q);
      if (b.form === 3) top = 180 - side * (24 + q * 21);
      if (b.form === 5) top = b.aim + side * (10 + q * 12);
      b.x = edge + (top - edge) * away;
    }

    function baseCount(form) { return form === 2 ? 8 + 2 * Math.floor(rank / 2) : form === 4 ? 10 : 7 + rank; }
    function emit(o) {
      const type = o.type, form = o.form;
      const boss = !!o.boss;
      const count = o.count ?? baseCount(form);
      const gap0 = o.gap ?? defaultGap(rank, type, boss);
      const aim = o.aim ?? s.x;
      const waveId = s.waves++;
      const flip = o.flip ?? (waveId % 2 ? 1 : -1);
      const sides = o.sides ?? [-1, 1];
      const v = o.v ?? baseV(rank, type, form, boss);
      s.form = forms[form];
      if (o.cue === "aim") s.cue = {kind:"aim", x:aim, until:s.tick + 48, pattern:o.patternId || 0};
      if (s.shots.length + count * sides.length <= LIMIT) {
        for (const side of sides) for (let i = 0; i < count; i++) {
          const b = {side, i, type, form, boss, angle:beat * .87 + type * .41, flip, aim,
            mid:Math.floor(count / 2), group:count / 2, origin:origin[form], start:s.tick, v,
            gap:gap0 + (o.sideGap ? (o.sideGap[side] || 0) : 0),
            r:form === 2 ? 5 : 5.5, near:false, pattern:o.patternId || 0};
          position(b); s.shots.push(b);
        }
      }
      return {form, v};
    }

    function wave() {
      const p = s.phase, type = p.index, seq = routes[rank][type];
      if (p.boss) { bossWave(type); return; }
      const form = seq[beat % seq.length];
      const v = baseV(rank, type, form, false);
      const arrival = s.time + (HOME - origin[form]) / v;
      // Item pickup corridor: widen the side that holds the item, never delete a wave.
      let sideGap = null;
      for (const it of items) if (Math.abs(arrival - it.arrival) < .5) { sideGap = {}; sideGap[it.side] = it.diff - 20 + 8; break; }
      emit({type, form, count:baseCount(form), v, flip:(s.waves % 2 ? 1 : -1), patternId:0, sideGap});
      const pulse = [0, 10, -6, 6, -2][beat % 5];
      const pair = rank >= 2 && beat % 4 === 1;
      next = s.tick + Math.max(33, (s.tick < 420 ? 96 : 85) - rank * 7 - type * 3 + pulse + (pair ? -15 : 0));
      beat++;
    }

    function bossWave(type) {
      if (type === 4 && s.time >= 184.35 && s.time <= 185.35) { next = s.tick + 6; return; }
      const b = bossBeat++;
      const bc = baseCount;
      const descs = [];
      if (type === 0) {
        descs.push({form:0, count:bc(0), gap:defaultGap(rank, 0, true) - (b % 3 === 2 ? 4 : 0)});
      } else if (type === 1) {
        descs.push({form:1, count:bc(1)});
      } else if (type === 2) {
        if (b < 2) descs.push({form:2, count:bc(2)});
        else if (b % 3 === 2) descs.push({form:5, count:bc(5), cue:"aim"});
        else descs.push({form:2, count:bc(2)});
      } else if (type === 3) {
        descs.push({form:3, count:bc(3)});
      } else {
        descs.push(b % 4 === 3 ? {form:5, count:bc(5), cue:"aim"} : {form:4, count:bc(4)});
      }
      const first = {...descs[0]};
      // Tier boss action from section 3, keeping the baseline bullet budget.
      if (rank === 0) { // 같은 모양을 같은 방향으로 두 번
        const flip = Math.floor(b / 2) % 2 === 0 ? 1 : -1;
        descs.forEach(d => { d.flip = flip; });
      } else if (rank === 1) { // 같은 모양을 한 번 뒤집기
        const flip = b % 2 === 0 ? 1 : -1;
        descs.forEach(d => { d.flip = flip; });
        if (type === 0 && b % 4 === 1) descs.push({form:1, count:4, delay:17, flip:-1});
      } else if (rank === 2) { // 대표 모양 → 고정 조준 → 복귀
        const c = b % 3;
        if (c === 1) { descs.length = 0; descs.push({form:5, count:bc(first.form), cue:"aim", flip:1}); }
        else if (c === 2) { descs.length = 0; descs.push({form:first.form, count:first.count, flip:-1}); }
        else descs.forEach(d => { d.flip = 1; });

      } else if (rank === 3) { // 두 흐름이 0.55초 차로 교차
        const flip = b % 2 === 0 ? 1 : -1;
        const f = descs[0];
        const half = Math.max(2, Math.round(f.count / 2));
        descs.length = 0;
        descs.push({...f, count:half, flip});
        descs.push({...f, count:half, delay:33, flip:-flip});
        if (type === 0 && b % 4 === 3) descs.push({form:3, count:6, delay:17, flip:-1});
      } else { // 극한: 두 갈래 → 한쪽 닫힘 → 재합류
        const f = descs[0], n = f.count;
        descs.length = 0;
        if (b % 3 === 0) {
          descs.push({...f, count:n, sides:[1], flip:1});
          descs.push({...f, count:n, sides:[-1], flip:-1});
          if (type === 0) { descs.push({form:5, count:3, delay:18, flip:1}); descs.push({form:3, count:3, delay:18, flip:-1}); }
        } else if (b % 3 === 1) {
          descs.push({...f, count:n * 2, sides:[1], flip:1});
        } else {
          descs.push({...f, count:n, sides:[-1, 1], flip:1});
        }
      }
      const fanBossV = type === 1 && b === 0 ? (rank <= 2 ? fanV : baseV(rank, 1, 1, true)) : null;
      for (let i = 0; i < descs.length; i++) {
        const d = descs[i];
        if (d.delay) pending.push({tick:s.tick + d.delay, type, desc:d});
        else emit({...d, type, boss:true, patternId:crisisPattern(type), v:(i === 0 && fanBossV) ? fanBossV : undefined});
      }
      const pulse = [0, 10, -6, 6, -2][b % 5];
      const pair = rank >= 2 && b % 4 === 1;
      next = s.tick + Math.max(33, 85 - rank * 7 - type * 3 - 14 + pulse + (pair ? -15 : 0));
    }

    function fireSpecial(sp) {
      const row = sp.row;
      const sides = row.sides ? row.sides.map(v => v * sp.dir) : [-1, 1];
      const boss = sp.kind === "crisis" || s.phase.boss;
      const gap = defaultGap(rank, sp.chapter, boss) + (row.gap || 0);
      if (sp.kind === "variation") { markPattern(sp.patternId); s.lastCause = {type:"variation", id:sp.patternId, baseT:sp.actionT}; }
      if (sp.kind === "crisis") { markPattern(sp.patternId); s.lastCause = {type:"crisis", id:sp.patternId}; }
      emit({type:sp.chapter, form:row.form, count:row.count, gap, v:sp.v, flip:row.flip ?? (s.waves % 2 ? 1 : -1),
        sides, aim:row.aim ? s.x : undefined, cue:row.aim ? "aim" : undefined, boss, patternId:sp.patternId});
    }

    function dropItems(oldX, oldY) {
      const p = s.phase;
      if (s.drop === null && itemIndex < items.length && s.tick >= items[itemIndex].spawnTick
          && !p.boss && !p.rest && !p.warning) {
        const it = items[itemIndex++];
        s.spawned = it.n;
        s.drop = {...goods[(it.n - 1) % 4], x:it.x, y:65, v:it.v, far:it.far, side:it.side, diff:it.diff, n:it.n, arrival:it.arrival};
      }
      const d = s.drop;
      if (!d) return;
      const y = d.y; d.y += d.v / HZ;
      if (distance(d.x - oldX, y - oldY, d.x - s.x, d.y - s.y) <= 20) {
        s.drop = null; s.picked++;
        if (d.id === "shield") {
          if (!s.shield) { s.shield = 1; s.guardItem = true; note("교권 보호막 · 1회 방어"); feedback("pickup", "교권 보호막!", s.x, s.y - 10); }
          else { note("보호막 유지 · 최대 1개"); feedback("pickup", "보호막 유지", s.x, s.y - 10); }
        } else if (d.id === "vacation") {
          s.vacation = 5 * HZ; s.inv = Math.max(s.inv, s.vacation); note("방학 · 5초 무적"); feedback("pickup", "방학 · 5초 무적!", s.x, s.y - 10);
        } else {
          const coffee = d.id === "coffee", amount = Math.min(coffee ? 17 : 25, s.maxHP - s.hp);
          s.hp += amount;
          if (coffee) s.coffee = 6 * HZ;
          note(coffee ? "커피 · 속도 ↑" + (amount ? " +" + amount : "") : amount ? "간식 · 체력 +" + amount : "간식 · 체력 가득");
          feedback("pickup", coffee ? (amount ? "커피 +" + amount : "커피 · 속도 ↑") : (amount ? "간식 +" + amount : "체력 가득!"), s.x, s.y - 10);
        }
        spark(s.x, s.y, "pickup");
      } else if (d.y > H + 18) s.drop = null;
    }

    function hit(b) {
      s.streak = 0;
      s.chain = 0;
      s.inv = 82;
      if (s.shield) {
        s.shield = 0; s.blocks++;
        spark(s.x, s.y, "guard");
        note(s.guardItem ? "보호막으로 막았어요!" : "동료가 막아 줬어요!"); s.guardItem = false;
        feedback("block", "막았다!", s.x, s.y - 8); s.shake = 8;
        return;
      }
      s.hits++;
      const dmg = [21, 23, 24, 26, 28][rank];
      s.hp = Math.max(0, s.hp - dmg);
      spark(b.x, b.y, "hit");
      feedback("hit", "-" + dmg, s.x, s.y - 8); s.shake = 18;
      note("피격 · 잠시 무적");
      if (s.hp === 0) {
        if (--s.lives <= 0) {
          s.done = true; s.drop = s.cue = null;
          const cause = s.lastCause;
          if (cause && PATTERNS[cause.id]) {
            s.advice = PATTERNS[cause.id].advice;
            if (cause.type === "crisis") {
              const c = Math.floor((cause.id - 1) / 4);
              const warnStart = c === 4 ? 180 : (bounds[c + 1] - (12 + (4 - rank) * .16));
              const startT = Math.round(warnStart * HZ), endT = Math.round(Math.min(warnStart + 15, bounds[c + 1]) * HZ);
              s.practiceRange = {startTick:startT, endTick:endT, pattern:cause.id};
            } else {
              const w = variationWindowsOf(rank, k).filter(x => x.pattern === cause.id && !x.crisis)
                .reduce((best, x) => (x.baseT <= s.time + .01 && (!best || x.baseT > best.baseT) ? x : best), null);
              const base = w ? w.baseT : Math.max(0, s.time - 8);
              const startT = Math.round(Math.max(0, base - 3.2) * HZ);
              const endT = Math.round(Math.min(base + 11.8, END) * HZ);
              s.practiceRange = {startTick:startT, endTick:endT, pattern:cause.id};
            }
          }
        } else { s.hp = s.maxHP; s.inv = 136; note("체력 회복"); feedback("pickup", "체력 회복!", s.x, s.y - 10); }
      }
    }

    function step(dx = 0, dy = 0) {
      if (s.done) return;
      const oldX = s.x, oldY = s.y, previous = s.phase;
      const speed = (s.coffee ? 280 : 224) / HZ, kk = Math.min(1, speed / (Math.hypot(dx, dy) || 1));
      s.x = clamp(s.x + dx * kk, 12, W - 12);
      s.y = clamp(s.y + dy * kk, 78, H - 18);
      s.tick++;
      s.time = s.tick / HZ;
      s.age = 24 + Math.floor(s.time / 5);
      s.phase = phase(s.time, rank);
      s.inv = Math.max(0, s.inv - 1);
      if (s.shake > 0) s.shake--;
      while (s.fx.length && s.tick - s.fx[0].start > 70) s.fx.shift();
      if (s.banner && s.tick - s.banner.start > 140) s.banner = null;
      if (s.coffee) s.coffee--;
      if (s.vacation) s.vacation--;
      if (s.cue && s.tick >= s.cue.until) s.cue = null;
      if (s.tick % 6 === 0) s.base += 2;

      // Practice: same input, physics and formation; ends without retirement or record.
      if (s.practice && s.tick >= practiceEnd) {
        s.tick = practiceEnd; s.time = s.tick / HZ; s.age = 24 + Math.floor(s.time / 5);
        s.phase = phase(s.time, rank);
        s.done = true; s.win = false; s.practiceDone = true;
        s.shots.length = 0; s.drop = s.cue = null;
        return;
      }
      // Retirement is reached at the end boundary, before any new contact.
      if (s.tick === END) {
        s.cleared++; s.base += 350; s.score = s.base * 2;
        s.drop = s.cue = null; s.done = s.win = true;
        return;
      }
      if (s.phase.rest && !previous.rest) {
        s.shots.length = 0; s.drop = s.cue = null; beat = 0; bossBeat = 0;
        const healed = Math.min(s.maxHP - s.hp, 14);
        s.hp += healed;
        if (previous.boss) { s.cleared++; s.base += 350; }
        if (previous.boss) banner("clear", "고비 돌파!", "+350점" + (healed ? " · 체력 +" + healed : ""));
        note(healed ? "체력 +" + healed : "체력 가득", 105);
      }
      if (s.phase.index !== previous.index) banner("chapter", "0" + (s.phase.index + 1) + "  " + s.phase.title, "");
      if (s.phase.warning && !previous.warning) {
        s.shots.length = 0; s.drop = s.cue = null; beat = 0; bossBeat = 0;
        next = s.phase.index === 4 ? 181.5 * HZ : (s.phase.end - 10) * HZ;
      }
      if (s.phase.boss && !previous.boss) {
        bossBeat = 0;
        const cp = crisisPattern(s.phase.index);
        markPattern(cp);
        s.lastCause = {type:"crisis", id:cp};
        banner("boss", "◆ " + s.phase.name, "고비 시작");
      }
      // Cue timeline.
      while (cueIndex < cueEvents.length && cueEvents[cueIndex].tick <= s.tick) {
        const ev = cueEvents[cueIndex++];
        if (!s.phase.rest && !s.phase.warning && !s.done) s.cue = {...ev.cue};
      }
      // Delayed boss streams.
      for (let i = pending.length - 1; i >= 0; i--) {
        const q = pending[i];
        if (s.tick >= q.tick) {
          pending.splice(i, 1);
          if (!s.phase.rest && !s.phase.warning) emit({...q.desc, type:q.type, boss:true, patternId:crisisPattern(q.type)});
        }
      }
      // Special waves (variations and the chapter-2 scene).
      while (specialIndex < specials.length && specials[specialIndex].spawnTick <= s.tick) {
        if (s.phase.rest || s.phase.warning) break; // keep it for the active window
        const sp = specials[specialIndex++];
        fireSpecial(sp);
        next = Math.max(next, s.tick + 40);
        if (sp.row.last) next = Math.max(next, s.tick + 16 + Math.max(70, 85 - rank * 7 - sp.chapter * 3));
      }
      if (!s.phase.rest && !s.phase.warning) {
        if (s.tick >= next) {
          if (specials.some(sp => Math.abs(sp.spawnTick - s.tick) <= 10)) next = s.tick + 6;
          else wave();
        }
        dropItems(oldX, oldY);
      }
      for (let i = s.shots.length - 1; i >= 0 && !s.done; i--) {
        const b = s.shots[i], x = b.x, y = b.y;
        position(b);
        const d = distance(x - oldX, y - oldY, b.x - s.x, b.y - s.y);
        const contact = d <= b.r + 3;
        if (contact && !s.inv) hit(b);
        if (s.inv) b.pending = false;
        if (!contact && !s.inv && !b.near && d <= b.r + 16) b.pending = true;
        if (b.pending && d > b.r + 16) {
          b.pending = false; b.near = true;
          s.graze++; s.base += 12; spark(b.x, b.y, "graze"); feedback("graze", "+12", b.x, b.y);
          s.chain++; if (s.chain > s.bestChain) s.bestChain = s.chain;
          if (++s.streak >= 12) {
            s.streak = 0;
            if (!s.shield) { s.shield = 1; note("동료 도움 · 1회 방어"); feedback("shield", "동료 도움!", s.x, s.y - 14); }
            else { s.base += 120; s.bonusGroups++; note("추가 스침 +120점"); feedback("bonus", "보너스 +120!", s.x, s.y - 14); }
          }
        }
        if (contact || b.y > H + 45) s.shots.splice(i, 1);
      }
      while (s.sparks.length && s.tick - s.sparks[0].start > 28) s.sparks.shift();
      s.score = s.base;
      if (s.tick >= s.noteUntil) s.note = "";
    }

    return {s, step, path, events, items, specials, variationWindows:variationWindowsOf(rank, k)};
  }

  function variationWindowsOf(rank, k) {
    const w = [];
    for (let c = 0; c < 4; c++) {
      const baseT = c === 0 ? 7.0 : bounds[c] + 8.0;
      w.push({startTick:Math.round((baseT - 3.0) * HZ), endTick:Math.round((baseT + 2.8) * HZ), pattern:variationPattern(c, k), chapter:c, baseT});
      if (c >= 1) w.push({startTick:Math.round((bounds[c] + 26.5 - 3.0) * HZ), endTick:Math.round((bounds[c] + 26.5 + 2.8) * HZ),
        pattern:variationPattern(c, k), chapter:c, baseT:bounds[c] + 26.5, repeat:true});
    }
    w.push({startTick:Math.round((184.5 - 2.6) * HZ), endTick:Math.round((184.5 + 2.5) * HZ), pattern:variationPattern(4, k), chapter:4, baseT:184.5, crisis:true});
    return w;
  }

  root.TeacherSemester = Object.freeze({create, distance, phase, levels:Object.freeze(levels),
    W, H, HOME, HZ, END, LIMIT, FORMATIONS:3, patterns:PATTERNS.map((p, i) => p), variationPattern, crisisPattern});
})(globalThis);
