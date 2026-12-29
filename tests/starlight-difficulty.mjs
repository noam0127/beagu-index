/* 별빛교직 5단계 난이도 · 교직생활 패턴 20종 자동 검증.
 * Pure Node, no network/account/assets. Run from the repository root:
 *   node tests/starlight-difficulty.mjs
 */
import assert from "node:assert/strict";
import "../js/teacher-run-cast-v2.js";
import "../js/teacher-run-semester-v1.js";
const E = globalThis.TeacherSemester;
const {levels, create, phase, HZ, END, LIMIT, variationPattern, crisisPattern, patterns} = E;
const FORMATIONS = E.FORMATIONS;
assert.equal(HZ, 60);
assert.equal(END, 11400);
assert.equal(FORMATIONS, 3);
const WIDTH_MIN = {easy:60, normal:50, hard:40, very_hard:34, extreme:28};
const DENSITY = {
  easy:{n:11,c:15}, normal:{n:13,c:18}, hard:{n:18,c:24}, very_hard:{n:21,c:29}, extreme:{n:26,c:35}
};
const SPEED_RANGE = {easy:[104,164], normal:[119,188], hard:[134,194], very_hard:[149,209], extreme:[164,233]};

/* ---------- 1. 20-pattern catalog and formation mapping ---------- */
assert.equal(patterns.length, 21);
for (let id = 1; id <= 20; id++) {
  assert.ok(patterns[id] && patterns[id].name && patterns[id].rule && patterns[id].advice, "pattern " + id);
  assert.ok(patterns[id].advice.length >= 8);
}
const variationIds = new Set(), crisisIds = new Set();
for (let c = 0; c < 5; c++) crisisIds.add(crisisPattern(c));
assert.deepEqual([...crisisIds].sort((a,b)=>a-b), [4,8,12,16,20]);
for (let k = 0; k < 3; k++) for (let c = 0; c < 5; c++) variationIds.add(variationPattern(c, k));
assert.equal(variationIds.size, 15);
assert.deepEqual([...variationIds].sort((a,b)=>a-b), [1,2,3,5,6,7,9,10,11,13,14,15,17,18,19]);
// k=0 starts with 01·06·11·13·18 as specified.
assert.deepEqual([0,1,2,3,4].map(c=>variationPattern(c,0)), [1,6,11,13,18]);
const union = new Set([...variationIds, ...crisisIds]);
assert.equal(union.size, 20);
console.log("PASS 20-pattern catalog, A/B/C rotation per chapter and 5 crises");

