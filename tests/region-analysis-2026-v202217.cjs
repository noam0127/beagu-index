'use strict';
// v2.02.17 — 2026 지역분석 계약 테스트: 분야별지수 8종 + 문항별 응답(평균·상위 5개 보기)
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const M=require('../js/region-personal-feed-v1.js');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
let n=0;const check=(v,m)=>{assert.ok(v,m);n++;};
const ui=read('js/region-personal-feed-v1.js'),css=read('styles/region-personal-feed-v1.css');
const search=read('search.html'),lv1=read('search-lv1.html');
const sha12=p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'..',p))).digest('hex').slice(0,12);

// 1) 소스 계약: 공개 표 3개, REST 경로, Lv.2 잠금 안에서만 읽는다
check(M.ANALYSIS_2026_TABLES.domain==='beagu_region_2026_domain_v1'&&M.ANALYSIS_2026_TABLES.question==='beagu_region_2026_question_v1'&&M.ANALYSIS_2026_TABLES.option==='beagu_region_2026_question_option_v1','three public 2026 tables');
check(ui.includes("/rest/v1/'+ANALYSIS_2026_TABLES[kind]"),'REST path built from table names');
check(ui.includes("region_key:'in.('")&&ui.includes("region_key:'eq.'+own"),'region key filters');
check(ui.includes("if(level!==2||!activeToken||activeToken!==session())lock(analysis,'Lv.2부터 지역분석을 열람할 수 있어요.')"),'existing Lv.2 lock text kept');
check(ui.includes('renderAnalysis2026(analysis2026,r)')&&ui.indexOf('renderAnalysis2026(analysis2026,r)')>ui.indexOf("if(r.kind==='office'||r.kind==='province'){"),'2026 analysis renders inside unlocked branch');
check(ui.includes("const ANALYSIS_2026_STAGE_TITLES=Object.freeze({1:'1단계 · 필수 핵심 문항',2:'2단계 · 근무시간 · 복무',3:'3단계 · 교직원 · 업무분장',4:'4단계 · 학교문화 · 종합'})"),'four stage titles');
check(ui.includes("['2026 분야별지수',analysis2026.querySelector('#regionAnalysis2026Domain')]")&&ui.includes("['2026 문항별 응답',analysis2026.querySelector('#regionAnalysis2026Questions')]"),'jump links to 2026 sections');
check(ui.includes("['Q31','Q50','Q51'].includes(q.question_id)"),'client rejects excluded questions');
check(css.includes('.region-q-option{display:grid')&&css.includes('.region-q-opt-bar')&&css.includes('.region-sample-tag')&&css.includes('.region-analysis-2026'),'2026 analysis styles present');
check(search.includes('styles/region-personal-feed-v1.css?v='+sha12('styles/region-personal-feed-v1.css'))&&search.includes('js/region-personal-feed-v1.js?v=20270101-tiers1'),'search.html cache keys v2.02.45 (css sha12 · js 20270101-tiers1)');
check(lv1.includes('styles/region-personal-feed-v1.css?v='+sha12('styles/region-personal-feed-v1.css'))&&lv1.includes('js/region-personal-feed-v1.js?v=20270101-tiers1'),'search-lv1.html cache keys v2.02.45 (css sha12 · js 20270101-tiers1)');
check(!/지역분석[\s\S]{0,40}2026[\s\S]{0,20}Lv\.1/.test(ui),'no level change introduced');

// 2) 지역 키·비교 대상
const office={id:'부산\u001f부산광역시동래교육지원청',region:'부산',office:'부산광역시동래교육지원청',kind:'office'};
const province={id:'부산\u001f',region:'부산',office:'',kind:'province'};
const national={id:M.NATIONAL,region:'전국',office:'',kind:'national'};
check(M.analysis2026RegionKey(office)==='부산/부산광역시동래교육지원청','office key');
check(M.analysis2026RegionKey(province)==='부산','province key');
check(M.analysis2026RegionKey(national)==='national','national key');
check(JSON.stringify(M.analysis2026Refs(office))===JSON.stringify(['부산','national']),'office refs province+national');
check(JSON.stringify(M.analysis2026Refs(province))===JSON.stringify(['national']),'province refs national only');
check(M.analysis2026Refs(national).length===0,'national never compares itself');

