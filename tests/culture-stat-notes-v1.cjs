// Run: node tests/culture-stat-notes-v1.cjs
const assert=require('node:assert/strict'),fs=require('node:fs');
const code=fs.readFileSync('js/beagu-culture-magazine-v1.js','utf8');
new Function(code);
const start=code.indexOf('const STAT_GLOSSARY='),end=code.indexOf('function updateDetailMetrics',start);
assert.ok(start>=0&&end>start);
const {statNotePlan,statisticsNotes}=new Function(code.slice(start,end)+'\nreturn {statNotePlan,statisticsNotes}')();
const cases=[
  [
    "누적 오즈비 2.1664 및 오즈비 1.9505. 8.44%포인트, 95% 구간과 q=.03",
    [
      "누적 오즈비·오즈비",
      "퍼센트포인트(%p)",
      "95% 구간·신뢰구간",
      "다중비교·q값"
    ]
  ],
  [
    "학교쌍 323개, 학교마다 같은 비중. 다중비교 q=.0314",
    [
      "학교쌍·학교 묶음",
      "동일가중",
      "다중비교·q값"
    ]
  ],
  [
    "위계선형모형, 정적으로 관련, 유의하지 않았다. 매개 경로와 조절효과",
    [
      "위계선형모형",
      "정적·부적 관계",
      "통계적 유의성",
      "매개효과·직접/간접 경로",
      "조절효과"
    ]
  ],
  [
    "표본수와 표본, 메타분석 및 회귀계수, 인과효과",
    [
      "표본·표본수",
      "메타분석",
      "회귀모형·회귀계수·경로모형",
      "인과관계·인과효과"
    ]
  ],
  [
    "긍정적으로 바라봅니다. 부정적으로 생각합니다. <script>alert(1)</script>",
    []
  ]
];
for(const [input,expected] of cases){const seen=new Map(),parts=statNotePlan(input,seen);
 assert.equal(parts.map(p=>p.text).join(''),input);
 assert.deepEqual([...seen.values()].map(x=>x.label),expected);
 assert.deepEqual([...seen.values()].map(x=>x.number),expected.map((_,i)=>i+1));}
const seen=new Map();statNotePlan('오즈비',seen);
assert.ok(!statNotePlan('오즈비는 다시 나옵니다.',seen).some(p=>p.entry));
assert.equal(statisticsNotes([], '## 통계용어 주석\n이미 작성한 풀이'),null);
assert.equal(statisticsNotes([], '일반 문장'),null);
assert.ok(code.includes('statisticsNotes([body,source.lastElementChild],doc.body)'));
assert.ok(code.includes('statisticsNotes([body,sources.lastElementChild],doc.body)'));
console.log('Statistical glossary: original text, first occurrence, numbered order, authored-note skip passed; not browser integration.');


/* Combined reader search and glossary regression. No production calls. */
const qStart=code.indexOf('const normalizeQuery='),qEnd=code.indexOf('const detail=',qStart);
assert.ok(qStart>=0&&qEnd>qStart);
const {matchesQuery}=new Function(code.slice(qStart,qEnd)+'\nreturn {matchesQuery}')();
const fixture={title:'학교 문화와 오즈비',publisher:'OECD',teaser:'교사 협력',posted_at:'2026-12-11',type:'연구'};
assert.equal(matchesQuery(fixture,'  ＯＥＣＤ  '),true);
assert.equal(matchesQuery(fixture,'오즈비'),true);
assert.equal(matchesQuery(fixture,'교사 협력'),true);
assert.equal(matchesQuery(fixture,'2026-12-11'),true);
assert.equal(matchesQuery(fixture,''),true);
assert.equal(matchesQuery(fixture,'없는 검색어'),false);
assert.ok(code.includes('const statNotes=statisticsNotes([body,sources.lastElementChild],doc.body)'));
assert.ok(code.includes("a.prepend(back)"));
assert.ok(code.includes("검색과 정렬은 현재 페이지에 적용됩니다."));
console.log('Combined reader query and glossary contract passed; not real-browser integration.');
