const assert=require('node:assert/strict'),fs=require('node:fs');const read=p=>fs.readFileSync(p,'utf8');
const html=read('games.html');assert.equal((html.match(/data-game=/g)||[]).length,5);assert.equal((html.match(/data-status="available"/g)||[]).length,3);assert.equal((html.match(/data-status="coming-soon"/g)||[]).length,2);
for(const [game,link,history] of [['volleyball',require('./helpers/release-contract.cjs').compare(JSON.parse(read('release-info.json')).version,'v1.29.07.03')>=0?'teacher-volleyball-duel.html':'teacher-volleyball.html','volleyball_25'],['survival','teacher-run.html','teacher_run_retirement']]){const card=html.match(new RegExp('<article[^>]*data-game="'+game+'"[\\s\\S]*?</article>'))[0];assert.ok(card.includes('href="'+link+'"'));assert.ok(card.includes('arcade-history.html?game='+history));assert.ok(fs.existsSync(link))}
for(const game of ['schoolband']){const card=html.match(new RegExp('<article[^>]*data-game="'+game+'"[\\s\\S]*?</article>'))[0];assert.match(card,/입장 불가/);assert.doesNotMatch(card,/<a\b|<button\b|<iframe\b/)}
// v2.02.30d: Lv.2 전용 게임 「볼리 토스」 — 다른 게임과 같은 표지 형식의 카드 하나, PLAY → teacher-bolly-toss.html
{const card=html.match(/<article[^>]*data-game="bollytoss"[\s\S]*?<\/article>/)[0];assert.ok(card.includes('data-status="available"'));assert.ok(card.includes('class="playground-card playground-bollytoss"'));assert.match(card,/class="playground-level level2">Lv\.2 이상<\/span>/);assert.match(card,/>인증 필요<\/span>/);assert.ok(card.includes('<h3>볼리 토스</h3>'));assert.ok(card.includes('href="teacher-bolly-toss.html">▶️ PLAY</a>'));assert.ok(fs.existsSync('teacher-bolly-toss.html'));assert.match(read('teacher-bolly-toss.html'),/js\/beagu-game-lv2-gate-v1\.js/);assert.match(read('js\/beagu-game-lv2-gate-v1\.js'),/X-Beagu-Session/);assert.match(read('teacher-bolly-toss.html'),/js\/beagu-bolly-toss-v1\.js/)}
// v2.02.31b: Lv.3 전용 「나의 학급일지」 — 지금 플레이 목록의 개발 중 비활성 카드(입장 버튼 disabled, 링크 없음)
{const card=html.match(/<article[^>]*data-game="classdiary"[\s\S]*?<\/article>/)[0];assert.ok(card.includes('class="playground-card playground-classdiary"'));assert.ok(card.includes('data-status="coming-soon"'));assert.ok(card.includes('data-required-level="3"'));assert.match(card,/class="playground-level level3">Lv\.3 이상<\/span>/);assert.match(card,/<h3>나의 학급일지<\/h3>/);assert.match(card,/비주얼 노벨 · 교직 시뮬레이션/);assert.match(card,/개발 중 · 입장 불가/);assert.match(card,/<button type="button"[^>]* disabled[^>]*>/);assert.doesNotMatch(card,/<a\b|href=|teacher-class-diary/);assert.ok(html.indexOf('data-game="bollytoss"')<html.indexOf('data-game="classdiary"')&&html.indexOf('data-game="classdiary"')<html.indexOf('id="upcoming-title"'))}
assert.doesNotMatch(html,/teacher-class-diary[^"']*\.html|<iframe\b|<form\b/);assert.match(html,/href="games.html" aria-current="page"/);assert.equal((html.match(/id="beaguLevelState"/g)||[]).length,1);assert.match(html,/beagu-level-state-v1\.js/);assert.match(html,/beagu-participation-auth-v2\.js/);
for(const p of ["index.html","search.html","search-lv1.html","statistics.html","challenge.html","teacher-volleyball.html","teacher-run.html","arcade-history.html","levels.html","release-policy.html","survey.html"]){const s=read(p);assert.match(s,/href="games.html"/);assert.match(s,/href="statistics.html"/)}
const home=read('home.html');for(const id of ['teacher-game-title','teacher-game-frame','teacher-run-home-lock','teacher-run-frame','teacher-diary-feature'])assert.ok(!home.includes('id="'+id+'"'));
assert.match(read('teacher-run.html'),/beagu-game-lv1-gate-v1\.js/);assert.match(read('js/beagu-game-lv1-gate-v1.js'),/X-Beagu-Session/);assert.match(read('styles/beagu-playground-v1.css'),/@media\(max-width:600px\)/);
{const v=JSON.parse(read('release-info.json')).version;const candidate=JSON.parse(read('release-candidate.json')).version;const versions=JSON.parse(read('development-roadmap.json')).versions.map(x=>x.version);assert.equal(v,candidate);assert.ok(versions.includes('v1.3.0')&&versions.indexOf(v)>=versions.indexOf('v1.3.0'),'candidate includes feature release');}assert.equal(JSON.parse(read('release-info.json')).environment,'candidate');console.log('PASS: three game cards (two available), existing gates and scores, unpublished games inaccessible from hub, common navigation and version metadata');

assert.doesNotMatch(html,/게임 방법에서 조작을 확인할 수 있습니다|기존 인증 후 학교를 선택하고 게임 방법을 확인하세요/);assert.match(html,/대표할 학교를 고르고, 상대보다 먼저 25점을 내 보세요\./);assert.match(html,/24세에 임용된 선생님이 62세 정년까지 달릴 수 있도록 장애물을 피하세요\./);

assert.doesNotMatch(html,/playground-run4-preview|4\.0 검수판|4\.0 명예의 전당/);assert.match(html,/<h3>험난한 교직생활<\/h3>/);assert.doesNotMatch(html,/험난한 교직생활 [34]\.0/);assert.equal(require("./helpers/release-contract.cjs").stripHonorGame(read("teacher-run.html").replace('<script defer src="js/visit-stats.js?v=20261220-owner1"></script>\n',''),"teacher-run.html",JSON.parse(read("release-info.json")).version),read("teacher-run-4-preview.html")); // v2.02.28f: teacher-run에만 더한 visit-stats 한 줄 제외assert.match(read('teacher-run-4-preview.html'),/beagu-game-lv1-gate-v1\.js/);assert.doesNotMatch(read('teacher-run-4-preview.html'),/new window\.ArcadeLeaderboard/);

// v2.02.31b: 플레이 허브의 「나의 학급일지」는 개발 중 카드 하나뿐 — 옛 「학급일지」 게임 키·playground-diary 흔적은 없다.
assert.doesNotMatch(html,/data-game="diary"|playground-diary/);
assert.equal((html.match(/학급일지/g)||[]).length,3); // 제목 + 설명 한 줄 + 입장 버튼 aria-label
assert.doesNotMatch(home,/teacher-diary|class-diary|학급일지/);

if(require('./helpers/release-contract.cjs').compare(JSON.parse(read('release-info.json')).version,'v1.29.07.03')>=0){const card=html.match(/<article[^>]*data-game="volleyball"[\s\S]*?<\/article>/)[0],duel=read('teacher-volleyball-duel.html');const entryUnified=require("./helpers/release-contract.cjs").compare(JSON.parse(read("release-info.json")).version,"v1.29.07.08")>=0;assert.ok(card.includes('href="teacher-volleyball-duel.html">'+(entryUnified?"▶️ PLAY":"게임 시작")+'</a>'));if(entryUnified){assert.match(card,/class="playground-multiplayer"[^>]*>다른 사람과 대결<\/span>/);assert.equal((html.match(/class="playground-primary"[^>]*>▶️ PLAY<\/a>/g)||[]).length,3);assert.doesNotMatch(html,/게임 시작<\/a>/);assert.match(read("styles/beagu-playground-v1.css"),/\.playground-multiplayer\{/);}assert.doesNotMatch(card,/playground-duel|친구·랜덤 대결/);assert.equal((card.match(/<a\b/g)||[]).length,2);assert.match(duel,/href="teacher-volleyball\.html"/);assert.match(duel,/id="school-picker-modal"/);assert.doesNotMatch(duel,/id="volley-(?:joystick|dash|spike)"/);assert.match(duel,/js\/volley-touch-v1\.js/);assert.match(read('js/volleyball-pvp/r21/lobby.mjs'),/매칭되었습니다!/);assert.match(read('js/volleyball-pvp/r21/page.mjs'),/schoolModal\.append\(schoolNode\)/);}

if(require("./helpers/release-contract.cjs").compare(JSON.parse(read("release-info.json")).version,"v1.29.07.08")>=0)assert.equal((html.match(/>🏆 명예의 전당<\/a>/g)||[]).length,2);assert.doesNotMatch(html,/명예의전당\(게임\)/);

// School-specific empty hall CTA is shown only after a verified, empty public trophy snapshot.
{
 const honor=read('js/beagu-honor-ui-v12311.js');
 const match=honor.match(/function showEmptyTrophyCTA\(note,id\)\{[\s\S]*?\n\}/);
 assert.ok(match,'school trophy empty-state helper is present');
 assert.match(honor,/if\(g\.childNodes\.length\)\{note\.replaceChildren\(\);note\.hidden=true;\}\s*else showEmptyTrophyCTA\(note,id\);/,'hide CTA when the school has trophies');
 const make=(tag,cls,text)=>({tag,cls,text,href:'',attrs:{},setAttribute(name,value){this.attrs[name]=value;}});
 const show=Function('core','el','encodeURIComponent','return ('+match[0]+')')({idOK:id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id)},make,encodeURIComponent);
 const note={childNodes:[],hidden:true,replaceChildren(){this.childNodes=[];},append(node){this.childNodes.push(node);}};
 show(note,'A123456');
 assert.equal(note.hidden,false);
 assert.equal(note.childNodes[0].text,'획득한 게임기록훈장 없음');
 assert.equal(note.childNodes[1].text,'🏆 게임기록훈장 받으러 가기');
 assert.equal(note.childNodes[1].tag,'a');
 assert.equal(note.childNodes[1].href,'teacher-volleyball.html?school_id=A123456');
 assert.match(note.childNodes[1].attrs['aria-label'],/게임기록훈장 받으러 가기/);
 note.replaceChildren();show(note,'../hack');assert.equal(note.childNodes.length,0,'unsafe school ID never produces a game link');
 assert.match(read('js/arcade-school-picker-v1.js'),/new URLSearchParams\(window.location\?\.search\|\|""\)\.get\("school_id"\)/,'game already preselects school ID');
 const hall=read('honor-hall.html'),honorUI='js/beagu-honor-ui-v12311.js',key='20261215-season-r1';
 assert.equal(hall.split(honorUI+'?v='+key+'"').length,2,'exactly one current honor UI asset');
 require('./helpers/release-contract.cjs').normalizeScriptCacheKey(hall,honorUI,key);
 assert.match(read('styles/beagu-honor-v12311.css'),/honor-empty-trophy-cta:hover/,'visible hover behavior');
}