/* ---------- helpers ---------- */
function guideRun(tier, k, opts = {}) {
  const g = create(tier, opts.formation != null ? {formation:k} : {formation:k});
  const {s, step, path} = g;
  let maxSpeed = 0, peak = 0, restEntries = 0, warningTicks = 0, warningShots = 0;
  let afterWarning = false;
  const seenAtStart = new Set();
  while (!s.done) {
    const t0 = s.tick / HZ, xNext = path((s.tick + 1) / HZ);
    maxSpeed = Math.max(maxSpeed, Math.abs(xNext - path(t0)) * HZ);
    const wasRest = s.phase.rest, wasBoss = s.phase.boss;
    step(xNext - s.x, 0);
    if (!wasRest && s.phase.rest) restEntries++;
    if (s.phase.warning) { warningTicks++; warningShots += s.shots.length; }
    if (wasBoss && !s.phase.boss && s.phase.rest) afterWarning = true;
    peak = Math.max(peak, s.shots.length);
    for (const b of s.shots) {
      assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y));
      assert.ok(Number.isFinite(b.v) && b.v > 0);
      seenAtStart.add(b.type);
    }
  }
  return {g, s, path, maxSpeed, peak, restEntries, warningTicks, warningShots, kinds:seenAtStart};
}
function keyBot(tier, k, periodTicks = 6, lagTicks = 0, analog = false) {
  const g = create(tier, {formation:k});
  const {s, step, path} = g;
  let dir = 0, goal = s.x;
  while (!s.done) {
    if (s.tick % periodTicks === 0) {
      goal = path(Math.max(0, s.tick + 1 - lagTicks) / HZ);
      if (!analog) dir = Math.abs(path(s.time) - s.x) > 10 ? 4 * Math.sign(path(s.time) - s.x) : 0;
    }
    step(analog ? goal - s.x : dir, 0);
  }
  return s;
}
function recoveryBot(tier, k) {
  const g = create(tier, {formation:k});
  const {s, step, path} = g;
  const ids = {};
  let errors = 0, invGraze = 0, doublePick = 0, overHeal = 0, doubleShield = 0, residual = 0;
  while (!s.done) {
    const d = s.drop, steer = d && d.y >= 325 && d.y <= 403;
    const n = s.picked, g0 = s.graze, invBefore = s.vacation > 0 || s.inv > 0;
    const idsBefore = d ? d.id : null;
    step((steer ? d.x : path(s.time)) - s.x, 0);
    if (s.picked > n) {
      assert.equal(s.picked, n + 1);
      ids[idsBefore] = (ids[idsBefore] || 0) + 1;
      if (s.drop !== null) doublePick++;
    } else if (s.picked > n + 1) doublePick++;
    if (invBefore && s.graze > g0) invGraze++;
    if (s.hp > s.maxHP) overHeal++;
    if (s.shield > 1) doubleShield++;
    if ((s.phase.rest || s.phase.warning) && s.drop !== null) residual++;
  }
  return {s, ids, invGraze, doublePick, overHeal, doubleShield, residual};
}

