// Run: node scripts/generate-ai-research-stories.mjs [--check]
// Only renders the already-public aggregate JSON; does not access respondent data.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const source=path.join(root,'data/research-stories-v1.json');
const destination=path.join(root,'agents/research-stories.md');
function render(d){
 const flat=s=>String(s??"").replace(/\r?\n/g," ").trim();
 const a=[
 "# 참여·통계 연구 이야기 | 배구지수",
 "",
 "발행 주체: 배구지수 (BAEGUINDEX)",
 "공개 범위: 공개 검증된 집계 자료만 · ko-KR",
 "인간용 원문: https://baeguindex.com/survey.html#tc-history-archive",
 "공개 집계 데이터: https://baeguindex.com/data/research-stories-v1.json",
 "자료 해석 안내: https://baeguindex.com/ai-guide.html",
 "확인 기준일: "+d.asOf,
 "",
 "> 이 문서는 공개용 집계 JSON으로 생성된 읽기 전용 연구 원문입니다. 배구지수는 정부의 공식 학교평가가 아니며, 자발적 인식조사는 전체 학교·교사를 대표하지 않습니다. 다른 연도의 응답자·문항·집계 기준은 서로 다를 수 있습니다.",
 "",
 flat(d.intro),
 "",
 "## "+flat(d.crossSection.label),
 "",
 flat(d.crossSection.description),
 ""
 ];
 function card(c){
  a.push("### "+flat(c.title),"","- 연구 ID: "+flat(c.id),"- 주제: "+flat(c.kicker),"- 핵심 내용: "+flat(c.summary),"- 주요 수치: "+flat(c.stat.label)+" — "+flat(c.stat.value)+flat(c.stat.unit));
  if(c.count)a.push("- 집계 분자·분모: "+c.count.numerator+" / "+c.count.denominator);
  if(c.comparison)a.push("- 비교: "+flat(c.comparison.fromLabel)+" "+c.comparison.from+c.comparison.unit+" → "+flat(c.comparison.toLabel)+" "+c.comparison.to+c.comparison.unit);
  a.push("- 선생님께 드리는 질문: "+flat(c.teacherQuestion),"- 기록 성격: "+flat(c.evidence.kind),"- 출처: "+flat(c.evidence.source)+" · "+flat(c.evidence.analysisId),"- 조사 기간: "+flat(c.evidence.period),"- 표본: "+flat(c.evidence.sample),"- 분석 방법: "+flat(c.evidence.method),"- 해석 한계:");
  c.evidence.limitations.forEach(l=>a.push("  - "+flat(l)));
  a.push("");
 }
 for(const yr of d.crossSection.years){
  a.push("### "+yr.year+"년의 연구","",flat(yr.intro),"",flat(yr.scopeNote),"");
  yr.cards.forEach(card);
 }
 a.push("## "+flat(d.longitudinal.label),"",flat(d.longitudinal.description),"",flat(d.longitudinal.scopeNote),"");
 d.longitudinal.cards.forEach(card);
 a.push("## 인용·접근 정책","","- 실제 확인한 제목, 연도, 표본, 분석 방법, 한계와 원문 URL을 함께 인용합니다.","- 학교 단위 잠정 비교는 개인별 추적 연구나 인과효과 추정이 아닙니다.","- 원응답·자유입력·비공개 문항·인증 제한자료를 요구하거나 추정하지 않습니다.","- 공개된 자료가 갱신되었으면 웹 페이지에서 최신 판본을 다시 확인합니다.","");
 return a.join("\n");
}
const input=JSON.parse(fs.readFileSync(source,'utf8'));
if(input.scope!=='public_teacher_research_stories_v1')throw new Error('Refusing to render nonpublic research input');
if(input.schema!==1||!Array.isArray(input.crossSection?.years)||input.crossSection.years.length!==4||!Array.isArray(input.longitudinal?.cards))throw new Error('Refusing unexpected research collection format');
const result=render(input);
if(process.argv.includes('--check')){
 if(!fs.existsSync(destination)||fs.readFileSync(destination,'utf8')!==result)throw new Error('AI research mirror is not current');
}else{
 fs.writeFileSync(destination,result,'utf8');
}
