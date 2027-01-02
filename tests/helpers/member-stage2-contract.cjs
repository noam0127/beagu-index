'use strict';
const assert=require('node:assert/strict'),{createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
const sources=new Map([
  [
    "supabase/functions/beagu-level-api/index.ts",
    "f87b5be1b2e0049aa538c6efaa5f758cfb716117b22f112aaf984861c688c941"
  ],
  [
    "supabase/functions/_shared/participation-auth-v2.mjs",
    "3ee742b671c02d53001a2951511048d22f0ad6ed68e6d6ff92c4d413d2577f45"
  ],
  [
    "supabase/migrations/20261216002000_member_login_v2.sql",
    "f2209049248165a52a19cbbaaaf81279bc76a8e61a268945a181928bc384e1cc"
  ]
]);
// Check the new server files independently, then prove the entire #855 API still matches.
const subscriptionFiles=new Map([
  [
    "supabase/functions/beagu-level-api/index.ts",
    "7b46932895d43e821f196e3f313e1e402db26c67b5715c91197e05366b2711a2"
  ],
  [
    "supabase/functions/_shared/school-subscription-v1.mjs",
    "73088842fc8ceb5681b00c812f61d96c9c121f361d2a07d25420ad6698c65e3a"
  ],
  [
    "supabase/migrations/20261216010000_school_subscriptions_v1.sql",
    "aaf9ce47ff9b1a9e4f811c3c5163c4317bbc8fa4c3f370e803746715393bcac4"
  ]
]);
function beforeSubscriptions(s){
 for(const added of [
  "import {createSchoolSubscription,isSchoolSubscriptionAction} from '../_shared/school-subscription-v1.mjs';\n",
  "const subscriptions=createSchoolSubscription({admin,hash});\n",
  "  if(isSchoolSubscriptionAction(body.action)){\n   const result=await subscriptions(body,(req.headers.get('X-Beagu-Session')||'').trim());\n   return send(result.body,result.status,origin);\n  }\n"
]){
  assert.equal(s.split(added).length,2,'unique reviewed subscription route');
  s=s.replace(added,'');
 }
 return s;
}
// Extend the #857 chain with three mandatory R4 pins; retain all #857 and #855 pins.
function verifyChain(read){
 const entry='supabase/functions/beagu-level-api/index.ts';
 const r4=require('./domain26-member-source.cjs').verify(read);
 for(const [p,h] of subscriptionFiles)assert.equal(createHash('sha256').update((p===entry?r4.prior:read(p)).replace(/\r\n/g,'\n')).digest('hex'),h,p+' reviewed subscription source');
 for(const [p,h] of sources)assert.equal(createHash('sha256').update((p===entry?beforeSubscriptions(r4.prior):read(p)).replace(/\r\n/g,'\n')).digest('hex'),h,p+' exact reviewed stage-2 source');
 return r4;
}
function approved(read){
 const r4=verifyChain(read);
 // v2.02.28m 로컬 배치 12차: 구독 Lv.0 허용 · Lv.0 회원번호 즉시 발급(issue_lv0) 마이그레이션 2개를 검토된 서버 소스로 허용한다.
 return new Set([...sources.keys(),...subscriptionFiles.keys(),...r4.paths,
  'supabase/migrations/20261227100000_school_subscription_lv0_v1.sql',
  'supabase/migrations/20261227100100_member_issue_lv0_v1.sql',
  'supabase/migrations/20261227101000_site_invite_v1.sql',
  'supabase/migrations/20261227101100_coupon_lv2_v1.sql',
  'supabase/migrations/20261227102000_bolly_skins_store_v1.sql',
  'supabase/migrations/20261227103000_lv1_stage1_gate_and_game_1000_v1.sql',
  // v2.02.31d(2026-12-28) 긴급: 승급 인증 유지(auth_v2) · 옛 초대링크 AND 잠금+공지 개정.
  'supabase/migrations/20261228020000_participation_auth_v2_promotion_keep_session_v1.sql',
  'supabase/migrations/20261228021000_legacy_invite_recover_lock_and_notice_v1.sql',
  // v2.02.33a(2026-12-28 로컬 배치 32차): 설문 자동 Lv.0 · 다른 브라우저 이어받기 SQL 후보.
  'supabase/migrations/20261228120000_survey_lv0_member_resume_v1.sql',
  // v2.02.33b(2026-12-28 로컬 배치 33차): 신규 스토어 3종(비교 칸 확장권 · 볼리 질문권 · 피드카드 은은한 꾸미기) SQL 후보.
  'supabase/migrations/20261228150000_batch33_store3_v1.sql',
  // v2.02.33c(2026-12-28 로컬 배치 34차): 승급 로그인 세션 브리지(#117·#118·#120·#122) · 초대 한도/확산 방지 철회 SQL 후보.
  'supabase/migrations/20261228230000_batch34_promoted_sessions_and_invite_open_v1.sql',
  'supabase/functions/_shared/bot-defense-v1.mjs',
  'supabase/functions/_shared/remote-school-designations-2026.mjs']);
}
function beforeUnified(read){
 const r4=verifyChain(read);
 const entry='supabase/functions/beagu-level-api/index.ts';
 const before=execFileSync('git',['show','e1db5e479ce636942db922b931979eaaed5370aa:'+entry],{encoding:'utf8',maxBuffer:4*1024*1024});
 let current=beforeSubscriptions(r4.prior).replace(/\r\n/g,'\n');
 for(const added of ["import {createParticipationAuth} from '../_shared/participation-auth-v2.mjs';\n",'// Lv3 personal codes are exercised only by isolated tests, never enabled here.\nconst participationAuth=createParticipationAuth({admin,allowLevel3:false});\n']){
  assert.equal(current.split(added).length,2);current=current.replace(added,'');
 }
 const part=(s,a,b)=>{const start=s.indexOf(a),end=s.indexOf(b,start);assert.ok(start>=0&&end>start);return s.slice(start,end);};
 for(const [a,b] of [["  if(body.action==='login'){",'  // Optional celebration claim'],["  if(body.action==='logout'","  if(body.action==='honor_hall'){"]])current=current.replace(part(current,a,b),part(before,a,b));
 assert.equal(current,before,'only the reviewed login/verify/logout delegation differs from the actual v2.00.30 API; every protected read is byte-identical');
 return current;
}
function beforeAuthCache(path,html){
 if(path.endsWith('.html'))html=require('./school-menu-contract.cjs').beforeMenu(html);
 // 2027-01-03 회원증 「카톡 나에게 저장」 버튼: member-card JS·CSS·stage1 키를 20270103-kakao1로 올렸다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  html=html.split('js/beagu-member-card-v1.js?v=20270103-kakao1"').join('js/beagu-member-card-v1.js?v=20270101-label1"');
  html=html.split('styles/beagu-member-card-v1.css?v=20270103-kakao1"').join('styles/beagu-member-card-v1.css?v=20261230-v202238p"');
  html=html.split('js/beagu-member-stage1-v1.js?v=20270103-kakao1"').join('js/beagu-member-stage1-v1.js?v=20261227-v202228m"');
 }
 // 2027-01-02 member-card·포인트 위젯 초대 링크 힌트(Lv.0부터 발급): 포인트 위젯을 20270102-invitehint1로 올렸다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  html=html.split('js/beagu-points-widget-v1.js?v=20270102-invitehint1"').join('js/beagu-points-widget-v1.js?v=20270101-label1"');
 }
 // 2027-01-01 v2.02.45(전보 급지 · 3단계 열람 규칙): 바뀐 로더 키를 20270101-tiers2로 올리고 transfer-tier-v1.js 를 새로 넣었다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  html=html.split('js/region-personal-feed-v1.js?v=20270101-tiers2"').join('js/region-personal-feed-v1.js?v=0f740b320c84"');
  html=html.split('js/level-search.js?v=20270101-tiers2"').join('js/level-search.js?v=20270101-rename38"');
  html=html.split('js/beagu-home-topic-rows-v1.js?v=20270101-tiers2"').join('js/beagu-home-topic-rows-v1.js?v=20261230-v202238p"');
  html=html.split('js/personal-discovery-ui-v1.js?v=20270101-tiers2"').join('js/personal-discovery-ui-v1.js?v=20261230-v202238p"');
  html=html.split('js/promotion-designation-extended-v1.js?v=20270101-tiers2"').join('js/promotion-designation-extended-v1.js?v=20261230-v202238p"');
  html=html.split('js/school-search-card-v1.js?v=20270101-tiers2"').join('js/school-search-card-v1.js?v=20261230-v202238p"');
  // 2027-01-02 v2.02.45c: transfer-tier-v1.js 키가 20270102-reportfix1로 올라갔다 — 두 키 모두 역순 처리한다.
  // 2027-01-02 v2.02.47 후보(빈 값 문구 「미확인」): 키가 20270102-tierlabel1로 다시 올라갔다 — 지난 키들도 함께 역순 처리한다.
  html=html.replace(/<script(?: defer)? src="js\/transfer-tier-v1\.js\?v=(?:20270101-tiers2|20270102-reportfix1|20270102-tierlabel1)"><\/script>\n?/g,'');
 }
 // v2.02.37c 로컬 배치 40차(2026-12-30): Lv.3 댓글 삭제·승진 배지/주제 행·주차 안내·스토어 사유 메시지 — 수정한 로더 키를 20261230-v202238p로 올렸다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  // 2027-01-01 모바일 스페이스바 예시 자동 입력: 예시 공간 스크립트 키를 20270101-mspace1로 올렸다(뒤 단계에서 계속 역순 적용).
  html=html.split('js/beagu-chat-example-space-v1.js?v=20270101-mspace1"').join('');
  // 2027-01-01 「체류 배구공」→「배구공」 통일: 회원증 JS·포인트 위젯을 고쳐 member-card.html·levels.html 키를 20270101-label1로 올렸다(뒤 단계에서 계속 역순 적용).
  html=html.split('js/beagu-member-card-v1.js?v=20270101-label1"').join('js/beagu-member-card-v1.js?v=20261230-v202238p"');
  html=html.split('js/beagu-points-widget-v1.js?v=20270101-label1"').join('js/beagu-points-widget-v1.js?v=20270101-polish1"');
  // 2027-01-01 새벽 마무리: 포인트 위젯 Lv.3(400 EXP) 현행화로 levels.html 위젯 키를 20270101-polish1로 올렸다(뒤 단계에서 계속 역순 적용).
  html=html.split('js/beagu-points-widget-v1.js?v=20270101-polish1"').join('js/beagu-points-widget-v1.js?v=20261230-v202238p"');
  for(const [from,to] of [
   ['js/beagu-self-survey-v1.js?v=20270101-lvfix1"','js/beagu-self-survey-v1.js?v=20261230-v202238p"'], // 2027-01-01: v2.02.45 lvfix1 자체설문 레벨 결함 5건
   ['js/beagu-home-notice-public-v1.js?v=20270101-v202244n"','js/beagu-home-notice-public-v1.js?v=20261231-v202242n"'], // 2027-01-01: 공지 스크립트 beagu:search/compare/schools 링크
   ['js/beagu-home-notice-public-v1.js?v=20261231-v202242n"','js/beagu-home-notice-public-v1.js?v=20261230-v202238p"'], // v2.02.42: 공지 스크립트 beagu:participate 링크
   ['js/beagu-bolly-widget-v1.js?v=20261230-v202238p"','js/beagu-bolly-widget-v1.js?v=20261230-v202238p"'],
   ['js/beagu-member-card-v1.js?v=20261230-v202238p"','js/beagu-member-card-v1.js?v=20261230-v202238p"'],
   ['js/beagu-points-widget-v1.js?v=20261230-v202238p"','js/beagu-points-widget-v1.js?v=20261228-v202233b"'],
   ['styles/beagu-store-v1.css?v=20270101-storecopy1"','styles/beagu-store-v1.css?v=20261231-store-rail1"'], // 2027-01-01: 스토어 긴 설명문 → ⓘ 요약 설명
   ['js/beagu-store-v1.js?v=20270101-storecopy1"','js/beagu-store-v1.js?v=20261230-v202238p"'],
   ['styles/beagu-store-v1.css?v=20261231-store-rail1"','styles/beagu-store-v1.css?v=20261230-v202238p"'],
   ['js/beagu-home-notice-public-v1.js?v=20261230-v202238p"','js/beagu-home-notice-public-v1.js?v=20261228-v202233d"'],
   ['js/beagu-member-fix-popup-v1.js?v=20261230-v202238p"','js/beagu-member-fix-popup-v1.js?v=20261228-v202233b"'],
   ['js/school-search-card-v1.js?v=20261230-v202238p"','js/school-search-card-v1.js?v=20261228-v202231f"'],
   ['js/beagu-self-survey-v1.js?v=20261230-v202238p"','js/beagu-self-survey-v1.js?v=20261228-v202233b"']
  ]) html=html.split(from).join(to);
 }
 // v2.02.33d 로컬 배치 35차(2026-12-28): 위젯·토스 엔진·공지 스크립트 키를 20261228-v202233d로 올렸다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  html=html.split('js/beagu-bolly-widget-v1.js?v=20261228-v202233d"').join('js/beagu-bolly-widget-v1.js?v=20261228-v202233b"');
  html=html.split('js/beagu-bolly-toss-v1.js?v=20270101-gamefun1"').join('js/beagu-bolly-toss-v1.js?v=20261228-v202233b"');
  html=html.split('js/beagu-home-notice-public-v1.js?v=20261228-v202233d"').join('js/beagu-home-notice-public-v1.js?v=20261228-v202233b"');
 }
 // v2.02.33c 로컬 배치 34차(2026-12-28): 승급 세션 브리지·초대 철회·Lv.3 명칭·스토어 문구 — 회원증 JS·스토어 JS/CSS 키를 20261230-v202238p로 올렸다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  html=html.split('js/beagu-store-v1.js?v=20261230-v202238p\"').join('js/beagu-store-v1.js?v=20261228-v202233b\"');
  html=html.split('styles/beagu-store-v1.css?v=20261230-v202238p\"').join('styles/beagu-store-v1.css?v=20261228-v202233b\"');
  html=html.split('js/beagu-member-card-v1.js?v=20261230-v202238p\"').join('js/beagu-member-card-v1.js?v=20261228-v202233b\"');
 }
 // v2.02.33a 로컬 배치 32차(2026-12-28): 위젯·공지 스크립트·home 팝업·토스 엔진·자체설문 로더 키를 20261228-v202233b로 올렸다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  html=html.split('js/beagu-bolly-widget-v1.js?v=20261228-v202233b"').join('js/beagu-bolly-widget-v1.js?v=20261228-v202232b"');
  html=html.split('js/beagu-home-notice-public-v1.js?v=20261228-v202233b"').join('js/beagu-home-notice-public-v1.js?v=20261228-v202232b"');
  html=html.split('js/beagu-member-fix-popup-v1.js?v=20261228-v202233b"').join('js/beagu-member-fix-popup-v1.js?v=20261228-v202233"');
  html=html.split('js/beagu-bolly-toss-v1.js?v=20261228-v202233b"').join('js/beagu-bolly-toss-v1.js?v=20261228-v202232"');
  html=html.split('js/beagu-self-survey-v1.js?v=20261228-v202233b"').join('js/beagu-self-survey-v1.js?v=20261228-v202232"');
 }
 // v2.02.33 핫픽스(2026-12-28): home 회원번호 찾기 팝업에서 회원번호 찾기 창을 열 때 guide popup을 겹쳐 띄우지 않는다 —
 // home 회원번호 찾기 팝업 로더 키를 20261228-v202233으로 올렸다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  html=html.split('js/beagu-member-fix-popup-v1.js?v=20261228-v202233"').join('js/beagu-member-fix-popup-v1.js?v=20261228-v202232b"');
 }
 // v2.02.32b 로컬 배치 31차(2026-12-28): 볼리 눈 깜빡임·노트북·상태 요약·모바일 만화 대화창·회원번호 찾기 3갈래 —
 // 위젯·공지 스크립트·home 회원번호 찾기 팝업 로더 키를 20261228-v202232b로 올렸다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  html=html.split('js/beagu-bolly-widget-v1.js?v=20261228-v202232b"').join('js/beagu-bolly-widget-v1.js?v=20261228-v202232"');
  html=html.split('js/beagu-home-notice-public-v1.js?v=20261228-v202232b"').join('js/beagu-home-notice-public-v1.js?v=20261228-v202232"');
  html=html.split('js/beagu-member-fix-popup-v1.js?v=20261228-v202232b"').join('js/beagu-member-fix-popup-v1.js?v=20261228-v202232"');
 }
 // v2.02.32 로컬 배치 30차(2026-12-28): 모바일 위젯 HUD 숨김·볼리 토스 명예의 전당·카드 트로피 축소·회원번호 찾기 창 —
 // 위젯·토스 엔진·공지 스크립트·home 회원번호 찾기 팝업 로더 키를 20261228-v202232로 올렸다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  html=html.split('js/beagu-bolly-widget-v1.js?v=20261228-v202232"').join('js/beagu-bolly-widget-v1.js?v=20261230-v202238p"');
  html=html.split('js/beagu-self-survey-v1.js?v=20261228-v202232"').join('js/beagu-self-survey-v1.js?v=20261230-v202238p"');
  html=html.split('js/beagu-bolly-toss-v1.js?v=20261228-v202232"').join('js/beagu-bolly-toss-v1.js?v=20261230-v202238p"');
  html=html.split('js/beagu-home-notice-public-v1.js?v=20261228-v202232"').join('js/beagu-home-notice-public-v1.js?v=2026-notice-recovery"');
  html=html.split('js/beagu-member-fix-popup-v1.js?v=20261228-v202232"').join('js/beagu-member-fix-popup-v1.js?v=20261225-v20205"');
 }
 // v2.02.31d 로컬 배치 27차(2026-12-28): 승급 인증 유지·옛 초대링크 잠금·볼리 토스 「종료하기」 통일 — 수정한 로더 키를 20261230-v202238p로 올렸다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  html=html.split('js/beagu-bolly-widget-v1.js?v=20261230-v202238p"').join('js/beagu-bolly-widget-v1.js?v=20261228-v202233b"');
  html=html.split('js/beagu-participation-auth-v2.js?v=20261230-v202238p"').join('js/beagu-participation-auth-v2.js?v=20261227-v202228p"');
  html=html.split('js/beagu-bolly-toss-v1.js?v=20261230-v202238p"').join('js/beagu-bolly-toss-v1.js?v=20261228-v202231c"');
  html=html.split('js/beagu-self-survey-v1.js?v=20261230-v202238p"').join('js/beagu-self-survey-v1.js?v=20261227-v202230a"');
 }
 // v2.02.31c 로컬 배치 26차(볼리 토스 손맛·표정·최고 기록): 볼리 토스 엔진·CSS 로더 키를 20261228-v202231c로 올렸다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  html=html.split('js/beagu-bolly-toss-v1.js?v=20261228-v202231c"').join('js/beagu-bolly-toss-v1.js?v=20261227-v202230d"');
  html=html.split('styles/beagu-bolly-toss-v1.css?v=20261228-v202231c"').join('styles/beagu-bolly-toss-v1.css?v=20261227-v202228o"');
 }
 // v2.02.31a 로컬 배치 24차(Lv.3 UI 문구·스토어 LEVEL3_REQUIRED·위젯 번역투): 수정한 로더 키를 이전 판으로 되돌린다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  html=html.split('js/beagu-bolly-widget-v1.js?v=20261228-v202233b"').join('js/beagu-bolly-widget-v1.js?v=20261227-v202230d"');
  html=html.split('js/beagu-store-v1.js?v=20261228-v202233b"').join('js/beagu-store-v1.js?v=20261227-v202230d"');
  html=html.split('js/beagu-store-catalog-v1.js?v=20261228-v202233b"').join('js/beagu-store-catalog-v1.js?v=20261224-v20201"');
  html=html.split('js/beagu-member-card-v1.js?v=20261228-v202233b"').join('js/beagu-member-card-v1.js?v=20261227-v202230d"');
  html=html.split('styles/beagu-member-card-v1.css?v=20261228-v202233b"').join('styles/beagu-member-card-v1.css?v=20261227-v202230d"');
  html=html.split('styles/beagu-store-v1.css?v=20261228-v202233b"').join('styles/beagu-store-v1.css?v=20261227-v202228q"');
  html=html.split('js/beagu-points-widget-v1.js?v=20261228-v202233b"').join('js/beagu-points-widget-v1.js?v=20261227-v202228p"');
 }
 // v2.02.30a 로컬 배치 19차(위젯 말풍선 꼬리·회원증 보상 배지·이어서 설문하기 줄바꿈): 올린 키를 이전 판으로 되돌린다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  html=html.split('js/beagu-bolly-widget-v1.js?v=20261227-v202230d"').join('js/beagu-bolly-widget-v1.js?v=20261227-v202230a"');
  html=html.split('js/beagu-bolly-widget-v1.js?v=20261227-v202230a"').join('js/beagu-bolly-widget-v1.js?v=20261227-v202228q"');
  html=html.split('styles/beagu-member-card-v1.css?v=20261227-v202230d"').join('styles/beagu-member-card-v1.css?v=20261227-v202230a"');
  html=html.split('styles/beagu-member-card-v1.css?v=20261227-v202230a"').join('styles/beagu-member-card-v1.css?v=20261227-v202228o"');
  html=html.split('js/beagu-self-survey-v1.js?v=20261227-v202230a"').join('js/beagu-self-survey-v1.js?v=20261227-v202228p"');
 }
 // v2.02.30d 로컬 배치 22차(스토어 경험치 표시 제거): 스토어 로더 JS 키만 20261227-v202230d로 올렸다.
 if(path.endsWith('.html')){
  html=html.split('js/beagu-store-v1.js?v=20261227-v202230d"').join('js/beagu-store-v1.js?v=20261227-v202228q"');
 }
 // v2.02.28q 로컬 배치 16차(위젯 하단 HUD·스토어 하단 인벤토리): 볼리 위젯·스토어 로더 키를 20261227-v202228q로 올렸다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  html=html.split('js/beagu-bolly-widget-v1.js?v=20261227-v202228q"').join('js/beagu-bolly-widget-v1.js?v=20261227-v202228p"');
  html=html.split('js/beagu-store-v1.js?v=20261227-v202228q"').join('js/beagu-store-v1.js?v=20261227-v202228p"');
  html=html.split('styles/beagu-store-v1.css?v=20261227-v202228q"').join('styles/beagu-store-v1.css?v=20261227-v202228o"');
 }
 // v2.02.28p 로컬 배치 15차(경험치 이원화·비서 볼리·체류 배구공·옛 초대링크 복구):
 // 볼리 위젯·member-card·store·points-widget·참여 인증 모달·자체설문 로더 키를 20261227-v202228p로 올렸다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  html=html.split('js/beagu-bolly-widget-v1.js?v=20261227-v202228p"').join('js/beagu-bolly-widget-v1.js?v=20261226-v202228i"');
  html=html.split('js/beagu-member-card-v1.js?v=20261227-v202230d"').join('js/beagu-member-card-v1.js?v=20261227-v202228p"');
  html=html.split('js/beagu-member-card-v1.js?v=20261227-v202228p"').join('js/beagu-member-card-v1.js?v=20261227-v202228o"');
  html=html.split('js/beagu-store-v1.js?v=20261227-v202228p"').join('js/beagu-store-v1.js?v=20261227-v202228o"');
  html=html.split('js/beagu-points-widget-v1.js?v=20261227-v202228p"').join('js/beagu-points-widget-v1.js?v=20261227-v202228o"');
  html=html.split('js/beagu-participation-auth-v2.js?v=20261227-v202228p"').join('js/beagu-participation-auth-v2.js?v=20261227-v202228m"');
  html=html.split('js/beagu-self-survey-v1.js?v=20261227-v202228p"').join('js/beagu-self-survey-v1.js?v=20261227-v202228n"');
 }
 // v2.02.28o 로컬 배치 14차: member-card·store·points-widget·볼리토스 css 로더 키를 20261227-v202228o로 올렸다(뒤 단계 역순 적용).
 if(path.endsWith('.html')){
  html=html.split('js/beagu-member-card-v1.js?v=20261227-v202228o"').join('js/beagu-member-card-v1.js?v=20261227-v202228m"');
  html=html.split('styles/beagu-member-card-v1.css?v=20261227-v202228o"').join('styles/beagu-member-card-v1.css?v=20261227-v202228m"');
  html=html.split('js/beagu-store-v1.js?v=20261227-v202228o"').join('js/beagu-store-v1.js?v=20261227-v202228n"');
  html=html.split('styles/beagu-store-v1.css?v=20261227-v202228o"').join('styles/beagu-store-v1.css?v=20261227-v202228n"');
  html=html.split('js/beagu-points-widget-v1.js?v=20261227-v202228o"').join('js/beagu-points-widget-v1.js?v=20261227-v202228l"');
  html=html.split('styles/beagu-points-widget-v1.css?v=20261227-v202228o"').join('styles/beagu-points-widget-v1.css?v=20261227-v202228l"');
  html=html.split('styles/beagu-bolly-toss-v1.css?v=20261227-v202228o"').join('styles/beagu-bolly-toss-v1.css?v=20261226-v202228"');
 }
 // v2.02.28m 로컬 배치 12차: 구독 Lv.0 잠금 · 회원번호 생성기 · 참여 인증 모달 Lv.0 구독/생성 — 로더 키를 20261227-v202228m 으로 올렸다.
 if(path.endsWith('.html')){
  html=html.split('js/beagu-communication-court-v11406.js?v=20261227-v202228m"').join('js/beagu-communication-court-v11406.js?v=20261227-v202228l"');
  html=html.split('js/beagu-school-subscription-v1.js?v=20261227-v202228m"').join('js/beagu-school-subscription-v1.js?v=20261226-v202228i"');
  html=html.split('js/beagu-participation-auth-v2.js?v=20261227-v202228m"').join('js/beagu-participation-auth-v2.js?v=20261225-v20204"');
  html=html.split('js/beagu-member-card-v1.js?v=20261227-v202228m"').join('js/beagu-member-card-v1.js?v=20261227-v202228l"');
  html=html.split('js/beagu-member-stage1-v1.js?v=20261227-v202228m"').join('js/beagu-member-stage1-v1.js?v=20261227-v202228k"');
  html=html.split('js/beagu-recent-views-ui-v1.js?v=20261227-v202228m"').join('js/beagu-recent-views-ui-v1.js?v=20261230-v202238p"');
  html=html.split('styles/beagu-member-card-v1.css?v=20261227-v202228m"').join('styles/beagu-member-card-v1.css?v=20261227-v202228k"');
 }
 // v2.02.28l 로컬 배치 11차: 메뉴 「설문참여」 추가로 communication-court·pocket-court 로더 키를 20261227-v202228l로 올렸다.
 if(path.endsWith('.html')){
  html=html.split('js/beagu-communication-court-v11406.js?v=20261227-v202228l"').join('js/beagu-communication-court-v11406.js?v=20261226-v202228i"');
  html=html.split('js/beagu-pocket-court-v2.js?v=20261227-v202228l"').join('js/beagu-pocket-court-v2.js?v=20261226-v202228i"');
 }
 // v2.02.28k 로컬 배치 10차: 회원증 비회원 3단계 UI 개편으로 member-stage1 로더 키를 20261227-v202228k로 올렸다.
 if(path.endsWith('.html')){
  html=html.split('js/beagu-member-stage1-v1.js?v=20261227-v202228k"').join('js/beagu-member-stage1-v1.js?v=20261226-v202228i"');
 }
 // v2.02.28i 로컬 배치 8차(#108~#114·#1717·#1718): 메뉴·회원증·구독 로더 키를 20261226-v202228i로 올렸다.
 if(path.endsWith('.html')){
  html=html.split('js/beagu-communication-court-v11406.js?v=20261226-v202228i"').join('js/beagu-communication-court-v11406.js?v=20261226-v202228c"');
  html=html.split('js/beagu-pocket-court-v2.js?v=20261226-v202228i"').join('js/beagu-pocket-court-v2.js?v=20261226-v202228c"');
  html=html.split('js/beagu-member-stage1-v1.js?v=20261226-v202228i"').join('js/beagu-member-stage1-v1.js?v=20261224-v20159"');
  html=html.split('js/beagu-school-subscription-v1.js?v=20261226-v202228i"').join('js/beagu-school-subscription-v1.js?v=20261224-v20159"');
 }
 // v2.02.28c 메뉴 이름 「참여통계」→「통계」(백로그 57): communication-court·pocket-court 로더 키를 20261226-v202228c로 올렸다.
 if(path.endsWith('.html')){
  html=html.split('js/beagu-communication-court-v11406.js?v=20261226-v202228c"').join('js/beagu-communication-court-v11406.js?v=20261230-v202238p"');
  html=html.split('js/beagu-pocket-court-v2.js?v=20261226-v202228c"').join('js/beagu-pocket-court-v2.js?v=20261230-v202238p"');
  html=html.split('js/beagu-chat-example-space-v1.js?v=20261226-v202228c"').join('');
 }
 // v2.02.25 「나의 기록」 회원 게이트: menu·level-state·challenge 로더 키를 20261230-v202238p로 올렸다.
 if(path.endsWith('.html')){
  html=html.split('js/beagu-communication-court-v11406.js?v=20261230-v202238p"').join('js/beagu-communication-court-v11406.js?v=20261226-v202220"');
  html=html.split('js/beagu-level-state-v1.js?v=20261230-v202238p"').join('js/beagu-level-state-v1.js?v=20261224-v20159"');
  html=html.split('js/beagu-pocket-court-v2.js?v=20261230-v202238p"').join('js/beagu-pocket-court-v2.js?v=20261225-v20204"');
  html=html.split('js/challenge-access-v1.js?v=20261230-v202238p"').join('js/challenge-access-v1.js?v=20261224-v20159"');
 }
 // v2.02.20 menu-brand revision bumped the communication-court loader to 20261226-v202220.
 if(path.endsWith('.html')&&html.includes('js/beagu-communication-court-v11406.js?v=20261226-v202220"')){
  html=html.split('js/beagu-communication-court-v11406.js?v=20261226-v202220"').join('js/beagu-communication-court-v11406.js?v=20261225-v20204"');
 }
 // v2.02.04 member-card/menu revision bumped these reviewed loaders to 20261225-v20204.
 // Reverse only the cache key first so the earlier reviewed revisions still apply.
 if(path.endsWith('.html')&&html.includes('?v=20261225-v20204')){
  for(const [asset,back] of [['beagu-participation-auth-v2','20261224-v20159'],['beagu-communication-court-v11406','20261224-v20159'],['beagu-pocket-court-v2','20261224-v20159']]){
   html=html.split('js/'+asset+'.js?v=20261225-v20204"').join('js/'+asset+'.js?v='+back+'"');
  }
 }
 // v2.01.59 term/member-card revision bumped these reviewed loaders to 20261224-v20159.
 // Reverse only the cache key first so the earlier reviewed revisions still apply.
 if(path.endsWith('.html')&&html.includes('?v=20261224-v20159')){
  const commBack=['home.html','search.html','search-lv1.html','school-report.html'].includes(path)?'subscriptions-20261223-menu-unify-r1':'20261223-menu-unify-r1';
  const subBack=['index.html','school-qa.html'].includes(path)?'20261216-subscription-signal-r1':'20261220-impact-r1';
  for(const [asset,back] of [['beagu-participation-auth-v2','20261223-lv1-issue-r2'],['beagu-level-state-v1','member20261216login'],['challenge-access-v1','member20261216login'],['beagu-member-stage1-v1','member20261216login'],['beagu-communication-court-v11406',commBack],['beagu-school-subscription-v1',subBack]]){
   html=html.split('js/'+asset+'.js?v=20261224-v20159"').join('js/'+asset+'.js?v='+back+'"');
  }
 }
 // The personal sign-in revision changes only this existing deferred loader.
 const revised='<script defer src="js/beagu-participation-auth-v2.js?v=20261223-lv1-issue-r2"></script>';
 if(path.endsWith('.html')&&path!=='school-qa.html'&&html.includes(revised)){
  assert.equal(html.split('js/beagu-participation-auth-v2.js?').length,2,path+' unique participation dialog');
  html=html.replace(revised,revised.replace('20261223-lv1-issue-r2','member20261216login'));
 }
 if(['home.html','search.html','search-lv1.html','school-report.html'].includes(path)){
  const tag=['<script src="js/beagu-school-subscription-v1.js?v=subscriptions-20261216-r1"></script>\n','<script src="js/beagu-school-subscription-v1.js?v=20261216-home-fixes-r1"></script>\n','<script src="js/beagu-school-subscription-v1.js?v=20261216-subscription-signal-r1"></script>\n','<script src="js/beagu-school-subscription-v1.js?v=20261220-impact-r1"></script>\n'].find(x=>html.includes(x));
  assert.ok(tag,path+' reviewed subscription loader');
  assert.equal(html.split(tag).length,2,path+' reviewed subscription loader');
  // v2.00.55 quickwins bumped only the school-search-card cache key on
  // index/search/search-lv1; school-report keeps the subscriptions key.
  const cardRev=['20261228-v202231f','subscriptions-20261223-menu-unify-r2','20261223-menu-unify-r2'].find(x=>html.includes(tag+'<script src="js/school-search-card-v1.js?v='+x+'"></script>'));
  assert.ok(cardRev,path+' reviewed school-search-card loader');
  html=html.replace(tag,'');
  for(const [asset,rev,from] of [['beagu-communication-court-v11406','r2','subscriptions-20261223-menu-unify-r1'],['school-search-card-v1','r4',cardRev]]){
   const key='js/'+asset+'.js?v='+from+'"';
   assert.equal(html.split(key).length,2,path+' subscription cache revision');
   html=html.replace(key,'js/'+asset+'.js?v='+(asset==='beagu-communication-court-v11406'?'20261223-menu-unify-r1':'20261216-together-'+rev)+'"');
  }
 }
 if(!path.endsWith('.html')||!html.includes('member20261216login'))return html;
 const baselinePath=path==='home.html'?'index.html':path==='participate.html'?'survey.html':path;
 const baseline=execFileSync('git',['show','e1db5e479ce636942db922b931979eaaed5370aa:'+baselinePath],{encoding:'utf8',maxBuffer:4*1024*1024});
 const tags=/<script(?: defer)? src="(js\/(?:beagu-level-state-v1|beagu-participation-auth-v2|beagu-member-stage1-v1|challenge-access-v1)\.js)\?v=member20261216login"><\/script>/g;
 return html.replace(tags,(tag,asset)=>{
  const matches=[...baseline.matchAll(/<script(?: defer)? src="(js\/[^"?]+)\?v=([\w-]+)"><\/script>/g)].filter(x=>x[1]===asset);
  // v2.01.53: the same level-state badge (and its verified script) is shown in the header of the remaining public pages.
  if(!matches.length&&asset==='js/beagu-level-state-v1.js')return '';
  assert.equal(matches.length,1,path+' unique previous authentication asset');
  assert.equal(tag,matches[0][0].replace('?v='+matches[0][2],'?v=member20261216login'),'only the cache key may change');
  return matches[0][0];
 });
}
module.exports={approved,beforeUnified,beforeAuthCache};