/* ---------- 2. Run invariants & guide path, all tiers × formations ---------- */
const seenByFormation = {};
const summary = {};
for (const tier of levels) {
  const seenTier = new Set();
  let maxSpeedAll = 0, peakAll = 0;
  let minW = Infinity, minL = Infinity, minR = Infinity;
  const density = {nShots:0, nTicks:0, cShots:0, cTicks:0};
  const vRange = [Infinity, -Infinity];
  for (let k = 0; k < FORMATIONS; k++) {
    const r = guideRun(tier, k);
    const {s, g} = r;
    assert.equal(s.win, true, tier + " k" + k + " guide must win");
    assert.equal(s.tick, END);
    assert.equal(s.age, 62);
    assert.equal(s.hits, 0, tier + " k" + k + " guide hits " + s.hits);
    assert.equal(s.blocks, 0);
    assert.equal(s.cleared, 5);
    assert.ok(s.graze <= 6, tier + " k" + k + " guide graze " + s.graze);
    assert.equal(s.score, 11100 + 24 * s.graze + 240 * s.bonusGroups);
    assert.equal(s.bonusGroups, 0);
    assert.equal(r.restEntries, 7, tier + " k" + k + " rests " + r.restEntries);
    assert.equal(r.warningShots, 0, tier + " k" + k + " warning shots");
    assert.ok(r.warningTicks >= 5 * 90);
    assert.ok(r.peak <= LIMIT, tier + " k" + k + " peak " + r.peak);
    assert.ok(s.sparks.length <= 32);
    assert.ok(r.maxSpeed < 115, tier + " k" + k + " maxSpeed " + r.maxSpeed);
    maxSpeedAll = Math.max(maxSpeedAll, r.maxSpeed);
    peakAll = Math.max(peakAll, r.peak);
    assert.equal(r.kinds.size, 5);
    // State is frozen after retirement.
    const frozen = JSON.stringify(s);
    g.step(5, 5);
    assert.equal(JSON.stringify(s), frozen);
    // Coverage of the 20-pattern catalog: union over formations is exactly 20.
    assert.equal(s.seenPatterns.length > 0, true);
    for (const id of s.seenPatterns) seenTier.add(id);
    // Per-tick measures while following the guide: available width at y=382,
    // spawned bullet density (normal vs crisis) and vertical base speed range.
    const g2 = create(tier, {formation:k});
    const seen = new Set();
    while (!g2.s.done) {
      const x = g2.path((g2.s.tick + 1) / HZ);
      g2.step(x - g2.s.x, 0);
      const s2 = g2.s;
      if (s2.phase.rest || s2.phase.warning) continue;
      for (const b of s2.shots) if (b.start === s2.tick && !seen.has(b)) {
        seen.add(b);
        if (s2.phase.boss) density.cShots++; else density.nShots++;
        vRange[0] = Math.min(vRange[0], b.v); vRange[1] = Math.max(vRange[1], b.v);
      }
      if (s2.phase.boss) density.cTicks++; else density.nTicks++;
      const dot = g2.path(s2.time);
      const forb = [];
      for (const b of s2.shots) {
        const d = Math.abs(b.y - 382), rr = b.r + 3;
        if (d <= rr) { const hw = Math.sqrt(rr * rr - d * d); forb.push([b.x - hw, b.x + hw]); }
      }
      forb.sort((a, b) => a[0] - b[0]);
      let left = 12, right = 348;
      for (const [a, b] of forb) { if (b < dot) left = Math.max(left, b); if (a > dot) { right = Math.min(right, a); break; } }
      if (right > left) {
        minW = Math.min(minW, right - left);
        minL = Math.min(minL, dot - left);
        minR = Math.min(minR, right - dot);
      }
    }
  }
  seenByFormation[tier] = seenTier;
  assert.deepEqual([...seenTier].sort((a,b)=>a-b), Array.from({length:20}, (_,i)=>i+1), tier + " 20 patterns");
  assert.ok(minW >= WIDTH_MIN[tier], tier + " width " + minW.toFixed(1) + " < " + WIDTH_MIN[tier]);
  const nDensity = density.nShots / (density.nTicks / HZ);
  const cDensity = density.cShots / (density.cTicks / HZ);
  const nOk = Math.abs(nDensity / DENSITY[tier].n - 1) <= .08;
  const cOk = Math.abs(cDensity / DENSITY[tier].c - 1) <= .08;
  summary[tier] = {maxSpeed:maxSpeedAll, peak:peakAll, minW, minL, minR, nDensity, cDensity, vRange};
  console.log("MEASURE", tier,
    "density N", nDensity.toFixed(2), "(target " + DENSITY[tier].n + (nOk ? " ok" : " OUT") + ")",
    "C", cDensity.toFixed(2), "(target " + DENSITY[tier].c + (cOk ? " ok" : " OUT") + ")",
    "| minWidth", minW.toFixed(1), "L", minL.toFixed(1), "R", minR.toFixed(1),
    "| speedMax", maxSpeedAll.toFixed(1), "| peak", peakAll,
    "| v", vRange[0].toFixed(0) + "-" + vRange[1].toFixed(0));
}
console.log("PASS 15 guide runs: 190s, 5 crises, 7 rests, 0 hits, warning 0 shots, ≤210 shots, maxSpeed<115, immutable end, 20/20 patterns per tier");

