import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

test("levels.html에 포인트 위젯 패널과 접근성 진행 막대가 연결되어 있다", () => {
  const html = fs.readFileSync(path.join(ROOT, "levels.html"), "utf8");
  assert.match(html, /beagu-points-widget-v1\.css/);
  assert.match(html, /beagu-points-widget-v1\.js/);
  assert.match(html, /id="beaguPointsPanel"/);
  assert.match(html, /role="progressbar"[^>]*aria-valuemax="200"/);
  assert.match(html, /1스테이지 · \+100pt/);
  assert.match(html, /유효 초대 · \+100pt/);
  assert.match(html, /id="beaguPointsLedgerList"/);
});

test("beagu-points-widget-v1.js는 points_summary 연동과 비회원/모션감소 접근성을 지킨다", () => {
  const js = fs.readFileSync(path.join(ROOT, "js/beagu-points-widget-v1.js"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "styles/beagu-points-widget-v1.css"), "utf8");
  assert.match(js, /action:\s*'points_summary'/);
  assert.match(js, /beagu:level-state-updated/);
  assert.match(js, /survey\.html\?ref=/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});
