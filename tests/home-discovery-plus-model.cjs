'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const plus=require('../js/beagu-home-discovery-plus-v1.js');
const base='https://baeguindex.com/index.html';
// Only polished guide articles surface as report cards: guide-index items
// with a guide-*.html link, in guide order. Unpolished r-articles and
// off-site entries never appear.
const payload={items:[
 {slug:'r001',category:'report',title:'윤문 전 리포트',url:'culture-reports.html?article=r001',published_at:'2026-12-01'},
 {slug:'guide-game',kind:'배구지수 · 게임',title:'전국 선생님과 한 판, 어떻게 시작할까요?',description:'대전 규칙을 알려드려요.',cta:'대전 시작하기',url:'guide-game.html',order:9},
 {slug:'guide-start',kind:'배구지수 · 시작하기',title:'처음 오셨다면 여기부터 볼까요?',description:'3분 동선을 따라 해 보세요.',cta:'3분 시작하기',url:'guide-start.html',order:1},
 {slug:'ext',title:'외부 글',url:'https://example.com/secret',order:2}
]};
const reports=plus.reportItems(payload,base);
assert.deepEqual(reports.map(r=>r.slug),['guide-start','guide-game']);
assert.equal(reports[0].href,'guide-start.html');
assert.equal(reports[0].description,'3분 동선을 따라 해 보세요.');
assert.equal(plus.publicHref('javascript:alert(1)',base),null);
const guideIndex=JSON.parse(fs.readFileSync('data/guide-index-v1.json','utf8'));
const live=plus.reportItems(guideIndex,base);
assert.equal(live.length,9,'nine polished guides');
for(const r of live){
 const item=guideIndex.items.find(i=>i.slug===r.slug);
 assert.equal(r.title,item.title,r.slug+' title matches guide index');
 assert.equal(r.href,item.url,r.slug+' link matches guide index');
 assert.equal(r.description,item.description,r.slug+' description matches guide index');
 assert.ok(fs.existsSync(r.href),r.slug+' page exists');
}
const menus=plus.menuItems([
 {title:'검색',href:'index.html',current:true},
 {title:'교직문화 리포트',href:'culture-reports.html'},
 {title:'플레이',href:'games.html'},
 {title:'',href:'about.html'}
]);
assert.equal(menus.length,3);
assert.match(menus[1].description,/실전 가이드/);
// Confirmed-search matching covers menu, game and report titles only.
assert.deepEqual(plus.searchMatches('교직문화 리포트',menus,reports).map(m=>m.title),
 ['교직문화 리포트'],'exact menu title ranks first');
assert.ok(plus.searchMatches('처음 오셨다면',menus,reports).some(m=>m.href==='guide-start.html'));
assert.ok(!plus.searchMatches('윤문 전',menus,reports).some(m=>m.href.includes('article=')),'unpolished reports stay hidden in search');
assert.ok(plus.searchMatches('선생님배구',menus,reports).some(m=>m.title==='선생님배구 1.0'));
assert.ok(plus.searchMatches('험난한',menus,reports).some(m=>m.title==='험난한 교직생활'));
assert.deepEqual(plus.searchMatches('없는검색어',menus,reports),[]);
assert.deepEqual(plus.searchMatches('  ',menus,reports),[]);
// Menu/game recommendations: school-exploration editorial form, shuffled,
// with random feed slots that are never the very top.
const exploration=plus.explorationItems(menus);
assert.ok(exploration.some(i=>i.group==='menu'&&i.href==='culture-reports.html'));
assert.equal(exploration.filter(i=>i.group==='game').length,2);
assert.ok(exploration.every(i=>i.kind.startsWith('배구지수 · ')&&i.title.endsWith('?')&&i.cta&&i.description));
const compare=plus.explorationItems([{title:'학교비교',href:'statistics.html',description:'학교를 나란히 놓고 비교해 보세요.'}])[0];
assert.deepEqual([compare.kind,compare.title,compare.cta],
 ['배구지수 · 학교 탐색','두 학교를 나란히 놓고 볼까요?','학교 비교하기']);