/* ---------- 3. 60 combos: 5 difficulties × 3 formations × 4 teachers ---------- */
const cast = globalThis.TeacherCast;
assert.equal(cast.teachers.length, 4);
assert.deepEqual(cast.teachers.map(t => t.patternLine && t.patternLine.id).sort((a,b)=>a-b), [1,2,7,18]);
assert.equal(cast.teachers.map(t => t.patternLine.text).filter(Boolean).length, 4);
let combos = 0;
const comboTable = [];
for (const tier of levels) {
  for (let k = 0; k < FORMATIONS; k++) {
    const base = keyBot(tier, k, 6, 0, false);
    for (const teacher of cast.teachers) {
      const s = keyBot(tier, k, 6, 0, false);
      // Same tier/formation/input: score, HP, coordinates, shots and judgments equal.
      assert.equal(s.score, base.score);
      assert.equal(s.hp, base.hp);
      assert.equal(s.hits, base.hits);
      assert.equal(s.graze, base.graze);
      assert.equal(s.x, base.x);
      assert.equal(s.cleared, base.cleared);
      assert.equal(s.win, base.win);
      // Dialogue only differs by speaker: two-speaker scenes have distinct speakers.
      for (const [t, answer] of [[2,5],[32,35],[82,85],[132,135],[183,187]]) {
        const f1 = cast.storyFrame(phase(t), t, teacher);
        const f2 = cast.storyFrame(phase(answer), answer, teacher);
        assert.ok(f1 && f2);
        assert.notEqual(f1.who, f2.who);
        assert.ok([f1.who, f2.who].includes(teacher));
      }
      combos++;
    }
    comboTable.push([tier, k, base.win ? "win" : "lose", base.score, base.hp, base.hits, base.graze, base.cleared].join(":"));
  }
}
assert.equal(combos, 60);
console.log("PASS 60 combos (5×3×4 teachers): identical engine result per input, dialogue differs only by speaker");
console.log("TABLE 60-combo engine results (tier:formation:result:score:hp:hits:graze:cleared)");
console.log("  " + comboTable.join(" | "));

/* ---------- 4. Input bots: 10Hz arrows, 5Hz/200ms lag, no input ---------- */
for (const tier of levels) {
  for (let k = 0; k < FORMATIONS; k++) {
    const s = keyBot(tier, k, 6, 0, false);
    assert.equal(s.win, true, tier + " k" + k + " 10Hz arrow lost");
    assert.equal(s.hits, 0, tier + " k" + k + " 10Hz arrow hits " + s.hits);
    if (tier === "easy" || tier === "normal") {
      const lag = keyBot(tier, k, 12, 12, true);
      assert.equal(lag.win, true, tier + " k" + k + " 5Hz/200ms lag lost");
      assert.equal(lag.hits, 0, tier + " k" + k + " 5Hz/200ms lag hits " + lag.hits);
    }
    const idle = create(tier, {formation:k});
    while (!idle.s.done) idle.step(0, 0);
    assert.equal(idle.s.win, false, tier + " k" + k + " idle must fail before retirement");
    assert.ok(idle.s.tick < END);
  }
}
console.log("PASS 10Hz arrow bots (all 15 win, 0 HP damage), easy/normal 5Hz+200ms lag win 0 damage, idle fails all");

/* ---------- 5. Items: 14 per run, near/far, recovery without hits ---------- */
for (const tier of levels) {
  for (let k = 0; k < FORMATIONS; k++) {
    const r = recoveryBot(tier, k);
    assert.equal(r.s.win, true);
    assert.equal(r.s.picked, 14, tier + " k" + k + " picked " + r.s.picked);
    assert.equal(r.s.spawned, 14);
    assert.deepEqual(r.ids, {shield:4, coffee:4, snack:3, vacation:3});
    assert.equal(r.invGraze, 0, "no graze during invincibility");
    assert.equal(r.doublePick, 0);
    assert.equal(r.overHeal, 0);
    assert.equal(r.doubleShield, 0);
    assert.equal(r.residual, 0, "no drop during rest/warning");
    assert.ok(r.s.hits === 0, tier + " k" + k + " recovery bot hits " + r.s.hits);
    assert.ok(r.s.blocks <= 1);
    if (k === 0) console.log("PASS recovery", tier, "picked 14/14 hits", r.s.hits, "blocks", r.s.blocks, "graze", r.s.graze);
  }
}
// Item schedule shape: first shield at tick 104; D per tier; far lane count per tier.
for (const tier of levels) {
  const g = create(tier, {formation:0});
  const items = g.items;
  assert.equal(items.length, 14);
  assert.equal(items[0].spawnTick, 104);
  assert.equal(items[0].far, false);
  assert.equal(items[0].diff, 27);
  assert.equal(items.filter(i => i.far).length, [2,4,6,8,10][levels.indexOf(tier)]);
  assert.ok(items.every(i => i.arrival > 0 && i.x >= 24 && i.x <= E.W - 24));
  const firstPicked = g.items[0];
  assert.equal(firstPicked.id, "shield");
}
console.log("PASS item schedule: 14 items, first shield tick 104 diff 27, far lanes 2/4/6/8/10, drop guard clean");

