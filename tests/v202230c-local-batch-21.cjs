'use strict';
// v2.02.30c 로컬 배치 21차 — 데스크탑 홈(둘러보기) 주제 행: 첫 그리기 지연 제거 + 단계별 깜빡임 제거 (정적 계약)
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const sha12=p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'..',p))).digest('hex').slice(0,12);
let n=0;const check=(v,m)=>{assert.ok(v,m);n++;};
const home=read('home.html'),search=read('search.html'),lv1=read('search-lv1.html');
const school=read('js/personal-discovery-ui-v1.js'),region=read('js/region-personal-feed-v1.js'),rows=read('js/beagu-home-topic-rows-v1.js');

// 캐시 키
check(home.includes('js/personal-discovery-ui-v1.js?v=20261228-v202233d'),'home personal discovery key v202230c');
check(home.includes('js/beagu-home-topic-rows-v1.js?v=20261229-v202234a'),'home topic rows key v202230c -> v202234a');
for(const [name,h] of [['home',home],['search',search],['search-lv1',lv1]])check(h.includes('js/region-personal-feed-v1.js?v='+sha12('js/region-personal-feed-v1.js')),'region feed key = sha12 on '+name);

// 1) 늦게 온 명예·좋아요 순위로 주제 행을 다시 발행할 때는 keep=true — 그리드/행을 비우지 않는다.
check(school.includes('function republishTopicRows(){if(root.BeaguHomeTopicRows?.isActive()&&currentInput)publishTopicRows(true);}'),'republish helper keeps rows');
check(school.includes('function publishTopicRows(keep){'),'publishTopicRows accepts keep');
check(school.includes('},keep===true);\n return true;'),'school publish forwards keep flag');
check(rows.includes("function publish(source,provider,keep){"),'topic rows publish accepts keep');
check(rows.includes('const keepProviders=new WeakSet();'),'keep providers tracked in WeakSet');
check(rows.includes('if(keep===true)keepProviders.add(provider);'),'keep flag recorded on publish');
check(rows.includes('keepProviders.has(d.provider)&&item.provider){item.provider=d.provider;'),'same-source keep republish reuses existing row');
check(rows.includes('else{item.section.remove();items.delete(d.id);item=null;}'),'other republish still rebuilds the row');

// 2) 넓은 화면도 참여 훈장(명예)과 좋아요 순위를 첫 그리기에서 기다리지 않는다 — 700ms 데드라인 뒤 먼저 그리고, 늦으면 조용히 다시 발행.
check(school.includes("const waitHonors=!!honors&&typeof honors.then==='function';"),'honors bounded wait on desktop too');
check(school.includes('const likeRanking=likeRankingCache;'),'desktop uses cached like ranking only');
const lateHonors=school.slice(school.indexOf('if(waitHonors&&awardIndex===undefined)'));
check(lateHonors.includes('if(root.BeaguHomeTopicRows?.isActive()){republishTopicRows();return;}'),'late honors republishes topic rows on desktop');
check(lateHonors.includes('if(top&&cursor<=PAGE)resetCards();'),'narrow late honors still refreshes the mixed feed');
check(school.includes('currentInput.likeRanking===ranking)return;currentInput.likeRanking=ranking;if(root.BeaguHomeTopicRows?.isActive())republishTopicRows();'),'late like ranking republishes topic rows');
check(!school.includes('const likeRanking=narrow?likeRankingCache:await likeRankingPromise'),'desktop no longer awaits like ranking');

// 3) 주제 행 모드에서는 통합 그리드를 비우지 않는다 — 다른 피드가 먼저 그린 행이 깜빡이지 않게.
check(school.includes("if(root.BeaguHomeTopicRows?.isActive()){publishTopicRows();return;}\n grid.replaceChildren();append();}"),'school resetCards keeps topic rows');
check(region.includes("if(home&&root.BeaguHomeTopicRows?.isActive()){publishTopicRows();return;}\n grid.replaceChildren();"),'region resetCards keeps topic rows');

// 4) 지역 피드: 배구 공개 집계를 첫 그리기에서 기다리지 않고, 늦게 도착하면 keep 재발행.
check(region.includes('const vball=volleyballSettled?volleyballRows:null;'),'region uses settled volleyball only');
check(region.includes('if(home&&!volleyballSettled)void volleyball().then(rows=>{'),'region fetches volleyball in background on home');
check(region.includes('if(root.BeaguHomeTopicRows?.isActive()&&data)publishTopicRows(true);'),'late volleyball republishes region rows keep');
check(region.includes('function publishTopicRows(keep){'),'region publishTopicRows accepts keep');
check(region.includes('},keep===true);\n return true;'),'region publish forwards keep flag');

// 5) 예전 데스크탑 전용 대기(끝까지 await) 제거 확인
check(!school.includes('else awardIndex=await honors;'),'no unbounded honors await left');
check(!region.includes('home&&!narrowLayout()?await volleyball():'),'no unbounded volleyball await left');
console.log('PASS v2.02.30c local batch 21 static checks: '+n+' checks');
