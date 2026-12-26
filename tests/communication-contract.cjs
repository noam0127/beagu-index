const assert=require('node:assert/strict'),fs=require('node:fs');const read=p=>fs.readFileSync(p,'utf8');

const quietHome=read('home.html').includes('js/beagu-home-navigation-v1.js?v=20261216-together-r2')||['20261211-dev0728-r2','20261214-feed-first-r1'].some(rev=>read('home.html').includes('<script defer src="js/beagu-quiet-home-v1.js?v='+rev+'"></script>'));
function checkHelp(h,p){
 if(quietHome&&p==='challenge.html'){
  // v2.02.28 석담님 지시: 챌린지 화면의 플로팅 유튜브 버튼만 제거한다(다른 페이지는 유지).
  const links=[...h.matchAll(/<a class="light-touch-opinion light-touch-youtube"[^>]*>[\s\S]*?<\/a>/g)];
  assert.equal(links.length,0,p+' challenge YouTube help button removed');
  return;
 }
 if(quietHome&&['search.html','search-lv1.html','statistics.html'].includes(p)){
  const links=[...h.matchAll(/<a class="light-touch-opinion light-touch-youtube"[^>]*>[\s\S]*?<\/a>/g)].map(m=>m[0]);
  assert.equal(links.length,1,p+' exact direct YouTube help link');
  const help=links[0];
  assert.match(help,/^<a class="light-touch-opinion light-touch-youtube" href="https:\/\/www\.youtube\.com\/@CaribeManatee" target="_blank" rel="noopener noreferrer" aria-label="카리브해매너티 YouTube 채널 \(새 탭\)">/);
  assert.match(help,/<svg[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/svg><\/a>$/);
  assert.doesNotMatch(help,/mailto:|이메일 작성|\bon[a-z]+\s*=|<p\b|<button\b/);
  assert.doesNotMatch(h,/<details class="light-touch-opinion">|class="light-touch-opinion-panel"/);
  assert.match(h,/href="https:\/\/www\.youtube\.com\/@CaribeManatee\/community" target="_blank" rel="noopener noreferrer"/);
  return;
 }
 const help=h.match(/<details class="light-touch-opinion">[\s\S]*?<\/details>/)?.[0];assert.ok(help);assert.match(help,/https:\/\/www\.youtube\.com\/@CaribeManatee\/community/);assert.doesNotMatch(help,/mailto:|이메일 작성/);
}
for(const p of ['home.html','search.html','search-lv1.html','statistics.html','challenge.html']){const h=read(p);if(require('./helpers/region-feed-contract.cjs')(h,p)){checkHelp(h,p);continue;}if(p==='home.html'&&require('./helpers/release-contract.cjs').hasFeature('minimalHomeAndPrivateEditorialUi',JSON.parse(read('release-info.json')).version)){if(require('./helpers/release-contract.cjs').hasFeature('personalSchoolFeed',JSON.parse(read('release-info.json')).version)){require('./helpers/personal-school-feed-contract.cjs').homeSurface(h);assert.doesNotMatch(h,/<section\b[^>]*data-notice-state/);}else if(require("./helpers/release-contract.cjs").hasFeature("homeNoticeRestored",JSON.parse(read("release-info.json")).version)){assert.match(h,/data-notice-state="loading"/);assert.match(h,/id="beaguHomeNoticeBody"[^>]* hidden/);assert.match(h,/id="beaguTierNotice"[^>]* hidden/);assert.match(h,/beagu-home-notice-public-v1\.js\?v=/);}else assert.doesNotMatch(h,/<section\b[^>]*data-notice-state/);assert.doesNotMatch(h,/<details class="light-touch-opinion">|data-stat="(?:today|month|total)"/);assert.match(h,/href="search.html"/);assert.match(h,/href="https:\/\/www\.youtube\.com\/@CaribeManatee\/community"/);continue;}assert.match(h,/data-notice-state="loading"/);assert.match(h,/id="beaguHomeNoticeBody"[^>]* hidden/);assert.match(h,/id="beaguTierNotice"[^>]* hidden/);for(const id of ['beaguHomeNoticeBody','beaguTierNotice','beaguTierNoticeBody'])assert.ok(h.includes('id="'+id+'"'));checkHelp(h,p);assert.match(h,/beagu-home-notice-public-v1.js\?v=[A-Za-z0-9-]+/);}
const admin=read('admin.html'),a=read('js/beagu-admin-access-v1.js'),n=read('js/beagu-home-notice-admin-v1.js'),p=read('js/beagu-home-notice-public-v1.js'),edge=read('supabase/functions/beagu-notice-audience-v1/index.ts'),handler=read('supabase/functions/beagu-notice-audience-v1/handler.mjs'),sql=read('supabase/notice-audience-v1.sql');
for(const id of ['adminHomeNoticeForm','adminHomeNoticeAudience','adminHomeNoticeSave','adminHomeNoticeHide','adminHomeNoticePublication','adminHomeNoticeReload'])assert.ok(admin.includes('id="'+id+'"'));
for(const s of [n,p,a])new Function(s);for(const s of [n,p])assert.doesNotMatch(s,/innerHTML\s*=/);
assert.match(a,/window.BeaguHomeNoticeAdmin\?\.mount\(proof.role\)/);assert.match(a,/if\(section!=="adminDashboard"\)(?:\{\s*)?window.BeaguHomeNoticeAdmin\?\.reset\(\)/);if(JSON.parse(read('release-candidate.json')).version==='v1.14.06')assert.match(a,/if\(section!=="adminDashboard"\)\{\s*window.BeaguHomeNoticeAdmin\?\.reset\(\);\s*window.BeaguCultureBoardAdmin\?\.reset\(\);\s*\}/);
assert.match(edge,/auth.getUser/);assert.match(edge,/beagu_admin_active_mfa_session/);assert.match(edge,/claims.aal !== "aal2"/);assert.match(edge,/action:"verify"/);
assert.match(handler,/token\?await verifyLevel\(token\):0/);assert.match(handler,/\.in\("audience",\["all",String\(level\),"popup"\]\)\.eq\("published",true\)/);assert.match(handler,/input\.audience==="popup"&&permitted\.role!=="owner"/);assert.match(handler,/\.eq\("revision",input.revision\)/);
assert.match(sql,/enable row level security/);assert.match(sql,/revoke all on table public.beagu_notice_audience_v1 from public, anon, authenticated/);assert.match(p,/common\.textContent=""\;body\.textContent=""\;label\.textContent=""/);assert.match(p,/common\.hidden=tier\.hidden=error\.hidden=true/);assert.match(n,/res.status===409/);assert.match(n,/n!==seq/);assert.match(p,/token\(\)===start/);console.log('PASS communication contracts: audience, session, MFA, literal text and private table');
require('./notice-refresh-singleflight.cjs');