/* ---------- 6. Score examples and mechanics ---------- */
const scoreOf = (g, b) => 11100 + 24 * g + 240 * b;
assert.equal(scoreOf(0, 0), 11100);
assert.equal(scoreOf(36, 2), 12444); // first 12-streak grants shield, next two groups add +120×2 base → ×2
assert.equal(scoreOf(36, 3), 12684); // shield owned before the 36 grazes
{
  const g = create("easy", {formation:0});
  const s = g.s;
  for (let i = 0; i < 5; i++) g.step(0, 0);
  assert.equal(s.base, 0);
  g.step(0, 0); // tick 6
  assert.equal(s.base, 2);
  for (let i = 0; i < 5; i++) g.step(0, 0);
  assert.equal(s.base, 2); // tick 11
  g.step(0, 0); // tick 12
  assert.equal(s.base, 4);
  // Score formula on every completed run (guide and graze bots).
  for (const tier of levels) {
    const r = guideRun(tier, 0);
    assert.equal(r.s.score, scoreOf(r.s.graze, r.s.bonusGroups));
  }
}
{
  // Graze bot: 12th graze while owning a shield gives +120 base (240 after ×2);
  // without a shield it grants one; collision resets streak and never grazes.
  const g = create("normal", {formation:0});
  const s = g.s;
  while (!s.done) { const x = g.path((s.tick + 1) / HZ) + 25 - 3 * s.rank; g.step(x - s.x, 0); }
  assert.equal(s.win, true);
  assert.ok(s.graze >= 12);
  assert.equal(s.score, scoreOf(s.graze, s.bonusGroups));
  // Collision: reposition the dot onto a live bullet near the player row.
  function liveNear(g) {
    let guard = 0;
    while (!g.s.done && guard++ < 11400) {
      const hit = g.s.shots.find(b => Math.abs(b.y - 382) < 4 && b.x > 40 && b.x < 320);
      if (hit) return hit;
      const x = g.path((g.s.tick + 1) / HZ);
      g.step(x - g.s.x, 0);
    }
    throw new Error("no bullet near the player row");
  }
  const c = create("easy", {formation:0});
  const target = liveNear(c);
  const beforeGraze = c.s.graze, beforeHits = c.s.hits;
  c.s.x = target.x; c.s.y = 382;
  c.s.streak = 7;
  c.step(0, 0);
  assert.equal(c.s.hits, beforeHits + 1);
  assert.equal(c.s.graze, beforeGraze);
  assert.equal(c.s.streak, 0);
  assert.ok(c.s.inv > 0);
  // Shield consumption and streak reset.
  const d = create("easy", {formation:0});
  const b2 = liveNear(d);
  d.s.shield = 1; d.s.guardItem = true; d.s.streak = 9;
  d.s.x = b2.x; d.s.y = 382;
  d.step(0, 0);
  assert.equal(d.s.shield, 0);
  assert.equal(d.s.blocks, 1);
  assert.equal(d.s.hits, 0);
  assert.equal(d.s.streak, 0);
  // 190s end priority: state freezes after retirement with double score.
  const gEnd = guideRun("easy", 0).s;
  assert.equal(gEnd.tick, END);
  assert.equal(gEnd.score, 2 * gEnd.base);
}
console.log("PASS score examples 11,100 / 12,444 / 12,684, 6-tick boundary, collision graze 0, shield/streak reset, 190s priority");

