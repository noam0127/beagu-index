'use strict';
// Feature introduction milestones; never enumerate future release labels.
// The common release preflight validates the roadmap and live ancestry separately.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {normalizeScriptCacheKey}=require('./script-cache-contract.cjs');
const MILESTONES=Object.freeze({
  "manualEditionLv2": "v1.12.09",
  "registeredEditionLv1": "v1.29.05",
  "editionBoundGeography": "v1.23.01",
  "nationwideRankingSnapshot": "v1.23.02",
  "schoolGameTrophies": "v1.23.04",
  "openingCourtWelcome": "v1.23.05",
  "schoolRankedSorts": "v1.23.06",
  "boundedSchoolReads": "v1.26.02",
  "registeredSchoolMbti": "v1.23.07",
  "surveyParticipationDetail": "v1.23.08",
  "schoolParticipationHonor": "v1.23.10",
  "schoolHonorHall": "v1.23.11",
  "clearCourtPresentation": "v1.23.12",
  "shiningCourtPresentation": "v1.26.03",
  "representativePrivacy": "v1.12.09.3",
  "surveyDisclosure": "v1.11.22",
  "surveyCardMetadata": "v1.11.23.1",
  "compactSurveyCardMetadata": "v1.28.04.01",
  "publicAiGuide": "v1.12.11",
  "editorialPublication": "v1.14.07",
  "transferHome": "v1.14.05",
  "frozenOfficialGameSources": "v1.14.06",
  "publicDiscovery": "v1.14.01",
  "minimalHomeAndPrivateEditorialUi": "v1.15.13",
  "homeNoticeRestored": "v1.29.01.01",
  "trustAndPrivateVisitCache": "v1.15.14",
  "schoolDiscoveryFeed": "v1.34.16",
  "personalSchoolFeed": "v1.34.20"
});
function parts(v){assert.equal(typeof v,'string');assert.match(v,/^v\d+\.\d+\.\d+(?:\.\d+)?$/,'invalid release version');const a=v.slice(1).split('.').map(Number);assert.ok(a.every(Number.isSafeInteger),'invalid version component');while(a.length<4)a.push(0);return a;}
function compare(a,b){const x=parts(a),y=parts(b);for(let i=0;i<4;i++){if(x[i]!==y[i])return x[i]>y[i]?1:-1;}return 0;}
function hasFeature(key,version){assert.ok(Object.hasOwn(MILESTONES,key),'unknown feature '+key);return compare(version,MILESTONES[key])>=0;}
function validateCandidate(root=path.resolve(__dirname,'../..')){
 const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
 const info=read('release-info.json'),candidate=read('release-candidate.json'),roadmap=read('development-roadmap.json');
 parts(info.version);assert.equal(candidate.version,info.version);assert.equal(info.schema,1);assert.equal(info.environment,'candidate');assert.equal(info.commit,null);assert.equal(info.builtAt,null);assert.equal(info.deployedAt,null);
 assert.equal(typeof info.name,'string');assert.ok(info.name.trim());assert.equal(typeof candidate.summary,'string');assert.ok(candidate.summary.trim().length>=3&&candidate.summary.trim().length<=500);assert.ok(Array.isArray(info.changes)&&info.changes.length>0);
 assert.ok(Array.isArray(roadmap.versions));const matches=roadmap.versions.filter(v=>v.version===info.version);assert.equal(matches.length,1,'candidate must occur exactly once in roadmap');assert.equal(matches[0].name,info.name,'roadmap and candidate name mismatch');
 return info;
}
// The newer RPC reads the registered school and comparison data in one SQL
// statement snapshot. Retain the original Lv2 conditional and fallback gate.
function assertEditionReadGate(source,version){
 if(!hasFeature('editionBoundGeography',version)){
  assert.match(source,/level===2\?await admin\.rpc\('beagu_2026_edited_read_v1'/);
  return;
 }
 if(hasFeature('registeredEditionLv1',version)){assert.match(source,/level===2\?await admin\.rpc\('beagu_2026_school_geography_read_v1',\{p_school_id:id\}\):await admin\.rpc\('beagu_2026_edited_read_v1',\{p_ids:\[id\],p_level:level\}\)/);assert.match(source,/!\[1,2\]\.includes\(level\)\|\|level>verifiedLevel/);}else assert.match(source,/level===2\?await admin\.rpc\('beagu_2026_school_geography_read_v1',\{p_school_id:id\}\):\{data:\{active:false,schools:\{\}\},error:null\}/);
 assert.match(source,/if\(level===2&&edited\.error\?\.code==='PGRST202'\)edited=await admin\.rpc\('beagu_2026_edited_read_v1',\{p_ids:\[id\],p_level:2\}\)/);
 assert.match(source,/level>verifiedLevel/);
 assert.match(source,/if\(year===2026\)\{\s*if\(Number\(session\.access_level\)<2\)return send/);
 assert.match(source,/schoolGeography2026=level===2&&/);
}
function editionGeographySource(path,version){
 return hasFeature('editionBoundGeography',version)&&[
  'supabase/functions/beagu-level-api/index.ts',
  'supabase/functions/beagu-2026-review-admin/index.ts',
  'supabase/functions/_shared/edited-geography-2026-v1.mjs'
 ].includes(path);
}
// Exact approved presentation insertions; any other game/home changes remain detectable.
const TROPHY_HUD=Object.freeze({"teacher-run.html":["<style>\n.beagu-game-points-mini{position:absolute;z-index:2;pointer-events:none;top:8px;left:50%;transform:translateX(-50%);display:grid;gap:1px;text-align:center;color:#fff;text-shadow:0 1px 3px #182d43,0 0 2px #182d43;line-height:1.05;font-variant-numeric:tabular-nums;white-space:nowrap}\n.beagu-game-points-mini[hidden]{display:none!important}\n.beagu-game-points-mini time{font:600 10px system-ui,sans-serif}\n.beagu-game-points-mini strong{font:italic 800 clamp(17px,3.2vw,25px) Georgia,\"Times New Roman\",serif;letter-spacing:.015em}\n.beagu-game-points-mini.run{left:auto;right:48px;transform:none;top:8px;text-align:right}\n.beagu-game-points-mini.run strong{font-size:clamp(14px,2.7vw,20px)}\n.beagu-game-points-mini.run time{font-size:9px}\n@media(max-width:400px){.beagu-game-points-mini.run{right:44px}}\n</style>\n","    <div id=\"run-mini-points\" class=\"beagu-game-points-mini run\" hidden aria-label=\"경과시간 및 게임 포인트\"><time id=\"run-mini-time\">00:00</time><strong id=\"run-mini-score\">0</strong></div>\n"," const hud=$(\"run-mini-points\");\n hud.hidden=![\"playing\",\"paused\"].includes(state);\n if(!hud.hidden){\n  const seconds=Math.max(0,Math.floor(clock));\n  const t=String(Math.floor(seconds/60)).padStart(2,\"0\")+\":\"+String(seconds%60).padStart(2,\"0\");\n  const p=Math.floor(score).toLocaleString(\"ko-KR\");\n  const timeNode=$(\"run-mini-time\"),scoreNode=$(\"run-mini-score\");\n  if(timeNode.textContent!==t)timeNode.textContent=t;\n  if(scoreNode.textContent!==p)scoreNode.textContent=p;\n }\n"],"teacher-volleyball.html":["<style>\n.beagu-game-points-mini{position:absolute;z-index:2;pointer-events:none;top:8px;left:50%;transform:translateX(-50%);display:grid;gap:1px;text-align:center;color:#fff;text-shadow:0 1px 3px #182d43,0 0 2px #182d43;line-height:1.05;font-variant-numeric:tabular-nums;white-space:nowrap}\n.beagu-game-points-mini[hidden]{display:none!important}\n.beagu-game-points-mini time{font:600 10px system-ui,sans-serif}\n.beagu-game-points-mini strong{font:italic 800 clamp(17px,3.2vw,25px) Georgia,\"Times New Roman\",serif;letter-spacing:.015em}\n.beagu-game-points-mini.run{left:auto;right:48px;transform:none;top:8px;text-align:right}\n.beagu-game-points-mini.run strong{font-size:clamp(14px,2.7vw,20px)}\n.beagu-game-points-mini.run time{font-size:9px}\n@media(max-width:400px){.beagu-game-points-mini.run{right:44px}}\n</style>\n","      <div id=\"volley-mini-points\" class=\"beagu-game-points-mini\" hidden aria-label=\"경과시간 및 게임 포인트\"><time id=\"volley-mini-time\">00:00</time><strong id=\"volley-mini-score\">0</strong></div>\n","    // Presentation-only mini HUD; authoritative scoring is unchanged.\n    const hud=document.getElementById(\"volley-mini-points\");\n    hud.hidden=![\"playing\",\"point\",\"paused\"].includes(state.phase);\n    if(!hud.hidden){\n      const seconds=Math.floor(activeTenths()/10);\n      const t=String(Math.floor(seconds/60)).padStart(2,\"0\")+\":\"+String(seconds%60).padStart(2,\"0\");\n      const p=getMatchScore(state.leftScore,state.rightScore,activeTenths()).toLocaleString(\"ko-KR\");\n      const timeNode=document.getElementById(\"volley-mini-time\"),scoreNode=document.getElementById(\"volley-mini-score\");\n      if(timeNode.textContent!==t)timeNode.textContent=t;\n      if(scoreNode.textContent!==p)scoreNode.textContent=p;\n    }\n"],"teacher-run-4-preview.html":["<style>\n.beagu-game-points-mini{position:absolute;z-index:2;pointer-events:none;top:8px;left:50%;transform:translateX(-50%);display:grid;gap:1px;text-align:center;color:#fff;text-shadow:0 1px 3px #182d43,0 0 2px #182d43;line-height:1.05;font-variant-numeric:tabular-nums;white-space:nowrap}\n.beagu-game-points-mini[hidden]{display:none!important}\n.beagu-game-points-mini time{font:600 10px system-ui,sans-serif}\n.beagu-game-points-mini strong{font:italic 800 clamp(17px,3.2vw,25px) Georgia,\"Times New Roman\",serif;letter-spacing:.015em}\n.beagu-game-points-mini.run{left:auto;right:48px;transform:none;top:8px;text-align:right}\n.beagu-game-points-mini.run strong{font-size:clamp(14px,2.7vw,20px)}\n.beagu-game-points-mini.run time{font-size:9px}\n@media(max-width:400px){.beagu-game-points-mini.run{right:44px}}\n</style>\n","    <div id=\"run-mini-points\" class=\"beagu-game-points-mini run\" hidden aria-label=\"경과시간 및 게임 포인트\"><time id=\"run-mini-time\">00:00</time><strong id=\"run-mini-score\">0</strong></div>\n"," const hud=$(\"run-mini-points\");\n hud.hidden=![\"playing\",\"paused\"].includes(state);\n if(!hud.hidden){\n  const seconds=Math.max(0,Math.floor(clock));\n  const t=String(Math.floor(seconds/60)).padStart(2,\"0\")+\":\"+String(seconds%60).padStart(2,\"0\");\n  const p=Math.floor(score).toLocaleString(\"ko-KR\");\n  const timeNode=$(\"run-mini-time\"),scoreNode=$(\"run-mini-score\");\n  if(timeNode.textContent!==t)timeNode.textContent=t;\n  if(scoreNode.textContent!==p)scoreNode.textContent=p;\n }\n"]});
function stripExact(h,part){assert.equal(h.split(part).length,2,'approved insertion must occur exactly once');return h.replace(part,'');}
// Reverse only the exact reviewed hall presentation delta; every other byte is checked by the original contracts.
const HONOR_GAME_REVERSE=Object.freeze([["<link rel=\"stylesheet\" href=\"styles/beagu-game-medals-v12304.css?v=12304\">\n",""],["<link rel=\"stylesheet\" href=\"styles/beagu-honor-v12311.css?v=12311\">\n",""],["<script src=\"js/beagu-game-rank-reader-v12304.js?v=12311\"></script>\n<script src=\"js/beagu-game-rank-snapshot-v12304.js?v=12311\"></script>\n<script src=\"js/beagu-game-medals-v12304.js?v=12311\"></script>\n<script src=\"js/beagu-honor-core-v12310.js?v=12311-core-r5\"></script>\n<script src=\"js/beagu-honor-return-v12311.js?v=12311-nav2\"></script>\n<script src=\"js/beagu-honor-ui-v12311.js?v=12311\"></script>\n<script src=\"js/beagu-game-medal-placement-v12304.js?v=12311\"></script>\n<script src=\"js/beagu-game-rank-ui-v12304.js?v=12311\"></script>\n<script src=\"js/arcade-result-share-v1.js?v=12311\"></script>\n","<script src=\"js/arcade-result-share-v1.js?v=11122-clarity\"></script>\n"],["resultView.show({schoolId:schoolPicker.get()?.school_id,game:","resultView.show({game:"]]);
const HONOR_HOME_REVERSE=Object.freeze([["<script src=\"js/beagu-honor-return-v12311.js?v=12311\"></script>\n",""],["styles/beagu-honor-v12311.css?v=12311\"","styles/beagu-honor-v12311.css?v=12310-split1\""],["js/beagu-honor-core-v12310.js?v=12311-core-r5\"","js/beagu-honor-core-v12310.js?v=12310-split1\""],["js/beagu-honor-ui-v12311.js?v=12311\"","js/beagu-honor-ui-v12311.js?v=12310-split1\""],["js/beagu-game-medals-v12304.js?v=12311-prep2\"","js/beagu-game-medals-v12304.js?v=12304\""],["js/beagu-game-medal-placement-v12304.js?v=12311-prep2\"","js/beagu-game-medal-placement-v12304.js?v=12304\""],["js/beagu-game-rank-ui-v12304.js?v=12311-prep2\"","js/beagu-game-rank-ui-v12304.js?v=12304\""]]);
function stripTour(h){return require('./school-menu-contract.cjs').beforeMenu(h).replace('<link rel="stylesheet" href="styles/beagu-first-visit-tour-v1.css?v=20270101-tour2">','').replace('<script defer src="js/beagu-first-visit-tour-v1.js?v=20270101-tour2"></script>\n','').replace('<script defer src="js/beagu-dwell-ball-v1.js?v=20270103-dwell5"></script>\n','');}
function reverseExact(h,pairs){for(const [from,to] of pairs){assert.equal(h.split(from).length,2,'reviewed hall delta must occur exactly once: '+from.slice(0,100));h=h.replace(from,to);}return h;}
// Restore only the reviewed v1.23.12 asset cache changes, before the original
// exact-byte gameplay/home contracts. Unknown keys and duplicate tags still fail.
function reverseClearCourtAssets(h,context,v){
 if(!hasFeature('clearCourtPresentation',v))return h;
 const game=context==='game';
 // v2.02.32 로컬 배치 30차: 카드 트로피 축소 CSS 로더 키를 20261228-v202232로 올렸다 — 이전 키로 되돌린다.
 if(!game&&h.includes('styles/beagu-game-medals-v12304.css?v=20261228-v202232"'))h=reverseExact(h,[['styles/beagu-game-medals-v12304.css?v=20261228-v202232"','styles/beagu-game-medals-v12304.css?v=12312-r7-trophy-plus1"']]);
 // First-participation honors: reverse only the reviewed honor UI cache revision.
 // Keep the existing exact-byte gameplay comparison and duplicate rejection.
 if(h.includes('js/beagu-honor-ui-v12311.js?v=20261215-uniform-r1"'))h=reverseExact(h,[
  ['js/beagu-honor-ui-v12311.js?v=20261215-uniform-r1"','js/beagu-honor-ui-v12311.js?v=20261215-first1"']
 ]);
 if(h.includes('js/beagu-honor-ui-v12311.js?v=20261215-first1"'))h=reverseExact(h,[
  ['js/beagu-honor-ui-v12311.js?v=20261215-first1"','js/beagu-honor-ui-v12311.js?v=20261210-sprout"']
 ]);
 // #683: reverse only the exact reviewed cache-key edits for the existing honor UI and CSS.
 // Retain duplicate rejection and every subsequent historical exact-byte check.
 if(h.includes('js/beagu-honor-ui-v12311.js?v=20261210-sprout"'))h=reverseExact(h,[
  ['js/beagu-honor-ui-v12311.js?v=20261210-sprout"','js/beagu-honor-ui-v12311.js?v=hp20261207recovery"'],
  ['styles/beagu-honor-v12311.css?v=20261210-sprout"','styles/beagu-honor-v12311.css?v='+(game?'12311':'1280401-medal')+'"']
 ]);

 // Exact reviewed home trophy CTA stylesheet cache revision; retain all prior byte comparisons.
 if(!game&&compare(v,'v1.34.11.01')>=0&&h.includes('styles/beagu-game-medals-v12304.css?v=12312-r7-trophy-plus1"'))h=reverseExact(h,[['styles/beagu-game-medals-v12304.css?v=12312-r7-trophy-plus1"','styles/beagu-game-medals-v12304.css?v=12312-r7"']]);
 // Reviewed #601 home address-card cache key; restore the exact previous token before the trophy contract.
 if(!game&&compare(v,'v1.34.14.04')>=0&&h.includes('js/school-search-card-v1.js?v=20261209-address-599"'))h=reverseExact(h,[['js/school-search-card-v1.js?v=20261209-address-599"','js/school-search-card-v1.js?v=13104-r3-trophy-cta2"']]);
 // Reviewed school CTA patch: reverse only the two exact home asset cache keys.
 // Retain the historical exact-byte comparison and duplicate rejection.
 if(!game&&compare(v,'v1.34.11.01')>=0&&h.includes('js/school-search-card-v1.js?v=13104-r3-trophy-cta2"'))h=reverseExact(h,[
  ['js/school-search-card-v1.js?v=13104-r3-trophy-cta2"','js/school-search-card-v1.js?v=13104-r3"'],
  ['js/beagu-game-medal-placement-v12304.js?v=12312-r6-trophy-cta2"','js/beagu-game-medal-placement-v12304.js?v=12312-r6"']
 ]);
 if(game&&h.includes('js/beagu-honor-ui-v12311.js?v=hp20261207recovery"'))h=reverseExact(h,[['js/beagu-honor-ui-v12311.js?v=hp20261207recovery"','js/beagu-honor-ui-v12311.js?v=12312-r9"']]);
 // Only reverse the reviewed exact R1 school-card cache token on the home surface.
 if(!game&&compare(v,'v1.31.03')>=0){for(const key of ['13103-card-r1','13103-card-r4','1320401-context','13104-r3']){const from='js/school-search-card-v1.js?v='+key+'"';if(h.includes(from))h=reverseExact(h,[[from,'js/school-search-card-v1.js?v=1280401"']]);}}
 if(!game&&hasFeature('compactSurveyCardMetadata',v))h=reverseExact(h,[
  ['js/school-search-card-v1.js?v=1280401"','js/school-search-card-v1.js?v=12312"'],
  ['styles/beagu-honor-v12311.css?v=1280401-medal"','styles/beagu-honor-v12311.css?v=12311"']
 ]);
 if(!game&&hasFeature('shiningCourtPresentation',v))h=normalizeScriptCacheKey(h,'js/beagu-honor-ui-v12311.js','12603-r3');
 if(!game&&hasFeature('shiningCourtPresentation',v))h=reverseExact(h,[
  ['js/beagu-honor-core-v12310.js?v=12603-r3"','js/beagu-honor-core-v12310.js?v=12311-core-r5"'],
  ['js/beagu-honor-ui-v12311.js?v=12603-r3"','js/beagu-honor-ui-v12311.js?v=12312-r9"']
 ]);
 const pairs=[
  ['styles/beagu-game-medals-v12304.css?v=12312-r7"','styles/beagu-game-medals-v12304.css?v=12304"'],
  ['js/beagu-honor-ui-v12311.js?v=12312-r9"','js/beagu-honor-ui-v12311.js?v=12311"'],
  ['js/beagu-game-medal-placement-v12304.js?v=12312-r6"','js/beagu-game-medal-placement-v12304.js?v='+(game?'12311':'12311-prep2')+'"'],
  ['js/beagu-game-rank-ui-v12304.js?v=12312-r6"','js/beagu-game-rank-ui-v12304.js?v='+(game?'12311':'12311-prep2')+'"']
 ];
 if(!game)pairs.push(['js/school-search-card-v1.js?v=12312"','js/school-search-card-v1.js?v=12304"']);
 return reverseExact(h,pairs);
}
// v1.25.01: reverse only the reviewed, byte-exact human jump/dash and help changes.
const FREE_COURT_REVERSE=Object.freeze([
  [
    "  // Human jump: quick takeoff, soft apex, then a progressively faster landing.\n  // Keep the existing ceiling and leave CPU/free-flight physics untouched.\n  function controlAirbornePlayer(p, direction, jump, speed, jumpStrength, ceiling, dashing, limitX=null) {\n    const floor=FLOOR-31;\n    const grounded=p.y>=floor-.1;\n    const takeoff=jump&&grounded&&!p.jumpLock;\n    const airSpeed=(!grounded&&!dashing)?.65:1;\n    const delta=direction*speed*airSpeed;\n    p.vx=limitX?limitX(delta,p.x):delta;\n    p.x=clamp(p.x+p.vx,35,NET_X-NET_W/2-36);\n    if(takeoff){p.vy=-jumpStrength*1.25;p.jumpLock=true;}\n    if(!jump)p.jumpLock=false;\n    if(p.vy<0){\n      const remaining=Math.max(0,p.y-ceiling);\n      // Ease into the height limit instead of abruptly stopping at full speed.\n      const rise=Math.min(-p.vy,Math.max(1.4,remaining*.24),remaining);\n      p.y-=rise;\n      p.vy=remaining<=rise+.01?0:-rise;\n    }else{\n      // Low gravity in the top 36px creates hang time without permanent hovering.\n      p.vy+=p.y-ceiling<36?.14:.40;\n      p.y+=p.vy;\n    }\n    if(p.y>=floor){p.y=floor;p.vy=0;}\n  }\n",
    ""
  ],
  [
    "    // Airborne dash retains its speed but accepts fresh horizontal steering.\n    // Neutral input preserves dash momentum; grounded and free-flight dashes stay unchanged.\n    const steerAirDash=dashing&&!flightAllowed&&canPlayerJump()&&left.y<FLOOR-31-.1&&Math.abs(inputX)>.2;\n    if(steerAirDash)state.dashX=Math.sign(inputX);\n    const moveX=dashing?state.dashX:inputX;\n",
    "    const moveX=dashing?state.dashX:inputX;\n"
  ],
  [
    "      const jumpAllowed=canPlayerJump();\n      controlAirbornePlayer(left,moveX,jumpAllowed&&(keys.jump||keys.up||touchJump),\n        speed,15.8*battle.allyJump,playerCeiling(),dashing,axes&&!dashing?touchControl.limitX:null);\n      if(!jumpAllowed){left.y=FLOOR-31;left.vy=0;}\n",
    "      if(left.y<playerCeiling()&&left.vy<0)left.vy=0;\n      controlPlayer(left,axes&&!dashing?touchControl.limitX(moveX*speed,left.x)/speed:moveX,canPlayerJump()&&(keys.jump||keys.up||touchJump),\n        speed,15.8*battle.allyJump);\n      if(!canPlayerJump()){left.y=FLOOR-31;left.vy=0;}\n      else if(left.y<playerCeiling()&&left.vy<0){\n        left.y=playerCeiling();left.vy=0;\n      }\n"
  ],
  [
    "위쪽 터치 시 빠른 점프 · 최고점 체공 · 공중 좌우 이동 · 화면을 누른 채 이동하면",
    "위쪽 터치 시 점프 · 화면을 누른 채 이동하면"
  ],
  [
    "PC J 스파이크, K/Shift 대시(점프 중 방향 전환 가능)",
    "PC J 스파이크, K/Shift 대시"
  ]
]);
function stripFreeCourt(h,p,v){
 // v2.02.45(2027-01-01) 명예의 전당 정리: 공유 훈장 자산 캐시 키(20270101-honor1)를 이전 키로 되돌린 뒤 비교한다.
 for(const [asset,prior] of [['js/beagu-honor-core-v12310.js','20261215-season-r1'],['js/beagu-game-medals-v12304.js','20261215-season-r1'],['js/beagu-region-honor-v1.js','20261228-v202233d'],['styles/beagu-region-honor-v1.css','20261228-v202233d']]){const key=asset+'?v=20270101-honor1"';if(h.includes(key)){assert.equal(h.split(key).length,2,'single honor1 hall asset '+asset);h=h.replace(key,asset+'?v='+prior+'"');}}
 if(h.includes('js/beagu-honor-ui-v12311.js?v=20261215-season-r1"'))h=reverseExact(h,[
  ['js/beagu-honor-ui-v12311.js','20261215-uniform-r1'],['styles/beagu-honor-v12311.css','20261210-sprout'],
  ['js/beagu-game-medals-v12304.js','12311'],['js/beagu-honor-core-v12310.js','12311-core-r5'],
  ['js/beagu-game-medal-placement-v12304.js','12312-r6']
 ].map(([asset,key])=>[asset+'?v='+(asset==='js/beagu-game-medal-placement-v12304.js'?'20261216-together-r4':'20261215-season-r1')+'"',asset+'?v='+key+'"']));
 if(p!=='teacher-volleyball.html'||compare(v,'v1.25.01')<0)return h;
 // v1.33.02 only restores the reviewed spike HUD presentation to its published baseline.
 if(compare(v,'v1.33.02')>=0)h=reverseExact(h,require('./volley-mobile-spike-reviewed-delta-v13302.json'));
 // Exact reviewed feature hunks preserve the unchanged historical gameplay/auth contracts.
 if(compare(v,'v1.33.00')>=0)h=reverseExact(h,require('./volley-special-reviewed-delta.json'));
 // Reverse only the reviewed gravity and matching help text before the original exact-byte check.
 if(compare(v,'v1.32.14')>=0)h=reverseExact(h,[
  ['      // Constant gravity accelerates the fall from the apex through landing.\n      p.vy+=.49;\n','      // Low gravity in the top 36px creates hang time without permanent hovering.\n      p.vy+=p.y-ceiling<36?.14:.40;\n'],
  ['위쪽 터치 시 빠른 점프 · 중력 낙하 · 공중 좌우 이동 · 화면을 누른 채 이동하면','위쪽 터치 시 빠른 점프 · 최고점 체공 · 공중 좌우 이동 · 화면을 누른 채 이동하면']
 ]);
 return reverseExact(h,FREE_COURT_REVERSE);
}
function stripHonorGame(h,p,v){h=stripFreeCourt(h,p,v);return hasFeature('schoolHonorHall',v)&&['teacher-run.html','teacher-volleyball.html'].includes(p)?reverseExact(reverseClearCourtAssets(h,'game',v),HONOR_GAME_REVERSE):h;}
// Remove only the reviewed game-entry markup before the historical whole-file comparison.
function priorGameLayout(html, file, version) {
 if (compare(version, 'v1.32.12') < 0 || !html.includes('data-court-layout="arcade"')) return html;
 html=stripTour(html);
 if(html.includes('data-beagu-theme="light"'))html=reverseExact(html,[
  [' data-beagu-theme="light" data-beagu-theme-preference="light"',''],
  ['<meta name="color-scheme" content="only light">',''],
  ['styles/beagu-wordmark-v11509.css?v=20261216-together-r5"','styles/beagu-wordmark-v11509.css?v=11509"']
 ]);
 html = require('./pocket-court-contract.cjs').restoreRecentMenuRevision(html);
 // v2.02.48 메뉴 개편: pocket-court 로더가 communication 로더 뒤로 옮겨졌다 — 역사 비교 전에 게임 화면의 원래 자리(pocket CSS 바로 뒤)로 되돌린다.
 {
  const pocketJs=(html.match(/<script defer src="js\/beagu-pocket-court-v2\.js\?v=[^"]+"><\/script>\n/)||[])[0];
  const pocketCss=(html.match(/<link rel="stylesheet" href="styles\/beagu-pocket-court-v2\.css\?v=[^"]+">\n/)||[])[0];
  const harmon='<link rel="stylesheet" href="styles/beagu-harmonious-court-v11500.css?v=13115-light">\n';
  if(pocketJs&&pocketCss&&html.includes(pocketCss+harmon)&&!html.includes(pocketCss+pocketJs)){
   assert.equal(html.split(pocketJs).length,2,'one reviewed pocket loader line');
   html=html.replace(pocketJs,'').replace(pocketCss+harmon,pocketCss+pocketJs+harmon);
  }
 }
 const root = path.resolve(__dirname, '../..');
 const reference = require('node:child_process').execFileSync('git', ['show', '425dff532fe09adf293f4c9695e8de4ca9ef65aa:'+file], {cwd: root, encoding: 'utf8', maxBuffer: 4*1024*1024});
 const header = /<header class="beagu-unified-header">[\s\S]*?<\/header>/;
 const assets = [
  '<link rel="stylesheet" href="styles/beagu-harmonious-court-v11500.css?v=13115-light">',
  '<link rel="stylesheet" href="styles/beagu-wordmark-v11509.css?v=11509">',
  '<script defer src="js/beagu-communication-court-v11406.js?v=13115-light"></script>',
  '<link rel="stylesheet" href="styles/beagu-page-layout-v1.css">',
  '</head>'
 ].join('\n');
 const reviewed = [
  ['<html lang="ko" data-court-layout="arcade">', '<html lang="ko">'],
  [assets, '</head>'],
  [fs.readFileSync(path.join(root, 'games.html'), 'utf8').match(header)[0], reference.match(header)[0]]
 ];
 if (html.includes('id="teacher-run-code"')) reviewed.push(
  ...(html.includes('for="teacher-run-code">참여코드</label>')
   ? [['for="teacher-run-code">참여코드</label>', 'for="teacher-run-code">인증번호(참여코드)</label>'],['placeholder="참여코드를 입력하세요"', 'placeholder="발급받은 인증번호 입력"']]
   : [['for="teacher-run-code">회원번호</label>', 'for="teacher-run-code">인증번호(참여코드)</label>'],['placeholder="회원번호를 입력하세요"', 'placeholder="발급받은 인증번호 입력"'],['<button type="submit" data-game-lv1-submit>회원번호 입력</button>', '<button type="submit" data-game-lv1-submit>참여코드 입력</button>']])
 );
 for (const [after, before] of reviewed) {
  assert.equal(html.split(after).length, 2, 'one reviewed game-entry edit: '+after.slice(0,60));
  html = html.replace(after, () => before);
 }
 return html;
}

// Preserve exact home/game byte comparisons. Each pinned header asset must
// occur exactly once, with unchanged path, attributes and order in the page.
function reverseMenuBootPins(h,v){
 if(compare(v,'v2.01.25')<0)return h;
 return reverseExact(h,[
  ['<link rel="stylesheet" href="styles/beagu-site-header-v1.css?v=nav-53c73ce46ea7">','<link rel="stylesheet" href="styles/beagu-site-header-v1.css?v=11210-open-court">'],
  ['<script src="js/beagu-loading-v1.js?v=nav-ebbcc35bb017"></script>','<script src="js/beagu-loading-v1.js?v=20261118-koreanbrand1"></script>']
 ]);
}
// Restore only the five reviewed Teacher Run changes, including both adjacent
// lines. Keep the historical header, layout and whole-file checks unchanged.
function reverseSemesterEntry(h,p,v){
 if(!['teacher-run.html','teacher-run-4-preview.html'].includes(p)||compare(v,'v2.02.34')<0)return h;
 // 2026-12-31 첫 방문 둘러보기 자산 태그는 이력 비교 전에 제거한다.
 h=require('./school-menu-contract.cjs').beforeMenu(h).replace('<link rel="stylesheet" href="styles/beagu-first-visit-tour-v1.css?v=20270101-tour2">','').replace('<script defer src="js/beagu-first-visit-tour-v1.js?v=20270101-tour2"></script>\n','').replace('<script defer src="js/beagu-dwell-ball-v1.js?v=20270103-dwell5"></script>\n','');
 // 2027-01-01 게임 입장 통일 — 세 게임 공용 시작 문구 자산 두 줄은 이력 비교 전에 제거한다.
 h=h.replace('<link rel="stylesheet" href="styles/arcade-game-entry-v1.css?v=20270101-gameentry1">\n','').replace('<script src="js/arcade-game-entry-v1.js?v=20270101-gameentry1"></script>\n','');
 const edits=[
  ["<link rel=\"stylesheet\" href=\"styles/beagu-page-layout-v1.css\">\n", [
   "<link rel=\"stylesheet\" href=\"styles/teacher-run-semester-v1.css?v=20270101-gameentry1\">\n"
  ].join(""), "", "</head>\n"],
  ["<script src=\"js/run4-official-client-v1.js?v=12309-session\"></script>\n", [
   "<script src=\"js/teacher-run-cast-v2.js?v=20270101-gamefun1\"></script>\n",
   "<script src=\"js/teacher-run-semester-v1.js?v=20270101-gamefun1\"></script>\n",
   "<script src=\"js/teacher-run-stars-v1.js?v=20270101-gamefun1\"></script>\n",
   "<script src=\"js/teacher-run-semester-ui-v1.js?v=20270101-gamefun1\"></script>\n"
  ].join(""), "", "<script>\n"],
  ["}\n", [
   "const classicTitle = document.title;\n",
   "let semester = null;\n",
   "function enterSemester(){\n",
   " const gate = $(\"teacher-run-protected\"), school = schoolPicker.get();\n",
   " if (gate.hidden || recordingMode || state !== \"ready\" || !school?.eligible || semester) return;\n",
   " const full = document.querySelector(\"[data-arcade-fullscreen-button]\");\n",
   " const stage = canvas.closest(\".stage\");\n",
   " if(!full || !stage || !document.createElement(\"canvas\").getContext(\"2d\")){\n",
   "  $(\"overlayDesc\").textContent=\"이 브라우저에서는 별빛교직을 열 수 없어요. 기본 게임을 이용해 주세요.\";\n",
   "  return;\n",
   " }\n",
   " state = \"semester\";\n",
   " schoolPicker.setLocked(true);\n",
   " $(\"how\").disabled = true;\n",
   " if(soundOn) bgm.unlock();\n",
   " semester = window.TeacherSemesterUI.open({\n",
   "  stage,gate,school,full,\n",
   "  music(active,index){bgm.setStage(index);bgm.setBoss(null);bgm.sync(active && soundOn);},\n",
   "  leave(){\n",
   "   semester = null;\n",
   "   $(\"how\").disabled = false;\n",
   "   last = performance.now();\n",
   "   intro();\n",
   "   if(!gate.hidden) $(\"semester-entry\")?.focus({preventScroll:true});\n",
   "  }\n",
   " });\n",
   "}\n"
  ].join(""), "", "function intro(){\n"],
  [" const desc=ready?selected.school_name+\" · \"+difficultyName[selected.difficulty]:\n", [
   "   selected?\"2026년 조사 참여 후 시작 가능\":(window.ArcadeGameEntry?window.ArcadeGameEntry.COPY.difficultyNote:\"\");\n",
   " const latest = !recordingMode && window.TeacherSemesterUI && getComputedStyle(document.documentElement).getPropertyValue(\"--semester-ready\").trim()===\"2\";\n",
   " document.title = latest ? \"별빛교직 · 험난한 교직생활 | 배구지수\" : classicTitle;\n",
   " const startLabel = window.ArcadeGameEntry ? window.ArcadeGameEntry.primaryLabel(selected) : ready?\"▶ 이 학교로 시작\":selected?\"🏫 다른 학교 검색\":\"🏫 학교 선택하기\";\n",
   " const classicStart = ()=>{document.title = classicTitle;return start();};\n",
   " const primary = {label:startLabel,\n",
   "   action:()=>{if(!ready){if(selected)return schoolPicker.resetForChange();return schoolPicker.focus();}return classicStart();}};\n",
   " const actions = latest && ready ? [\n",
   "   {label:startLabel,detail:\"별빛교직 · 최신\",action:enterSemester},\n",
   "   {label:\"기존 티쳐런으로 놀기\",action:classicStart}\n",
   " ] : [primary];\n",
   " message(latest?\"험난한 교직생활 · 별빛교직\":\"험난한 교직생활 — 정년까지 살아남아라\",desc,actions,\"🏫\");\n",
   " const choices=$(\"choices\");\n",
   " if(latest && ready){\n",
   "  const first=choices.firstElementChild;\n",
   "  first.id=\"semester-entry\";\n",
   "  first.classList.add(\"term-entry\");\n",
   "  first.setAttribute(\"aria-label\",\"▶ 이 학교로 시작 · 별빛교직\");\n",
   "  const classic=choices.children[1];\n",
   "  classic.id=\"classic-entry\";\n",
   "  classic.classList.add(\"term-classic-link\");\n",
   "  classic.setAttribute(\"aria-label\",\"기존 티쳐런으로 놀기\");\n",
   " }\n",
   " schoolPicker.attachRecommendation(choices);\n",
   " if(latest && !ready){\n",
   "  const option = document.createElement(\"span\");\n",
   "  option.className=\"term-teaser\";\n",
   "  option.textContent=\"학교를 고르면 별빛교직과 기존 티쳐런을 즐길 수 있어요.\";\n",
   "  choices.append(option);\n",
   " }\n"
  ].join(""), [
   "   selected?\"2026년 조사 참여 후 시작 가능\":\"\";\n",
   " message(\"험난한 교직생활 — 정년까지 살아남아라\",desc,[\n",
   "  {label:ready?\"▶ 이 학교로 시작\":selected?\"🏫 다른 학교 검색\":\"🏫 학교 선택하기\",\n",
   "   action:()=>ready?start():schoolPicker.focus()}\n",
   " ],\"🏫\");\n",
   " schoolPicker.attachRecommendation($(\"choices\"));\n"
  ].join(""), "}\n"],
  ["function tick(t){\n", [
   " if(semester){\n",
   "  try {semester.frame(t);}\n",
   "  catch(error){\n",
   "   console.error(\"별빛교직 화면 오류\",error);\n",
   "   semester?.close();\n",
   "   $(\"overlayDesc\").textContent=\"화면을 표시할 수 없어 별빛교직을 종료했어요. 기본 게임을 이용할 수 있어요.\";\n",
   "  }\n",
   "  requestAnimationFrame(tick);return;\n",
   " }\n"
  ].join(""), "", " bgm.setStage(state===\"starting\"||state===\"ready\"?0:stage);\n"]
 ];
 return reverseExact(h,edits.map(([left,current,prior,right])=>[left+current+right,left+prior+right]));
}
// 2027-01-01 게임 입장 통일 — 선생님배구(컴퓨터 대결)의 검수된 입장 문구 변경만 되돌린다.
// 2027-01-01 선생님배구 재미 개선(효과음·판정/파티클·배너) — 컴퓨터 대결 화면의 검수된 연출 변경만 되돌린다.
const GAME_ENTRY_VOLLEY_FUN_REVERSE=[
 ["<script src=\"js/volley-touch-v1.js?v=11111\"></script>\n<script src=\"js/volley-fx-v1.js?v=20270101-volleyfun1\"></script>\n","<script src=\"js/volley-touch-v1.js?v=11111\"></script>\n"],
 ["  let soundOn=true,audioContext=null;\n  try{const setting=localStorage.getItem(SOUND_KEY);if(setting!==null)soundOn=setting===\"1\";}catch(e){}\n  // 2027-01-01 선생님배구 효과음(WebAudio 합성) — 1:1 대결과 같은 소리 모듈. 프레젠테이션 전용.\n  const volleySfx=window.BeaguVolleySfx?window.BeaguVolleySfx.create({getContext:()=>bgm.getContext(),isEnabled:()=>soundOn,persist:false}):null;\n  function playSfx(name){try{if(volleySfx)volleySfx.play(name);}catch(e){}}\n  function setBanner(text,kind){state.banner={text,kind:kind||\"info\"};state.bannerFrames=64;}\n  function spawnSparks(x,y,kind){\n    const count=kind===\"super\"?26:kind===\"spike\"?18:kind===\"perfect\"?12:6;\n    for(let i=0;i<count;i++){const angle=Math.random()*Math.PI*2,speed=(kind===\"super\"?7.2:kind===\"spike\"?5.6:3.6)*(.5+Math.random());\n      state.sparks.push({x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-1.4,life:16+Math.floor(Math.random()*14),max:30,size:3+Math.random()*4,\n        color:kind===\"perfect\"?\"#fff6a8\":kind===\"super\"?\"#ffb347\":\"#ffe27a\"});}\n    if(state.sparks.length>90)state.sparks.splice(0,state.sparks.length-90);\n  }\n","  let soundOn=true,audioContext=null;\n  try{const setting=localStorage.getItem(SOUND_KEY);if(setting!==null)soundOn=setting===\"1\";}catch(e){}\n"],
 ["  function unlockSound(){if(soundOn)audioContext=bgm.unlock();try{if(volleySfx)volleySfx.unlock();}catch(e){}}","  function unlockSound(){if(soundOn)audioContext=bgm.unlock();}"],
 ["  function spikeSound(superSpike=false){\n    if(volleySfx){volleySfx.play(superSpike?\"super\":\"spike\");return;}\n    tone(superSpike?470:310,superSpike?.22:.14,\"sawtooth\",superSpike?.063:.038,0,superSpike?105:145);\n    tone(superSpike?730:490,.12,\"triangle\",.038,.035,superSpike?1100:720);\n  }","  function spikeSound(superSpike=false){\n    tone(superSpike?470:310,superSpike?.22:.14,\"sawtooth\",superSpike?.063:.038,0,superSpike?105:145);\n    tone(superSpike?730:490,.12,\"triangle\",.038,.035,superSpike?1100:720);\n  }"],
 ["    rescueUsed:false,qualityText:\"\",qualityFrames:0,winCheer:\"\",\n    banner:null,bannerFrames:0,scorePop:\"\",scorePopFrames:0,rallyHits:0,sparks:[] };","    rescueUsed:false,qualityText:\"\",qualityFrames:0,winCheer:\"\" };"],
 ["    setStatus(\"\");spikeSound(true);spawnSparks(ball.x,ball.y,\"super\");syncSpecialHUD();return true;","    setStatus(\"\");spikeSound(true);syncSpecialHUD();return true;"],
 ["    hitBall.shadowFrames=12;hitBall.shadowColor=\"#257d84\";\n    tone(540,.09,\"triangle\",.03);playSfx(incoming?\"block\":\"toss\");\n    return true;","    hitBall.shadowFrames=12;hitBall.shadowColor=\"#257d84\";\n    tone(540,.09,\"triangle\",.03);\n    return true;"],
 ["      state.bossWarnFrames=currentDifficulty===\"extreme\"?39:32;\n      state.bossCooldownFrames=currentDifficulty===\"extreme\"?190:250;\n      playSfx(\"warn\");","      state.bossWarnFrames=currentDifficulty===\"extreme\"?39:32;\n      state.bossCooldownFrames=currentDifficulty===\"extreme\"?190:250;"],
 ["    if(precise){\n      state.qualityText=\"✨ PERFECT HIT!\";\n      state.qualityFrames=27;\n      state.impactFrames=Math.max(state.impactFrames,12);\n      state.impactX=ball.x;state.impactY=ball.y;\n      tone(920,.085,\"triangle\",.04);playSfx(\"perfect\");spawnSparks(ball.x,ball.y,\"perfect\");\n    }","    if(precise){\n      state.qualityText=\"✨ PERFECT HIT!\";\n      state.qualityFrames=27;\n      state.impactFrames=Math.max(state.impactFrames,12);\n      state.impactX=ball.x;state.impactY=ball.y;\n      tone(920,.085,\"triangle\",.04);\n    }"],
 ["      ball.trail.length=0;\n      spikeSound(false);\n      if(bossStrike)playSfx(\"super\");\n      spawnSparks(ball.x,ball.y,bossStrike?\"super\":\"spike\");\n    }else{\n      tone(p.side===\"left\"?440:390,.07,\"triangle\",.023);\n      playSfx(p.side===\"left\"?\"receive\":\"toss\");\n    }\n    state.rallyHits+=1;\n    if (spike) { state.flash=9;state.spikes+=1; }","      ball.trail.length=0;\n      spikeSound(false);\n    }else{\n      tone(p.side===\"left\"?440:390,.07,\"triangle\",.023);\n    }\n    if (spike) { state.flash=9;state.spikes+=1; }"],
 ["    if (Math.abs(ball.x - NET_X) < NET_W / 2 + R && ball.y + R >= NET_TOP && ball.y - R < FLOOR) {\n      if(state.phase===\"playing\")playSfx(\"net\");\n      if (previousY + R <= NET_TOP + 4 && ball.vy > 0) {","    if (Math.abs(ball.x - NET_X) < NET_W / 2 + R && ball.y + R >= NET_TOP && ball.y - R < FLOOR) {\n      if (previousY + R <= NET_TOP + 4 && ball.vy > 0) {"],
 ["  function step() {\n    if(state.phase===\"paused\")return;\n    // 2027-01-01 연출 전용 타이머(배너·점수 팝·파티클) — 점수·물리와 무관.\n    if(state.bannerFrames>0)state.bannerFrames--;\n    if(state.scorePopFrames>0)state.scorePopFrames--;\n    if(state.sparks.length){\n      for(const spark of state.sparks){spark.x+=spark.vx;spark.y+=spark.vy;spark.vy+=.34;spark.vx*=.985;spark.life--;}\n      state.sparks=state.sparks.filter(spark=>spark.life>0);\n    }","  function step() {\n    if(state.phase===\"paused\")return;"],
 ["    state.hitStopFrames=0;state.impactFrames=0;state.bossWarnFrames=0;\n    state.rallyHits=0;\n    ball.trail.length=0;\n    activeBalls.length=1;","    state.hitStopFrames=0;state.impactFrames=0;state.bossWarnFrames=0;\n    ball.trail.length=0;\n    activeBalls.length=1;"],
 ["    state.phase=\"playing\";state.winner=\"\";state.message=\"\";state.flash=0;\n    resetPositions();playSfx(\"serve\");","    state.phase=\"playing\";state.winner=\"\";state.message=\"\";state.flash=0;\n    resetPositions();"],
 ["    if(leftWins&&cheerMilestones[state.leftScore]){\n      tone(660,.09,\"triangle\",.03);\n      tone(880,.13,\"triangle\",.03,.1);\n    }else tone(leftWins?760:340,.12,leftWins?\"triangle\":\"sawtooth\",.038);\n    playSfx(leftWins?\"point\":\"against\");\n    state.scorePop=leftWins?\"+\"+POINT_GAIN:\"−\"+POINT_LOSS;state.scorePopFrames=48;\n    if(leftWins&&state.winStreak>=2)setBanner(\"🔥 \"+state.winStreak+\"연속 득점!\",\"streak\");\n    else if(state.leftScore===24)setBanner(\"🏁 매치포인트!\",\"match\");\n    else if(state.rightScore===24)setBanner(\"⚠ 상대 매치포인트!\",\"warn\");\n    if(state.leftScore===24||state.rightScore===24)playSfx(\"warn\");\n    if(leftWins&&state.leftScore>=20)state.flash=Math.max(state.flash,17);","    if(leftWins&&cheerMilestones[state.leftScore]){\n      tone(660,.09,\"triangle\",.03);\n      tone(880,.13,\"triangle\",.03,.1);\n    }else tone(leftWins?760:340,.12,leftWins?\"triangle\":\"sawtooth\",.038);\n    if(leftWins&&state.leftScore>=20)state.flash=Math.max(state.flash,17);"],
 ["    if(won){tone(660,.17,\"triangle\",.06);tone(880,.18,\"triangle\",.05,.14);}\n    else tone(early?470:240,.18,\"triangle\",.035);\n    playSfx(won?\"win\":\"lose\");\n    setBanner(won?\"🏆 승리!\":\"💪 아쉬운 패배 — 다음 판에!\",won?\"win\":\"lose\");state.bannerFrames=110;","    if(won){tone(660,.17,\"triangle\",.06);tone(880,.18,\"triangle\",.05,.14);}\n    else tone(early?470:240,.18,\"triangle\",.035);"],
 ["      textLabel(state.flash>18?\"⚡ SUPER SPIKE!\":\"⚡ SPIKE!\",clamp(left.x+85,115,W-115),left.y-115,25,\"#a94b27\",\"center\",250);\n    }\n    // 2027-01-01 타격·분위기 연출(파티클·점수 팝·스트릭/매치포인트 배너·랠리 수) — 그림만 바꾼다.\n    for(const spark of state.sparks){\n      ctx.save();ctx.globalAlpha=Math.max(0,Math.min(1,spark.life/spark.max+.15));ctx.fillStyle=spark.color;\n      ctx.fillRect(spark.x-spark.size/2,spark.y-spark.size/2,spark.size,spark.size);ctx.restore();\n    }\n    if(state.rallyHits>=3&&state.phase===\"playing\"){\n      ctx.save();ctx.globalAlpha=.9;ctx.fillStyle=\"rgba(12,42,68,.72)\";\n      ctx.beginPath();ctx.roundRect(W/2-62,H-26,124,22,11);ctx.fill();\n      textLabel(\"🔥 랠리 \"+state.rallyHits+\"회\",W/2,H-10,14,\"#fff3c4\",\"center\",110);ctx.restore();\n    }\n    if(state.scorePopFrames>0){\n      const age=48-state.scorePopFrames,t=Math.min(1,age/8),fade=Math.min(1,state.scorePopFrames/14);\n      ctx.save();ctx.globalAlpha=fade;ctx.translate(W/2,176-t*26);ctx.scale(1+.32*Math.sin(t*Math.PI/2),1+.32*Math.sin(t*Math.PI/2));\n      textLabel(state.scorePop,0,0,38,state.scorePop.startsWith(\"+\")?\"#ffe27a\":\"#ff9aa8\",\"center\",260);ctx.restore();\n    }\n    if(state.banner&&state.bannerFrames>0){\n      const age=64-state.bannerFrames,t=Math.min(1,age/7),fade=Math.min(1,state.bannerFrames/12);\n      const color=state.banner.kind===\"warn\"?\"#ffd0d6\":state.banner.kind===\"lose\"?\"#dce9ff\":\"#fff3c4\";\n      const bg=state.banner.kind===\"warn\"?\"rgba(120,28,48,.86)\":state.banner.kind===\"win\"?\"rgba(24,84,70,.9)\":\"rgba(12,42,68,.86)\";\n      ctx.save();ctx.globalAlpha=fade;ctx.translate(W/2,104);ctx.scale(.82+.18*t,.82+.18*t);\n      ctx.fillStyle=bg;ctx.beginPath();ctx.roundRect(-220,-30,440,60,18);ctx.fill();\n      ctx.strokeStyle=\"rgba(255,255,255,.35)\";ctx.lineWidth=2;ctx.stroke();\n      textLabel(state.banner.text,0,10,27,color,\"center\",410);ctx.restore();\n    }\n    // The ready-state message and action now share one accessible HTML card.","      textLabel(state.flash>18?\"⚡ SUPER SPIKE!\":\"⚡ SPIKE!\",clamp(left.x+85,115,W-115),left.y-115,25,\"#a94b27\",\"center\",250);\n    }\n    // The ready-state message and action now share one accessible HTML card."],
 ["  window.addEventListener(\"pagehide\",()=>{try{if(volleySfx)volleySfx.close();}catch(e){}});\n  syncUI();\n  render();\n  requestAnimationFrame(frame);\n})();","  syncUI();\n  render();\n  requestAnimationFrame(frame);\n})();"],
];
function reverseGameEntryVolley(h){
 const lines=[
  '<link rel="stylesheet" href="styles/arcade-game-entry-v1.css?v=20270101-gameentry1">\n',
  '<script src="js/arcade-game-entry-v1.js?v=20270101-gameentry1"></script>\n'
 ];
 for(const line of lines){assert.equal(h.split(line).length,2,'one reviewed game-entry asset line');h=h.replace(line,'');}
 h=reverseExact(h,[
  ['    const entry=window.ArcadeGameEntry;\n    readyDetail.textContent=entry?entry.detail(chosen):\n      (chosen?.eligible?(diffName[chosen.difficulty]||"")+" · 준비 완료":\n      chosen?"2026년 조사 참여 후 시작 가능":"게임 난이도는 고른 학교가 정합니다.");\n    readyDetail.hidden=!readyDetail.textContent;\n    if(entry)entry.applyButton(schoolChooseButton,chosen);\n    else{\n      schoolChooseButton.textContent=chosen?.eligible?"▶ 이 학교로 시작":chosen?"🏫 다른 학교 검색":"🏫 학교 선택하기";\n      schoolChooseButton.setAttribute("aria-label",chosen?.eligible?"선택한 학교로 게임 시작":"학교 선택하기");\n    }\n',
   '    readyDetail.textContent=chosen?.eligible?(diffName[chosen.difficulty]||"")+" · 준비 완료":\n      chosen?"2026 배구지수 조사 참여 후 시작할 수 있습니다.":"";\n    readyDetail.hidden=!readyDetail.textContent;\n    schoolChooseButton.textContent=chosen?.eligible?"▶ 이 학교로 시작하기":chosen?"🏫 다른 학교 검색":"🏫 학교 선택하기";\n    schoolChooseButton.setAttribute("aria-label",chosen?.eligible?"선택한 학교로 게임 시작하기":"학교 선택하기");\n'],
  ['state.phase === "ready" ? (entry?entry.primaryLabel(chosen):"▶ 이 학교로 시작") : "⏹ 여기까지 기록"','state.phase === "ready" ? "▶ 시작" : "⏹ 여기까지 기록"']
 ]);
 return reverseExact(h,GAME_ENTRY_VOLLEY_FUN_REVERSE);
}
function stripTrophyHud(h,p,v){
 h=reverseSemesterEntry(h,p,v);
 if(p==='teacher-volleyball.html')h=reverseGameEntryVolley(h);
 h=reverseMenuBootPins(h,v);h=priorGameLayout(h,p,v);h=stripHonorGame(h,p,v);return hasFeature('schoolGameTrophies',v)?TROPHY_HUD[p].reduce(stripExact,h):h;}
function stripHonorHome(h,v){h=stripTour(h);if(hasFeature('schoolHonorHall',v))h=reverseExact(reverseClearCourtAssets(h,'home',v),HONOR_HOME_REVERSE);return hasFeature('schoolParticipationHonor',v)?["<link rel=\"stylesheet\" href=\"styles/beagu-honor-v12311.css?v=12310-split1\">\n","<script src=\"js/beagu-honor-core-v12310.js?v=12310-split1\"></script>\n","<script src=\"js/beagu-honor-data-v12311.js?v=12310-split1\"></script>\n","<script src=\"js/beagu-honor-ui-v12311.js?v=12310-split1\"></script>\n"].reduce(stripExact,h):h;}
function stripTrophyHome(h,v){h=stripTour(h);h=reverseMenuBootPins(h,v);h=stripHonorHome(h,v);if(!hasFeature('schoolGameTrophies',v))return h;h=stripExact(h,"<link rel=\"stylesheet\" href=\"styles/beagu-game-medals-v12304.css?v=12304\">\n");const block="  <script src=\"js/beagu-game-rank-reader-v12304.js?v=12304\"></script>\n<script src=\"js/beagu-game-rank-snapshot-v12304.js?v=12304\"></script>\n<script src=\"js/beagu-game-medals-v12304.js?v=12304\"></script>\n<script src=\"js/beagu-game-medal-placement-v12304.js?v=12304\"></script>\n<script src=\"js/beagu-game-rank-ui-v12304.js?v=12304\"></script>\n<script src=\"js/school-search-card-v1.js?v=12304\"></script>";assert.equal(h.split(block).length,2);return h.replace(block,"  <script src=\"js/school-search-card-v1.js?v=11800-ui1\"></script>");}
function schoolTrophyServerSource(p,v){return hasFeature('schoolGameTrophies',v)&&p==='supabase/functions/arcade-leaderboard/index.ts';}
// v2.02.32 로컬 배치 30차: 볼리 토스 명예의 전당(기기 기록) — arcade-history-v1.js 에 더한 세 곳만 되돌린다.
const BOLLY_TOSS_HALL_REVERSE=Object.freeze([[" const GAMES={volleyball_25:\"🏐 선생님배구 역대 기록\",teacher_run_retirement:\"🎒 험난한 교직생활 기록\",bolly_toss:\"🐱 볼리 토스 최고 기록\"};", " const GAMES={volleyball_25:\"🏐 선생님배구 역대 기록\",teacher_run_retirement:\"🎒 험난한 교직생활 기록\"};"], [" (game===\"volleyball_25\"?$(\"tabVolley\"):game===\"teacher_run_retirement\"?$(\"tabRun\"):$(\"tabToss\")).setAttribute(\"aria-current\",\"page\");", " (game===\"volleyball_25\"?$(\"tabVolley\"):$(\"tabRun\")).setAttribute(\"aria-current\",\"page\");"], [" // v2.02.32: 볼리 토스는 서버 순위가 아니라 이 기기에 저장된 최고 토스 기록(TOP 10)을 명예의 전당으로 보여 준다.\n function tossHall(){try{const a=JSON.parse(localStorage.getItem(\"beagu-bolly-toss-hall-v1\")||\"[]\");if(!Array.isArray(a))return[];return a.filter(x=>x&&Number.isSafeInteger(x.hits)&&x.hits>=1).map(x=>({hits:x.hits,at:typeof x.at===\"string\"?x.at:\"\"})).sort((p,q)=>q.hits-p.hits||String(p.at).localeCompare(String(q.at))).slice(0,10);}catch(_){return[];}}\n function loadTossHall(){\n  const toolbar=selector?selector.closest(\".history-toolbar\"):null;if(toolbar)toolbar.hidden=true;\n  $(\"historyScope\").textContent=\"이 기기의 기록 · 높은 토스 순\";$(\"pageInfo\").textContent=\"이 기기 기록\";prev.disabled=true;next.disabled=true;\n  list.replaceChildren();const rows=tossHall();\n  if(!rows.length){list.append(el(\"div\",\"history-empty\",\"아직 이 기기에 저장된 볼리 토스 기록이 없어요. 「플레이 → 볼리 토스」에서 한 판을 끝내면 여기에 쌓여요.\"));return;}\n  for(const [i,r] of rows.entries()){\n   const card=el(\"article\",\"history-record\"),head=el(\"div\",\"history-record-head\"),about=el(\"div\"),score=el(\"div\",\"history-score\",number(r.hits)+\"회\");\n   about.append(el(\"span\",\"history-status\",\"이 기기 기록 \"+(i+1)+\"위\"),el(\"h2\",\"history-school\",\"볼리 토스\"),el(\"div\",\"history-meta\",date(r.at)));\n   head.append(about,score);card.append(head);\n   const details=el(\"details\"),summary=el(\"summary\",\"\",\"기록 상세 보기\"),stats=el(\"div\",\"history-details\");\n   statistic(stats,\"토스 횟수\",number(r.hits)+\"회\");statistic(stats,\"기록 시각\",date(r.at));\n   details.append(summary);if(stats.childElementCount)details.append(stats);card.append(details);list.append(card);\n  }\n }\n async function load(){\n  if(game===\"bolly_toss\"){syncUrl();loadTossHall();return;}\n  const token=++requestId;", " async function load(){\n  const token=++requestId;"]]);
function stripTrophyHistory(h,v){h=stripTour(h);
 // v2.02.43(2027-01-01) 명예의 전당 개편 — 학교별 TOP 10 상시 펼침·?game= 분야 자동 선택·볼리 토스 최고기록 축·군더더기 삭제.
 //   개편 직전(08eb32bf) js/arcade-history-v1.js 를 fixtures 에 고정 보존하고, 기존 승인 diff 복원은 그 파일에 적용한다.
 if(h.includes("v20270101 · 명예의 전당 정리"))h=fs.readFileSync(path.join(__dirname,'../fixtures/arcade-history-v1-20261231.js'),'utf8');
 for(const [from,to] of BOLLY_TOSS_HALL_REVERSE){if(h.includes(from)){assert.equal(h.split(from).length,2,'reviewed bolly toss hall delta');h=h.replace(from,()=>to);}}if(!hasFeature('schoolGameTrophies',v))return h;const block=" let schoolPanel=null;\n function schoolRank(){\n  if(schoolPanel)return;\n  schoolPanel=window.BeaguGameRankPanel.mount({\n   host:$(\"schoolRankList\"),scope:$(\"schoolRankScope\"),initial:params.get(\"rank\")||\"total\",\n   read:async()=>{\n    // Contract must be enabled by the approved server; no legacy score estimation.\n    if(typeof window.BeaguOfficialSchoolRankReader!==\"function\")throw Error(\"OFFICIAL_RANK_NOT_ENABLED\");\n    return window.BeaguOfficialSchoolRankReader();\n   },\n   onChange:key=>{const u=new URL(location.href);u.searchParams.set(\"rank\",key);history.replaceState(null,\"\",u);}\n  });\n }\n $(\"schoolRankPanel\").addEventListener(\"toggle\",()=>{if($(\"schoolRankPanel\").open)schoolRank();});\n if($(\"schoolRankPanel\").open)schoolRank();";assert.equal(h.split(block).length,2,'exactly one approved school rank panel');return h.replace(block," async function schoolRank(){\n  const host=$(\"schoolRankList\");try{\n   const res=await fetch(API+\"?game=\"+encodeURIComponent(game)+\"&school_rank=1\",{cache:\"no-store\"});\n   if(!res.ok)throw Error(\"unavailable\");const data=await res.json();\n   if(!Array.isArray(data.schoolTop10))throw Error(\"invalid\");host.replaceChildren();\n   for(const [i,r] of data.schoolTop10.entries()){\n    const line=el(\"div\",\"history-school-rank\");line.append(el(\"strong\",\"\",String(i+1)+\". \"+(r.school_name||\"학교 미등록\")),el(\"span\",\"\",number(r.points)+\" P\"));\n    if(game===\"volleyball_25\"){const w=Number(r.wins)||0,l=Number(r.losses)||0;line.append(el(\"small\",\"\",w+\"승 \"+l+\"패 · \"+(w+l?(w/(w+l)*100).toFixed(1)+\"%\":\"승률 —\")+\" · 중도 \"+number(r.stopped)+\" · 미확인 \"+number(r.unknown)));}\n    host.append(line);\n   }if(!data.schoolTop10.length)host.textContent=\"보존된 학교 기록이 없습니다.\";\n  }catch(_){host.textContent=\"학교별 누적 랭킹은 기록 보존 기능 활성화 후 제공됩니다.\";}\n }\n $(\"schoolRankPanel\").addEventListener(\"toggle\",()=>{if($(\"schoolRankPanel\").open)void schoolRank();});");}
function schoolRankServerSource(p,v){return hasFeature('schoolRankedSorts',v)&&['supabase/functions/beagu-level-api/index.ts','supabase/sql/v12306-school-percentile-rank-approval-only.sql'].includes(p);}
function registeredMbtiServerSource(p,v){
 if(hasFeature('registeredSchoolMbti',v)&&['supabase/functions/beagu-school-culture-v1/index.ts','supabase/functions/beagu-2026-review-admin/index.ts','supabase/functions/_shared/mbti-edited-private-aggregate-r6f.mjs','supabase/functions/_shared/mbti-edited-source.mjs','supabase/functions/_shared/mbti-edited-transaction.mjs'].includes(p))return true;
 // v1.28.01 review-only candidate files, not authorization for live publication.
 // Keep the exact-path allowlist and verify that the candidate route remains disabled.
 if(compare(v,'v1.28.01')<0||![
  'supabase/functions/_shared/mbti-aggregate-candidate-v12801.mjs',
  'supabase/functions/_shared/mbti-reviewed-projection-candidate-v12801.mjs',
  'supabase/functions/_shared/mbti-aggregate-review-admin-candidate-v12801.mjs'
 ].includes(p))return false;
 const root=path.resolve(__dirname,'../..');
 const edge=fs.readFileSync(path.join(root,'supabase/functions/beagu-school-culture-v1/index.ts'),'utf8');
 const browser=fs.readFileSync(path.join(root,'js/mbti-evidence-page-v12801.mjs'),'utf8');
 if(compare(v,'v1.28.05.01')>=0){
  // Legacy review candidates remain unused; only the authenticated registered cohort reader is enabled.
  assert.doesNotMatch(edge,/import[^\n]*mbti-(?:aggregate-candidate|reviewed-projection-candidate|aggregate-review-admin-candidate)/);
  assert.match(edge,/if\(Number\(session\.access_level\)!==2\|\|!session\.identity_visitor_id\)return send\(origin,\{error:'LEVEL_REQUIRED'\},403\)/);
  assert.match(edge,/admin\.rpc\('beagu_2026_edited_mbti_read_r6e',\{p_token_sha256:digest,p_ids:\[\]\}\)/);
  assert.match(edge,/Cache-Control':'no-store'/);
  assert.match(browser,/const ENABLE_REVIEW_VIEW=true;/);
 }else{
  assert.match(edge,/const AGGREGATE_REVIEW_ENABLED=false;/,'candidate API must stay disabled');
  assert.match(browser,/const ENABLE_REVIEW_VIEW=false;/,'candidate view must stay disabled');
 }
 return true;
}
function surveyDetailServerSource(p,v){return hasFeature("surveyParticipationDetail",v)&&p==="supabase/functions/beagu-2026-public-count-ingest/index.ts";}
function participationHonorServerSource(p,v){return hasFeature('schoolParticipationHonor',v)&&['supabase/functions/_shared/honor-approved-membership-v12311.mjs','supabase/functions/_shared/honor-rpc-reader-v12311.mjs','supabase/functions/_shared/read-shield-v1.mjs'].includes(p);}
function boundedSchoolReadServerSource(p,v){return hasFeature('boundedSchoolReads',v)&&['supabase/functions/_shared/read-admission-v12602.mjs','supabase/functions/_shared/read-reference-inflight-v12602.mjs','supabase/functions/_shared/office-directory-inflight-v12602.mjs','supabase/functions/_shared/search-housing-batch-v12602.mjs'].includes(p);}
// DEV-0612: only the exact reviewed home insertion and two existing Edge entrypoints.
// All other historical home bytes and server-path constraints stay in force.
const DISCOVERY_HOME=[
  "<section id=\"beaguTodaySchoolFeed\" aria-labelledby=\"todaySchoolTitle\"><h2 id=\"todaySchoolTitle\">오늘의 학교</h2><p class=\"discovery-description\">선생님들이 함께 살펴본 학교를 만나보세요.</p><ul class=\"discovery-list\" aria-label=\"오늘의 추천 학교\"></ul><p class=\"discovery-status\" role=\"status\">방문 기록을 확인하는 중입니다.</p></section>\n",
  "<link rel=\"stylesheet\" href=\"styles/school-discovery-v1.css?v=20261208\">\n",
  "<script defer src=\"js/today-school-feed-v1.js?v=20261209-rollover\"></script>\n"
];
function stripDiscoveryHome(h,v){return hasFeature('schoolDiscoveryFeed',v)?DISCOVERY_HOME.reduce(stripExact,h):h;}
function schoolDiscoveryServerSource(p,v){return hasFeature('schoolDiscoveryFeed',v)&&['supabase/functions/beagu-school-culture-v1/index.ts','supabase/functions/beagu-school-interest-v1/index.ts'].includes(p)||hasFeature('personalSchoolFeed',v)&&p==='supabase/functions/_shared/discovery-pattern-v1.mjs';}
module.exports={reverseGameEntryVolley,stripDiscoveryHome,schoolDiscoveryServerSource,normalizeScriptCacheKey,boundedSchoolReadServerSource,stripFreeCourt,stripHonorGame,participationHonorServerSource,surveyDetailServerSource,registeredMbtiServerSource,schoolRankServerSource,stripTrophyHistory,stripTrophyHud,stripTrophyHome,schoolTrophyServerSource,MILESTONES,compare,hasFeature,validateCandidate,assertEditionReadGate,editionGeographySource};
