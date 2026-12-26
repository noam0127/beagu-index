'use strict';
const assert=require('node:assert/strict'),C=require('../js/personal-discovery-v1.js'),M=require('../js/region-personal-feed-v1.js');
const now=Date.UTC(2026,11,10),id=i=>String(7000000+i);
const rows=Array.from({length:26},(_,i)=>[id(i),'학교'+i,i<6?'부산':i<12?'강원':i<18?'경남':i<24?'충북':'재외한국학교',i<6?'부산광역시동래교육지원청':i<12?'강원특별자치도강릉교육지원청':i<14?'창원교육지원청':i<16?'창원교육지원청(마산센터)':i<18?'창원교육지원청(진해센터)':i<24?'충청북도충주교육지원청':'일본','공립']);
const directory=C.directoryIndex({schema_version:2,source:'public.schools',generated_at:'2026-12-10',count:rows.length,rows});
const basics=new Map(rows.map((r,i)=>[r[0],{student_count:i===0?0:100+i,teacher_total:5,male_teacher_ratio:0,second_grade_teacher_ratio:20}]));
const historyIndex=new Map(rows.map((r,i)=>[r[0],{percentiles:[i<12?20:40,40,60]}]));
const history=C.addHistory(null,'schools',id(0),now);
const input={directory,basics,historyIndex,history,seed:'test',now};
const p=M.model({...input,level:0}),q=M.model({...input,level:1});let n=0;
const check=(v,m)=>{assert.ok(v,m);n++;};
check(p.profiles.size===9,'4 offices,4 provinces,1 countrywide');check(p.profiles.get(M.NATIONAL).count===24,'domestic national denominator');
check(p.profiles.get(C.regionKey('경남','창원교육지원청')).count===6,'merged Changwon subareas');
check(![...p.profiles.values()].some(r=>r.region==='재외한국학교'),'overseas stays in legacy search');
check(p.ordered.every(r=>r.mean===null&&!r.historicRank),'Lv0 has no gated history');
check(Math.abs(q.profiles.get(M.NATIONAL).mean-130/3)<1e-8,'equal-weight national history');
check(q.profiles.get(M.NATIONAL).historicRank===null,'national no rank');
check(q.profiles.get(C.regionKey('경남','창원교육지원청')).historicRank.national.place===1,'tie competition rank');
check(q.profiles.get(C.regionKey('충북','충청북도충주교육지원청')).historicRank.national.place===1,'same displayed score shares rank');
check(q.profiles.get(C.regionKey('강원','강원특별자치도강릉교육지원청')).historicRank.national.place===3,'tie leaves next rank gap');
check(q.profiles.get(C.regionKey('부산')).historicRank.local===null,'province no local rank');
check(M.filtered(q.ordered,'office','부산 동래').length===1,'query example');
check(M.filtered(q.ordered,'province','강원 전체')[0].name==='강원 전체','province name and query');
check(M.filtered(q.ordered,'national','전국').length===1,'one national card');
check(M.queryScope('강원 전체','office')==='province'&&M.queryScope('전국','office')==='national','exact scope search');
check(M.queryScope('강원','office')==='province'&&M.queryScope('부산','office')==='province','bare province automatically selects aggregate');
check(M.queryScope('강원 강','province')==='office','continued typing switches to office');
check(M.filtered(q.ordered,'province','강원')[0].name==='강원 전체','bare province aggregate');
check(M.suggestions(q.ordered,'강')[0].name==='강원 전체'&&M.suggestions(q.ordered,'강').some(r=>r.name==='강원 · 강릉'),'prefix autocomplete includes province and office');
check(M.suggestions(q.ordered,'동래').some(r=>r.name==='부산 · 동래'),'office substring autocomplete');
const anchor=q.profiles.get(C.regionKey('강원','강원특별자치도강릉교육지원청'));
check(M.similar(q.profiles,anchor,0).length===0,'Lv0 locked');
check(M.similar(q.profiles,anchor,1).length===3,'Lv1 gets recommendations without manual search');
check(M.similar(q.profiles,anchor,1).every(x=>x.region.kind==='office'&&x.region.id!==anchor.id),'same scope and no self');
check(M.similar(q.profiles,q.profiles.get(M.NATIONAL),2).length===0,'no national peer');
check(p.profiles.get(C.regionKey('부산')).facts.male_teacher_ratio.value===0,'true zero');
check(new Set(q.ordered.map(r=>r.id)).size===q.profiles.size,'unique and all searchable');
const visited=C.addHistory(history,'regions',anchor.id,now);
check(M.model({...input,history:visited,level:1}).ordered.some(r=>r.id===anchor.id),'visited can still be searched');
check(M.model({...input,history:{...history,paused:true},level:1}).ordered.every(r=>r.score===0),'paused profile');
console.log('PASS region exploration model: '+n+' checks');
const fs=require('node:fs'),path=require('node:path'),read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const ui=read('js/region-personal-feed-v1.js'),css=read('styles/region-personal-feed-v1.css');
check(!/leaderIndex|public-region-leaders|교육감|교육장/.test(ui),'no personal names');
const mergedDiscovery=read('home.html').includes('id="beaguUnifiedDiscovery"');
if(mergedDiscovery){
 check(JSON.stringify(M.cardContent('office'))===JSON.stringify({slogan:false,analysis:true}),'office only reviewed analysis');
 check(JSON.stringify(M.cardContent('province'))===JSON.stringify({slogan:true,analysis:true}),'province reviewed slogan and analysis');
 check(JSON.stringify(M.cardContent('national'))===JSON.stringify({slogan:false,analysis:false}),'national has no invented local story');
 check(ui.includes('배구지수 분석')&&ui.includes('BeaguRegionStrengths177?.lookup')&&ui.includes('BeaguRegionalStories?.headline')&&ui.includes('BeaguRegionExplore?.mottoFor'),'both reviewed story sources and approved motto registry');
 check(ui.includes("text!==r.region+'의 교직문화 이야기'")&&ui.includes('feature.remove()'),'no fabricated analysis when editorial source is missing');
}else check(ui.includes('배구지수가 발견한 지역의 특징')&&ui.includes('BeaguRegionStrengths177?.lookup')&&!ui.includes('BeaguRegionalStories?.headline'),'vetted office-only strength connected without legacy province headlines');
check(ui.includes(mergedDiscovery?"['office','교육지원청'],['province','교육청'],['national',NATIONAL_NAME]":"['office','교육지원청'],['province','교육청'],['national','전국']"),'only three scope tags');
if(mergedDiscovery){check(q.profiles.get(M.NATIONAL).name==='대한민국','national identity renamed without changing key');for(const alias of ['전국','전국 평균','대한민국','대한민국 평균'])check(M.filtered(q.ordered,'national',alias).length===1&&M.queryScope(alias,'office')==='national','national alias '+alias);}
check(ui.includes("node('h2','region-detail-schools-label',detailTab==='offices'?'소속 교육지원청':'소속 학교')")&&ui.includes("sim.setAttribute('aria-label','연관 학교·지역')")&&ui.includes("section('지역분석',2)"),'ordered tiered detail');
check(ui.includes("const peers=similar(data.profiles,r,level,data.profiles.size)")&&ui.includes('analysisRows(data.profiles,r,level)'),'all comparable regions and real analysis');
check(M.analysisRows(q.profiles,anchor,0).length===0&&M.analysisRows(q.profiles,anchor,1).length===0,'Lv0/1 analysis locked');
check(M.analysisRows(q.profiles,anchor,2).find(x=>x.key==='history').selected===null,'a ranking value cannot substitute for the cumulative score');
const means=new Map([[anchor.id,{status:'ready',mean:42,years:[2023,2024,2025,2026],schoolCount:6}]]);
const analysis=M.analysisRows(q.profiles,anchor,2,means);
check(analysis.length===5&&analysis.every(x=>x.comparisons.length===2),'office compares province and national, five metrics');
check(analysis.find(x=>x.key==='history').selected.n===6,'verified history denominator');
check(analysis.find(x=>x.key==='male_teacher_ratio').selected.value===0,'analysis preserves real zero');
check(analysis.find(x=>x.key==='male_teacher_ratio').comparisons.every(x=>x.difference===0),'zero differences are valid');
check(M.analysisRows(q.profiles,q.profiles.get(M.NATIONAL),2).every(x=>x.comparisons.length===0),'national never compares itself');
check(M.analysisRows(q.profiles,q.profiles.get(C.regionKey('부산')),2).every(x=>x.comparisons.length===1),'province compares national only');
const tiny=new Map(q.profiles),suppressed={...anchor,mean:null,meanN:null};tiny.set(anchor.id,suppressed);
check(M.analysisRows(tiny,suppressed,2).find(x=>x.key==='history').selected===null,'missing historic score remains missing');
check(M.analysisRows(tiny,suppressed,2).find(x=>x.key==='history').comparisons.every(x=>x.difference===null),'no subtraction from withheld value');
check(!ui.includes('2026 평균 배구지수 백분위')&&!ui.includes('집계 준비 중'),'2026 regional scores and placeholders excluded from this release');
check(ui.includes('역대 평균 배구지수 백분위 (2023~2026)')&&ui.includes('if(level>=1)loadPeriod(item,[r.id]')&&ui.includes("'전국 순위 '+rankText(r.historicRank?.national)")&&ui.includes("'지역 순위 '+rankText(r.historicRank?.local)")&&ui.includes("rank.place+'위('+rank.total+')'"),'cumulative score is gated and rank shows compact place(total)');
check(!ui.includes('region-feed-note')&&!ui.includes('유효 학교가 5개교 이상일 때 표시합니다')&&!ui.includes('참여 학교 기록이며 전체 교직문화 평가가 아닙니다')&&!ui.includes('역대 지수는 최소 5개 유효 학교의 공개 승인 자료에 한합니다'),'v2.02.28 small regional notes removed');
check(css.includes('.region-feed-scores{display:grid;grid-template-columns:minmax(0,1fr)'),'one historical score spans full card');
check(ui.includes('Date.parse(v.expires_at)<=Date.now()')&&ui.includes('signal.aborted||t!==session()'),'expired or changed session rejected');
check(ui.includes("setView(id?'loading'")&&css.includes('html[data-region-feed-view="loading"] #results'),'old school results hidden while verifying');
check(ui.includes('if(restore)scope=restore.scope'),'scope restored on in-page back');
check(ui.includes("detailTab='schools'")&&ui.includes('basic.append(detailRail(r,schools))'),'schools default and rail inside card');
check(ui.indexOf('a.append(block)')>=0&&ui.indexOf('a.append(block)')<ui.indexOf("const heading=node('div','school-name')"),'province motto precedes region name');
check(M.cardContent('province').slogan&&!M.cardContent('office').slogan&&!M.cardContent('national').slogan&&ui.includes('if(content.slogan)'),'only province cards have official motto');
check(ui.includes("queryForm?.addEventListener('submit'")&&css.includes('.region-search-row button')&&css.includes('.region-search-wordmark'),'school-style search form and action');
check(css.includes('#regionPanel #beaguEducationMotto{display:none!important}'),'lower duplicate motto suppressed');
check(ui.includes(mergedDiscovery?"if(!host||!h||(!home&&(!panel||!region||!office))||doc.documentElement.dataset.homeSearchEmbed==='1')return;":"if(!host||!h||!panel||!region||!office||doc.documentElement.dataset.homeSearchEmbed==='1')return;"),'school embed untouched');
check(ui.includes('if(input)showBrowse();else queue();'),'back during loading retries');
check(ui.includes('level>=1&&(!activeToken||activeToken!==session())'),'similar cards recheck current session');
check(css.includes('min-height:22px')&&css.includes('min-height:44px')&&css.includes('.region-scope-chip span'),'compact visible pills with touch hit target');
check(css.includes('max-width:1240px!important')&&css.includes('repeat(3,minmax(0,1fr))')&&css.includes('@media(max-width:768px)'),'responsive layout');
for(const p of ['search.html','search-lv1.html']){
 const s=read(p);check(s.includes('id="beaguRegionPersonalFeed"')&&!s.includes('id="beaguRegionInterest"'),'old ranking removed');
 // v2.02.26 — 지역검색 첫 화면 최하단 공지사항(#107·백로그 38)
 check(s.includes('id="beaguHomeNoticeBody"')&&s.includes('class="beagu-common-footer"')&&s.includes('beagu-home-notice-public-v1.js?v='),'first screen bottom notice restored');
 check(!s.includes('id="beaguInterest"')&&s.includes('id="results"')&&s.includes('js/beagu-regional-stories-v2.js'),'deployed school feed and region stories preserved');
 check(s.includes('예: 강릉, 부산 동래, 강원 전체, 대한민국'),'search examples');
}
console.log('PASS model + structure: '+n+' checks');