// 3) 분야별지수 모델 (실제 공개 표 값 그대로)
const domainRows=[
 {region_key:'national',domain_key:'D26R4_01',domain_label:'교직관행',meaning:'기존 관행을 따르라는 압력',n_schools:1085,avg_value:36.6,low_sample:false},
 {region_key:'national',domain_key:'D26R4_07',domain_label:'학교환경',meaning:'시설 부족과 급식 부담',n_schools:807,avg_value:34.3,low_sample:false},
 {region_key:'부산',domain_key:'D26R4_01',domain_label:'교직관행',meaning:'기존 관행을 따르라는 압력',n_schools:90,avg_value:42.0,low_sample:false},
 {region_key:'부산',domain_key:'D26R4_07',domain_label:'학교환경',meaning:'시설 부족과 급식 부담',n_schools:57,avg_value:27.8,low_sample:false},
 {region_key:'부산',domain_key:'D26R4_01',domain_label:'교직관행',meaning:'중복',n_schools:1,avg_value:1.0,low_sample:true},
 {region_key:'부산',domain_key:'D26R4_09',domain_label:'기타',meaning:'x',n_schools:5,avg_value:50,low_sample:false},
 {region_key:'부산',domain_key:'D26R4_02',domain_label:'교직원 문화',meaning:'x',n_schools:0,avg_value:50,low_sample:false},
 {region_key:'부산',domain_key:'D26R4_03',domain_label:'복무관행',meaning:'x',n_schools:12,avg_value:101,low_sample:false},
 {region_key:'부산',domain_key:'D26R4_04',domain_label:'업무부하',meaning:'x',n_schools:12,avg_value:30,low_sample:'no'},
 {region_key:'서울',domain_key:'D26R4_01',domain_label:'교직관행',meaning:'x',n_schools:12,avg_value:30,low_sample:false},
 null,42,{region_key:'부산',domain_key:'D26R4_05',domain_label:'',meaning:'x',n_schools:12,avg_value:30,low_sample:false}
];
const dm=M.analysis2026DomainModel(domainRows,['부산','national']);
check(dm.get('부산').size===2&&dm.get('national').size===2,'valid domain rows kept, invalid rejected');
check(dm.get('부산').get('D26R4_01').value===42&&dm.get('부산').get('D26R4_01').n===90,'office value and n');
check(dm.get('부산').get('D26R4_01').meaning==='기존 관행을 따르라는 압력','first duplicate wins');
check(dm.get('부산').get('D26R4_07').value===27.8&&dm.get('national').get('D26R4_07').n===807,'comparison reference n');
check(!dm.has('서울')&&!dm.get('부산').has('D26R4_02')&&!dm.get('부산').has('D26R4_03')&&!dm.get('부산').has('D26R4_04')&&!dm.get('부산').has('D26R4_05'),'scope, domain key, n and range validation');
check(M.analysis2026DomainModel('bad',['부산']).size===0,'non-array rows yield empty model');
const low=M.analysis2026DomainModel([{region_key:'부산',domain_key:'D26R4_01',domain_label:'교직관행',meaning:'m',n_schools:2,avg_value:40,low_sample:true}],['부산']);
check(low.get('부산').get('D26R4_01').lowSample===true,'low sample flag kept');

