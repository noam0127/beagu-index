import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

test("levels.html에 포인트 위젯 패널·접근성 진행 막대·5스테이지 주관식 고포인트 기준이 연결되어 있다", () => {
  const html = fs.readFileSync(path.join(ROOT, "levels.html"), "utf8");
  assert.match(html, /beagu-points-widget-v1\.css\?v=20261224-points-r3/);
  assert.match(html, /beagu-points-widget-v1\.js\?v=20261224-points-r3/);
  assert.match(html, /id="beaguPointsPanel"/);
  assert.match(html, /role="progressbar"[^>]*aria-valuemax="200"/);
  assert.match(html, /1스테이지 · \+100pt/);
  assert.match(html, /유효 초대 · 1명당 \+100pt/);
  assert.match(html, /5스테이지 주관식 · 최대 \+120pt/);
  assert.match(html, /0 \/ \+30 \/ \+70 \/ \+120pt/);
  assert.match(html, /id="beaguPointsTierList"/);
  assert.match(html, /무효·성의 없음/);
  assert.match(html, /기본 참여/);
  assert.match(html, /충실 서술/);
  assert.match(html, /심층·고품질/);
  assert.match(html, /id="beaguPointsLedgerList"/);
});

test("beagu-points-widget-v1.js는 points_summary 연동·Stage 5 차등 규칙·접근성을 지킨다", () => {
  const js = fs.readFileSync(path.join(ROOT, "js/beagu-points-widget-v1.js"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "styles/beagu-points-widget-v1.css"), "utf8");
  assert.match(js, /action:\s*'points_summary'/);
  assert.match(js, /beagu:level-state-updated/);
  assert.match(js, /survey\.html\?ref=/);
  assert.match(js, /SURVEY_STAGE5:\s*'5스테이지 주관식 서술 보상'/);
  assert.match(js, /SUBJECTIVE_TIERS/);
  assert.match(js, /250자 이상 \+ 구체 사례·원인·장단점·신규·전입 교사 조언/);
  assert.match(js, /최대 \+120pt/);
  assert.match(js, /beaguPointsTierList/);
  assert.match(css, /\.beagu-points-tier/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});