assert.deepEqual(plus.shuffled([1,2,3,4],()=>0),[2,3,4,1],'deterministic shuffle');
assert.deepEqual([...plus.shuffled([1,2,3,4])].sort(),[1,2,3,4],'shuffle keeps every item');
for(const random of [()=>0,()=>0.999999]){
 const slots=plus.placementSlots(random);
 assert.ok(slots.menuAfter>=3&&slots.menuAfter<=7,JSON.stringify(slots));
 assert.ok(slots.gameAfter>slots.menuAfter&&slots.gameAfter<=15,JSON.stringify(slots));
 assert.ok(slots.rowAfter>=1&&slots.rowAfter<=3,JSON.stringify(slots));
 assert.ok(slots.reportAfter>slots.gameAfter&&slots.reportAfter<=23,JSON.stringify(slots));
 assert.ok(slots.reportRowAfter>slots.rowAfter&&slots.reportRowAfter<=6,JSON.stringify(slots));
 assert.ok(slots.responseAfter>slots.reportAfter&&slots.responseAfter<=31,JSON.stringify(slots));
 assert.ok(slots.responseRowAfter>slots.reportRowAfter&&slots.responseRowAfter<=9,JSON.stringify(slots));
}
const communityCard=plus.explorationItems(plus.menuItems([{title:'커뮤니티 · 카리브해매너티 · YouTube (새 탭)',href:'https://www.youtube.com/@CaribeManatee/community'}]))[0];
assert.deepEqual([communityCard.kind,communityCard.title,communityCard.description,communityCard.cta],
 ['배구지수 · 커뮤니티','카리브해매너티와 이야기 나눠 볼까요?','배구지수 소식과 선생님들의 이야기예요.','YouTube 커뮤니티 열기']);
const volleyballCard=exploration.find(i=>i.href==='teacher-volleyball-duel.html');
assert.deepEqual([volleyballCard.kind,volleyballCard.title,volleyballCard.description,volleyballCard.cta],
 ['배구지수 · 게임','선생님배구, 한 판 해 볼까요?','컴퓨터 또는 전국 선생님과 25점 대결이에요. Lv.0부터','선생님배구 시작하기']);
const guideCard=plus.explorationItems([{title:'가이드',href:'guide.html',description:'9편으로 정리한 실전 사용 가이드예요.'}])[0];
assert.deepEqual([guideCard.kind,guideCard.title,guideCard.cta],['배구지수 · 가이드','배구지수, 어디부터 눌러야 할까요?','가이드 모아 보기']);
// Survey-response regional features: the reviewed public aggregate only --
// 74 survey stories across 17 regions plus the one Daegu volleyball past
// aggregate. School-profile stories never enter, every card carries its
// evidence and the missing-region note, and links land on the region story.
const regional=JSON.parse(fs.readFileSync('data/regional-culture-stories-v1.json','utf8'));
const responses=plus.responseItems(regional);
assert.equal(responses.length,75,'74 survey stories + Daegu volleyball aggregate');
assert.equal(new Set(responses.map(i=>i.region)).size,17,'all 17 regions');
assert.ok(responses.every(i=>i.group==='response'&&i.kind==='배구지수 · 응답으로 본 '+i.region&&
 i.title&&i.description&&i.evidence.includes('다른 지역')&&i.evidence.includes('유효')&&
 i.evidence.includes('개교')&&i.years.length>=1&&
 i.note.startsWith('여기에 없는 지역이 낮다는 뜻은 아니다')&&
 i.href==='survey.html?region='+encodeURIComponent(i.region)+'#tc-region-stories'&&i.cta));
const volleyball=responses.find(i=>i.id==='response-대구-historical_workload_volleyball_2023_daegu');
assert.ok(volleyball,'Daegu volleyball aggregate included');
assert.match(volleyball.evidence,/2023 대구 90\.2% · 다른 지역 71\.6% · 유효 학교: 대구 128개교 · 다른 지역 2,599개교/);
assert.deepEqual(volleyball.years,[2023]);
assert.ok(!responses.some(i=>i.id.includes('profile')),'school-profile stories stay out');
assert.ok(!responses.some(i=>i.id.includes('school_events')||i.id.includes('documents_2024_jeju')),
 'other historical workload items stay out of this feed');
assert.deepEqual(plus.responseItems(null),[]);
assert.deepEqual(plus.responseItems({...regional,regions:regional.regions.slice(0,16)}),[],
 'incomplete regional aggregate is refused, never read as low or zero');
console.log('HOME DISCOVERY PLUS MODEL PASS: public reports only, menu notes, confirmed-search title matching, exploration-form menu/game recommendations and report row with random feed slots, none fixed at the top');
