'use strict';
// v2.02.30b 로컬 배치 20차 — 홈(둘러보기) 추천피드 첫 카드 지연 제거 (정적 계약)
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const sha12=p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'..',p))).digest('hex').slice(0,12);
let n=0;const check=(v,m)=>{assert.ok(v,m);n++;};
const home=read('home.html'),search=read('search.html'),lv1=read('search-lv1.html');
const school=read('js/personal-discovery-ui-v1.js'),region=read('js/region-personal-feed-v1.js');
check(home.includes('js/personal-discovery-ui-v1.js?v=20261227-v202230b'),'home personal discovery key bumped');
check(home.includes('js/region-personal-feed-v1.js?v='+sha12('js/region-personal-feed-v1.js')),'home region feed key = file sha12');
check(search.includes('js/region-personal-feed-v1.js?v='+sha12('js/region-personal-feed-v1.js'))&&lv1.includes('js/region-personal-feed-v1.js?v='+sha12('js/region-personal-feed-v1.js')),'search pages region feed key = file sha12');
// 1) 학교 추천: 좋아요 순위(데스크탑 주제 행 전용)를 좁은 화면 첫 카드 앞에서 기다리지 않는다.
check(school.includes('const likeRanking=narrow?likeRankingCache:await likeRankingPromise'),'narrow skips like ranking wait, wide keeps it');
check(school.includes('currentInput.likeRanking!==ranking'),'late like ranking stored for next refresh');
// 2) 학교 추천: 좁은 화면에서만 참여 훈장 조회를 700ms까지 기다리고 먼저 그린 뒤 도착하면 반영.
check(school.includes('const waitHonors=narrow&&!!honors&&typeof honors.then===\'function\''),'honors bounded wait only on narrow layout');
check(school.includes('setTimeout(()=>resolve(undefined),700)'),'honors 700ms deadline');
check(school.includes('if(waitHonors&&awardIndex===undefined)'),'late honors applies after first paint');
check(school.includes("recommendationIndex?.(directory,!narrow)"),'narrow layout skips game snapshot wait');
// 3) 학교 추천(Lv.2): 서로 독립인 학교별 확인 조회를 병렬로 보낸다.
check(school.includes('Promise.all(jobs.map(job=>postBatch(\'beagu-school-culture-v1\'')&&!school.includes("[['similar-current','current'],['similar','mbti']]){"),'protected matches parallel');
// 4) 지역 추천: 배구 공개 집계는 데스크탑 주제 행 전용 — 좁은 화면에서는 기다리지 않는다.
check(region.includes('const narrowLayout=()=>'),'region narrow layout helper');
check(region.includes('home&&!narrowLayout()?await volleyball():(volleyballSettled?volleyballRows:null)'),'region waits volleyball only on wide layout');
check(region.includes('volleyballSettled=true'),'volleyball result remembered');
console.log('PASS v2.02.30b local batch 20 static checks: '+n+' checks');