// 4) 문항 모델 (부산 실제 공개 표 값)
const qRows=[
 {question_id:'Q01',row_idx:-1,stage:1,question_title:'교직원 친목·체육·회식에 참여하지 않겠다는 선택이 자연스럽게 받아들여진다.',row_label:null,measure_kind:'ordinal',n_responses:136,n_answered:139,n_schools:100,mean_value:3.74,mean_label:'그렇다',scale:5,low_sample:false},
 {question_id:'Q19',row_idx:-1,stage:2,question_title:'학교가 정한 통상적인 출근 시각을 알려 주세요.',row_label:null,measure_kind:'time',n_responses:135,n_answered:135,n_schools:99,mean_value:505.3,mean_label:'08:25',scale:null,low_sample:false},
 {question_id:'Q22',row_idx:0,stage:2,question_title:'현재 학교의 장기재직휴가 사용·승인 분위기는 어떻습니까?',row_label:'자격을 갖춘 동료교사가 장기재직휴가를 실제로 사용한 사례가 있다',measure_kind:'ordinal',n_responses:118,n_answered:135,n_schools:99,mean_value:4.66,mean_label:'매우 그렇다',scale:5,low_sample:false},
 {question_id:'Q22',row_idx:1,stage:2,question_title:'현재 학교의 장기재직휴가 사용·승인 분위기는 어떻습니까?',row_label:'자격을 갖춘 교사는 주변의 눈치를 보지 않고 장기재직휴가를 신청할 수 있다',measure_kind:'ordinal',n_responses:115,n_answered:135,n_schools:99,mean_value:4.32,mean_label:'그렇다',scale:5,low_sample:false},
 {question_id:'Q22',row_idx:2,stage:2,question_title:'현재 학교의 장기재직휴가 사용·승인 분위기는 어떻습니까?',row_label:'관리자는 정당한 운영상 사유가 없다면 장기재직휴가 신청을 승인한다',measure_kind:'ordinal',n_responses:117,n_answered:135,n_schools:99,mean_value:4.5,mean_label:'매우 그렇다',scale:5,low_sample:false},
 {question_id:'Q26',row_idx:-1,stage:2,question_title:'현재 학교에서 교사가 담당하는 행정업무를 모두 선택해 주세요.',row_label:null,measure_kind:'multi',n_responses:134,n_answered:134,n_schools:99,mean_value:null,mean_label:null,scale:null,low_sample:false},
 {question_id:'Q31',row_idx:-1,stage:3,question_title:'교권침해 관련 병가·퇴직',row_label:null,measure_kind:'choice',n_responses:134,n_answered:134,n_schools:99,mean_value:null,mean_label:null,scale:null,low_sample:false},
 {question_id:'Q50',row_idx:-1,stage:4,question_title:'종합평가',row_label:null,measure_kind:'choice',n_responses:134,n_answered:134,n_schools:99,mean_value:null,mean_label:null,scale:null,low_sample:false},
 {question_id:'Q51',row_idx:-1,stage:4,question_title:'자유 서술',row_label:null,measure_kind:'choice',n_responses:134,n_answered:134,n_schools:99,mean_value:null,mean_label:null,scale:null,low_sample:false},
 {question_id:'Q02',row_idx:-1,stage:1,question_title:'bad n',row_label:null,measure_kind:'ordinal',n_responses:-1,n_answered:1,n_schools:1,mean_value:3,mean_label:'그렇다',scale:5,low_sample:false},
 {question_id:'Q03',row_idx:-1,stage:1,question_title:'ordinal without scale',row_label:null,measure_kind:'ordinal',n_responses:10,n_answered:10,n_schools:3,mean_value:3,mean_label:'그렇다',scale:null,low_sample:false},
 {question_id:'Q04',row_idx:-1,stage:1,question_title:'multi with mean',row_label:null,measure_kind:'multi',n_responses:10,n_answered:10,n_schools:3,mean_value:3,mean_label:null,scale:null,low_sample:false},
 {question_id:'Q05',row_idx:0,stage:1,question_title:'grid missing row label',row_label:null,measure_kind:'ordinal',n_responses:10,n_answered:10,n_schools:3,mean_value:3,mean_label:'그렇다',scale:5,low_sample:false},
 {question_id:'Q06',row_idx:-1,stage:2,question_title:'unknown measure',row_label:null,measure_kind:'scale',n_responses:10,n_answered:10,n_schools:3,mean_value:3,mean_label:null,scale:5,low_sample:false},
 {question_id:'Q07',row_idx:-1,stage:1,question_title:'low',row_label:null,measure_kind:'ordinal',n_responses:3,n_answered:3,n_schools:1,mean_value:5,mean_label:'매우 그렇다',scale:5,low_sample:true},
 {question_id:'Q28',row_idx:-1,stage:3,question_title:'학부모 민원은 주로 누가 처음 대응합니까?',row_label:null,measure_kind:'choice',n_responses:140,n_answered:140,n_schools:100,mean_value:null,mean_label:null,scale:null,low_sample:false},
 {question_id:'Q49',row_idx:0,stage:4,question_title:'현재 학교에 대한 종합평가를 알려 주세요.',row_label:'전반적으로 현재 학교에서 근무하는 데 만족한다',measure_kind:'ordinal',n_responses:138,n_answered:140,n_schools:100,mean_value:3.6,mean_label:'그렇다',scale:5,low_sample:false},
 {question_id:'Q49',row_idx:1,stage:4,question_title:'현재 학교에 대한 종합평가를 알려 주세요.',row_label:'개인적인 이동 사정을 제외하면 현재 학교에서 계속 근무하고 싶다',measure_kind:'ordinal',n_responses:138,n_answered:140,n_schools:100,mean_value:3.8,mean_label:'그렇다',scale:5,low_sample:false}
];
const oRows=[
 {question_id:'Q26',row_idx:-1,option_rank:1,option_label:'예산 품의',count:108,share_pct:80.6},
 {question_id:'Q26',row_idx:-1,option_rank:2,option_label:'교과서 구입',count:105,share_pct:78.4},
 {question_id:'Q26',row_idx:-1,option_rank:3,option_label:'학교 홈페이지 관리',count:102,share_pct:76.1},
 {question_id:'Q26',row_idx:-1,option_rank:4,option_label:'정보공시',count:98,share_pct:73.1},
 {question_id:'Q26',row_idx:-1,option_rank:5,option_label:'물품 구입',count:88,share_pct:65.7},
 {question_id:'Q26',row_idx:-1,option_rank:1,option_label:'중복 순위',count:1,share_pct:1},
 {question_id:'Q26',row_idx:-1,option_rank:6,option_label:'순위 밖',count:10,share_pct:7.5},
 {question_id:'Q26',row_idx:-1,option_rank:2,option_label:'점유율 초과',count:10,share_pct:101},
 {question_id:'Q01',row_idx:-1,option_rank:1,option_label:'무시된다',count:1,share_pct:1},
 {question_id:'Q28',row_idx:-1,option_rank:1,option_label:'담임교사',count:90,share_pct:64.3},
 {question_id:'Q28',row_idx:-1,option_rank:2,option_label:'담임교사와 부장교사 등',count:30,share_pct:21.4}
];
const stages=M.analysis2026QuestionModel(qRows,oRows);
check(stages.length===4&&stages.every(s=>s.questions.length>0),'four stages grouped from rows');
const stage1=stages.find(s=>s.stage===1),stage2=stages.find(s=>s.stage===2);
check(stage1.title==='1단계 · 필수 핵심 문항'&&stage2.title==='2단계 · 근무시간 · 복무','stage titles');
check(!stages.some(s=>s.questions.some(q=>['Q02','Q03','Q04','Q05','Q06','Q31','Q50','Q51'].includes(q.questionId))),'invalid rows and protected questions excluded');
check(JSON.stringify(stage1.questions.map(q=>q.questionId))===JSON.stringify(['Q01','Q07']),'questions sorted by id within stage');
const q1=stage1.questions[0].rows[0];
check(q1.measure==='ordinal'&&q1.mean===3.74&&q1.meanLabel==='그렇다'&&q1.scale===5&&q1.n===136&&q1.nSchools===100&&q1.lowSample===false,'ordinal row fields');
const schoolsOnly=row=>row.schoolsOnly===true&&row.options.length===0&&
 ['n','nAnswered','mean','meanLabel','lowSample'].every(key=>!(key in row));