const Strength=require('../js/region-strengths-177-v1.js');
const counts={};for(const entry of Strength.all())counts[entry.region]=(counts[entry.region]||0)+1;
const expected={강원:17,경기:25,경남:18,경북:22,광주:2,대구:5,대전:2,부산:5,서울:11,세종:1,울산:2,인천:5,전남:22,전북:14,제주:2,충남:14,충북:10};
check(Strength.count===177&&Object.keys(counts).length===17,'all 177 office/unit stories from 17 provinces');
check(JSON.stringify(counts)===JSON.stringify(expected),'each province office count is exact');
check(new Set(Strength.all().map(x=>x.region+'|'+x.office)).size===177,'no cross-province collisions');
check(new Set(Strength.all().map(x=>x.topic)).size>=10,'story topics are diverse');
check(Strength.lookup('강원','강원특별자치도강릉교육지원청')?.office==='강릉','official office prefix matching');
check(Strength.lookup('광주','전남광주통합특별시광주동부교육지원청')?.office==='동부','merged Gwangju alias');
check(Strength.lookup('전남','전남광주통합특별시동부교육지원청')===null,'same-name office never leaks across province');
check(Strength.lookup('경남','창원교육지원청(마산센터)')?.office==='창원','Changwon subcenter normalized');
check(Strength.lookup('경남','창원교육지원청(진해센터)')?.office==='창원','Changwon Jinhae subcenter normalized');
check(Strength.lookup('세종','')?.office==='세종','single Sejong province case');
check(Strength.lookup('서울','동부')?.region==='서울'&&Strength.lookup('대전','동부')?.region==='대전','same named offices remain distinct');
check(Strength.lookup('재외한국학교','동부')===null&&Strength.lookup('경기','없는지역')===null,'no invented fallback text');
check(Strength.all().every(v=>v.years==='2023~2025'&&v.text&&v.text.endsWith('곳.')||v.years==='2023~2025'&&v.text.endsWith('지역.')),'complete one-sentence snippets');
check(!Strength.all().some(v=>/공시가격|교권침해|학부모 민원|Q31|Q50|Q51|사생활|개인정보/.test(v.text)),'no disallowed topics or raw private responses');
check(!ui.includes('source_snapshot_at')&&!ui.includes('beagu_2026_results_snapshot'),'no withheld 2026 payload path');
for(const file of ['search.html','search-lv1.html']){
 const page=read(file);
 check(page.indexOf('js/region-strengths-177-v1.js')>=0&&page.indexOf('js/region-strengths-177-v1.js')<page.indexOf('js/region-personal-feed-v1.js'),'region editorial source loaded before region UI');
 check(/styles\/region-personal-feed-v1\.css\?v=[^"\s]+/.test(page),'versioned UI stylesheet');
 check(/js\/region-personal-feed-v1\.js\?v=[^"\s]+/.test(page),'versioned topic-row producer, card, history and honor revision');
 check(page.includes('js/beagu-recent-views-v1.js?v=20261213-r2')&&page.indexOf('js/beagu-recent-views-v1.js')<page.indexOf('js/region-personal-feed-v1.js'),'device history initialized before region detail');
 check(page.includes('js/beagu-region-honor-v1.js?v=20261215-season-r1'),'region honor loader present');
 check(page.includes('styles/beagu-region-honor-v1.css?v=20261215-season-r1'),'region honor stylesheet present');
}
check(css.includes('.region-feed-strength-text')&&css.includes('word-break:keep-all'),'responsive full sentence visible');
console.log('PASS region strengths: '+(n)+' assertions across catalog, aliases, copy and UI integration');

// Validate autocomplete against the complete public directory, not a handpicked sample.
const publicDirectory=C.directoryIndex(JSON.parse(read('data/public-compare-school-directory-v1.json')));
const full=M.model({directory:publicDirectory,level:0,seed:'full-directory-test',now});
const provinceNames='서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' ');
for(const province of provinceNames){
 check(M.queryScope(province,'office')==='province','bare province '+province);
 const cards=M.filtered(full.ordered,'province',province);
 check(cards.length===1&&cards[0].name===province+' 전체','one exact aggregate '+province);
 check(M.suggestions(full.ordered,province)[0]?.id===cards[0].id,'province aggregate first '+province);
}
check(M.suggestions(full.ordered,'강').slice(0,2).map(r=>r.name).join('|')==='강원 전체|강원 · 강릉','requested Hangul prefix order');
check(M.filtered(full.ordered,M.queryScope('동래','office'),'동래').map(r=>r.name).join('|')==='부산 · 동래','requested Dongnae search');
check(M.filtered(full.ordered,M.queryScope('강원 강릉','province'),'강원 강릉').map(r=>r.name).join('|')==='강원 · 강릉','scoped office search');
check(M.filtered(full.ordered,'national','대한민국').length===1,'national alias');
check(M.suggestions(full.ordered,'동부').filter(r=>r.kind==='office').some(r=>r.region==='서울')&&M.suggestions(full.ordered,'동부').filter(r=>r.kind==='office').some(r=>r.region==='대전'),'ambiguous office names remain separate');
check(ui.includes("if(e.key==='Escape'){e.preventDefault();closeSuggestions();return;}"),'Escape cannot clear native search field');
check(css.includes('.region-detail-header{scroll-margin-top:88px}'),'fixed header scroll clearance');
console.log('PASS full public directory: '+n+' total assertions, '+publicDirectory.size+' schools, '+full.profiles.size+' region profiles');

check(ui.includes('renderDetailContent(r,schools);')&&ui.includes('data?.profiles.get(r.id)!==r'),'tab changes require current region and update only lower content');
const railSource=ui.slice(ui.indexOf('function detailRail('),ui.indexOf('function renderDetailContent('));
check(!railSource.includes('renderDetail(r)')&&!railSource.includes('replaceChildren('),'tab switching does not rebuild basic card');
check(ui.includes('regionFeedDetail:true')&&!ui.includes('onSelected:()=>root.requestAnimationFrame'),'detail office loading cannot schedule a late header scroll');
check(read('search.html').includes("!event.detail?.regionFeedDetail)results.scrollIntoView"),'legacy public ranking scroll retained, detail scroll suppressed');
check(read('js/level-search.js').includes("if(!regionFeedDetail)$('results').scrollIntoView")&&read('js/level-search.js').includes('event.detail?.regionFeedDetail===true'),'authenticated ranking scroll retained, detail scroll suppressed');
check(read('search-lv1.html').includes('js/level-search.js?v=20261223-menu-unify-r2'),'authenticated national-sort script cache updated');
console.log('PASS in-place region tabs and scroll contracts: '+n+' total assertions');

check(ui.includes("if(route()&&visible())setView('loading');"),'detail invalidation hides external result list synchronously');
console.log('PASS synchronous detail invalidation: '+n+' total assertions');

check(!/similarOpen|region-detail-similar-button|과 비슷한 곳/.test(ui),'no duplicate similar toggle');
const directSimilar=ui.slice(ui.indexOf('function renderSimilarFeed('),ui.indexOf('function detailRail('));
check(directSimilar.includes('list.append(card(p.region))')&&!directSimilar.includes('p.reason'),'bottom recommendations reuse normal cards without repeated explanations');
check(ui.includes("?[['schools','소속학교'],['offices','소속 교육지원청'],['analysis','지역분석']]")&&ui.includes(":[['schools','소속학교'],['analysis','지역분석']]")&&ui.includes('const detailTabs=detailTabsFor(r);')&&!ui.includes("detailTab==='similar'"),'province detail adds affiliated offices tab; similar recommendations are always below detail, not a separate tab');
for(const file of ['search.html','search-lv1.html']){const html=read(file);check(html.includes('data-region-removed-survey hidden')&&html.includes('data-region-compact-heading')&&!html.includes('우리 지역의 학교를 살펴보고'),'crossed-out top blocks removed from visual flow '+file);}
check(css.includes('[data-region-removed-survey]{display:none!important}')&&css.includes('clip-path:inset(50%)!important'),'old top blocks have no visible space');
console.log('PASS compact regional search and direct similar cards: '+n+' total assertions');

// DEV-0777: execute cumulative participation medal tests with regional model checks.
require('./region-honor-v1.test.cjs');

// DEV-0799: keep the combined hall/search model on the existing regional test path.
require('./dev0797-honor-explorer.test.cjs');