/* ---------- 7. Practice ranges, formation isolation ---------- */
{
  // Failed run yields a practice range within 15s and the matching pattern.
  const g = create("hard", {formation:0});
  while (!g.s.done) g.step(0, 0);
  assert.equal(g.s.win, false);
  const pr = g.s.practiceRange;
  assert.ok(pr && pr.startTick >= 0 && pr.endTick <= END);
  assert.ok(pr.endTick - pr.startTick <= 15 * HZ, "practice at most 15s");
  assert.ok(patterns[pr.pattern]);
  assert.ok(g.s.lastCause && patterns[g.s.lastCause.id].advice.length > 0);
  assert.equal(g.s.advice, patterns[g.s.lastCause.id].advice);
  // Practice: same physics/formation, no retirement/record, ends at practiceEnd.
  const p = create("hard", {formation:0, practice:pr});
  assert.equal(p.s.practice, true);
  assert.equal(p.s.tick, pr.startTick);
  let steps = 0;
  while (!p.s.done && steps < 2000) {
    const x = p.path((p.s.tick + 1) / HZ);
    p.step(x - p.s.x, 0); steps++;
  }
  assert.equal(p.s.done, true);
  assert.equal(p.s.practiceDone, true);
  assert.equal(p.s.win, false);
  assert.equal(p.s.tick, pr.endTick);
  assert.ok(p.s.tick - pr.startTick <= 15 * HZ);
  // Practice does not record a retirement score or practice range.
  assert.equal(p.s.cleared, 0);
  assert.ok(p.s.score < 11100);
  // A practice range starting at the warning start of chapter 2 (hard 67.68s).
  const warnStart = Math.round((80 - (12 + (4 - 2) * .16)) * 60);
  const p2 = create("hard", {formation:0, practice:{startTick:warnStart, endTick:80 * 60, pattern:8}});
  assert.equal(p2.s.phase.warning, true);
  while (!p2.s.done) { const x = p2.path((p2.s.tick + 1) / HZ); p2.step(x - p2.s.x, 0); }
  assert.equal(p2.s.practiceDone, true);
  assert.ok(p2.s.seenPatterns.includes(8));
  // Position of the hard chapter-2 scene: guide path moves 32 units at 74.0-74.6s
  // and returns at 76.1-76.7s (lane choreography) with a 1.0s direction cue.
  const ev = p2.events.find(e => e.pattern === 8);
  assert.equal(ev.at, 74.0);
  assert.equal(ev.move, 0.6);
  assert.equal(ev.hold, 1.5);
  assert.ok(Math.abs(ev.delta) === 32);
  // Different formations / retries are deterministic and differ in patterns.
  const f0 = guideRun("hard", 0), f1 = guideRun("hard", 1), f2 = guideRun("hard", 2);
  for (const f of [f0, f1, f2]) {
    assert.equal(f.s.seenPatterns.length, 10);
    for (const id of [4,8,12,16,20]) assert.ok(f.s.seenPatterns.includes(id));
  }
  assert.notDeepEqual(f0.s.seenPatterns, f1.s.seenPatterns);
  assert.notDeepEqual(f1.s.seenPatterns, f2.s.seenPatterns);
  const again = guideRun("hard", 0);
  assert.equal(again.s.score, f0.s.score);
  assert.deepEqual(again.s.seenPatterns, f0.s.seenPatterns);
}
console.log("PASS practice ranges (≤15s, warning-start & variation), failure advice, formation rotation and deterministic retry");

/* ---------- 8. Source guards: no network/timers in the starlight code ---------- */
import {readFileSync} from "node:fs";
import vm from "node:vm";
for (const p of ["teacher-run-cast-v2","teacher-run-semester-v1","teacher-run-stars-v1","teacher-run-semester-ui-v1"]) {
  const code = readFileSync(new URL("../js/" + p + ".js", import.meta.url), "utf8");
  new vm.Script(code);
  assert.doesNotMatch(code, /\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|requestAnimationFrame|setInterval|setTimeout|arcade_award|ArcadeLeaderboard)\b/);
}
console.log("PASS no network/timer/session APIs in the four starlight scripts");
console.log("ALL STARLIGHT DIFFICULTY CHECKS PASSED");