check(schoolsOnly(stage1.questions[1].rows[0]),'stale single-school row retains only school coverage');
const optionFixture=qRows.find(q=>q?.question_id==='Q26');
for(const overrides of [{n_schools:1},{n_answered:null},{n_responses:undefined}]){
 const masked=M.analysis2026QuestionModel([{...optionFixture,...overrides}],oRows)[0].questions[0].rows[0];
 check(schoolsOnly(masked)&&masked.nSchools===(overrides.n_schools??optionFixture.n_schools),'protected row cannot recover stale option metadata');
}
check(M.analysis2026QuestionModel([{...optionFixture,n_schools:null}],oRows).length===0,'missing school base rejected');
const safeSmall=M.analysis2026QuestionModel([{...optionFixture,n_schools:4,low_sample:true}],oRows)[0].questions[0].rows[0];
check(safeSmall.lowSample===true&&safeSmall.options.length>0,'safe multi-school aggregate keeps its low sample flag');
const q22=stage2.questions.find(q=>q.questionId==='Q22');
check(q22.rows.length===3&&JSON.stringify(q22.rows.map(r=>r.rowIdx))===JSON.stringify([0,1,2]),'grid rows grouped and sorted');
check(q22.rows[0].rowLabel.includes('장기재직휴가를 실제로 사용한 사례')&&q22.rows[2].mean===4.5,'grid row label and mean');
const q26=stage2.questions.find(q=>q.questionId==='Q26');
check(q26.rows[0].measure==='multi'&&q26.rows[0].mean===null,'multi has no mean');
check(q26.rows[0].options.length===5&&q26.rows[0].options.every((o,i)=>o.rank===i+1),'top five options ordered by rank');
check(q26.rows[0].options[0].label==='예산 품의'&&q26.rows[0].options[0].share===80.6&&q26.rows[0].options[0].count===108,'top option values');
check(!q26.rows[0].options.some(o=>o.label==='중복 순위'||o.label==='순위 밖'||o.label==='점유율 초과'),'duplicate rank, rank>5 and bad share rejected');
const q19=stage2.questions.find(q=>q.questionId==='Q19').rows[0];
check(q19.measure==='time'&&q19.mean===505.3&&q19.meanLabel==='08:25'&&q19.scale===null,'time row');
check(M.analysis2026QuestionModel([],[]).length===0,'empty input yields empty stages');
check(stages.every(s=>s.questions.every(q=>q.rows.length>=1)),'every question has at least one row');
check(ui.includes('상위 5개 보기입니다(동률은 설문 보기 순서 우선)')&&ui.includes('소표본은 유효 응답 15명 미만 또는 유효 5개교 미만입니다'),'display note states tie and low-sample rules');

console.log('PASS region analysis 2026 contract: '+n+' checks');
