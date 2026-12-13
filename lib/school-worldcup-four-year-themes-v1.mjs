// Research-only topic triage. Output is aggregate counts; no text or identities.
import {auditAllYears} from './school-worldcup-four-year-inventory-v1.mjs';
import {lexicalContextCandidateCodes} from './school-worldcup-qualitative-context-v1.mjs';
const topics=Object.freeze({
 head_selection:/부장.{0,24}(?:선정|선출|임명|지원|희망|공모|순번|보직)|(?:보직|부장).{0,20}(?:가산점|승진)/u,
 grade_assignment:/학년.{0,20}(?:배정|선택|희망|선정|기피|업무\s*분장)|학년\s*정하기/u,
 staff_transfer:/전보|전입|전출|내신|전근|교사\s*이동/u,
 work_allocation:/업무\s*분장|업무\s*배정|업무\s*전담|전담\s*업무/u,
 administration_payments:/행정실.{0,35}(?:결제|결재|카드|구매|품의|물품)|(?:결제|구매|품의|물품).{0,35}행정실/u,
 resource_budget:/교육\s*활동비|학습\s*준비물\s*비|학급\s*운영비|교사\s*지원비|연수비|예산/u,
 timetable:/시간표|시수|수업\s*시간|전담\s*수업|보결|수업\s*교체/u,
 meeting:/회의|협의회|협의\s*시간|부장\s*회의/u,
 manager_transition:/교[장감].{0,25}(?:바뀌|교체|변경|새로|전근|퇴직)|(?:새로|새로운|신임).{0,15}교[장감]/u,
 approval_process:/결재|구두\s*보고|대면\s*보고|보고\s*절차/u,
 school_events:/운동회|체육대회|학예회|수학여행|현장\s*체험|수련회|학교\s*행사|아침조회/u,
 staff_social:/친목회|회식|워크숍|교직원\s*여행|배구|교직원\s*체육/u,
 leave_workhours:/연가|병가|조퇴|휴가|출근|퇴근|복무|방학\s*근무/u,
 parent_relations:/학부모|민원|상담\s*주간|학부모회/u,
 student_guidance:/생활\s*지도|학생\s*지도|교권|문제\s*학생|학생\s*분리|학급\s*운영/u,
 staffing:/교원\s*수|교사\s*수|학생\s*수|학급\s*수|과밀|소규모|대규모|기간제|신규\s*교사|저연차|고연차/u,
 staff_relations:/동료|교직원\s*관계|교사\s*관계|분위기|갈등|협력|존중/u,
 teaching_autonomy:/수업\s*자율|학급\s*운영|교육\s*과정|평가\s*방식|교사\s*자율|전문성/u,
 facilities:/교실|연구실|휴게실|화장실|시설|냉난방|에어컨|온수|정수기|주차/u,
 ict_devices:/컴퓨터|노트북|모니터|프린터|토너|태블릿|와이파이|CCTV|정보\s*기기|인터넷/iu,
 school_food:/급식|간식|다과|커피|식당/u,
 work_support:/행정실|행정직|공무직|실무사|늘봄|업무\s*전담팀|민원\s*대응팀/u,
 geography:/교통|통근|출퇴근|거리|지역|도서\s*벽지|농어촌/u,
 teacher_development:/연수|전문적\s*학습\s*공동체|수업\s*공개|연구학교|혁신학교|IB\s*학교/iu,
 fairness_rights:/공정|불공정|갑질|부당|차별|성별|연차|이의\s*제기/u
});
const feedbackTopics=Object.freeze({
 question_design:/문항|질문|선택지|척도|설문|응답\s*항목|주관식/u,
 site_access:/웹사이트|사이트|접속|로그인|인증|참여\s*코드|비밀번호|레벨/u,
 data_quality:/오류|정확|검증|허위|수정|삭제|최신|업데이트|신뢰/u,
 search_comparison:/검색|비교|정렬|필터|지역별|학교별|조회/u,
 display_readability:/화면|가독성|글자|표시|디자인|보기\s*편|모바일/u
});
const norm=v=>String(v??"").normalize("NFKC").trim().replace(/\s+/gu," ");
const nonanswer=/^(?:없(?:음|습니다|어요|다)?|해당\s*없음|모름|무응답|[-. ]+|x|n\/a)[.!]?$/iu;
const countMap=o=>Object.fromEntries(Object.keys(o).map(k=>[k,0]));
function scanField(cfg,input,f){
 const result={year:cfg.year,field:f.id,role:f.role,nonblank:0,nonanswers:0,substantive:0,legacy:0,broad:0,newOnly:0,neither:0,feedbackCount:0,topics:countMap(topics),additionalTopics:countMap(topics),feedbackTopics:countMap(feedbackTopics)};
 const rows=input.fields[f.id].values,base=input.fields.base.values;
 for(let j=1;j<rows.length;j++){
  if(!norm(base[j]?.[0]))continue;
  const s=norm(rows[j]?.[0]);if(!s)continue;
  if(s.length>50000)throw Error("oversize comment");
  result.nonblank++;
  if(nonanswer.test(s)){result.nonanswers++;continue;}
  result.substantive++;
  const old=lexicalContextCandidateCodes(s),hits=Object.keys(topics).filter(k=>topics[k].test(s));
  if(old.length)result.legacy++;
  if(hits.length)result.broad++;
  if(!old.length&&hits.length)result.newOnly++;
  if(!old.length&&!hits.length)result.neither++;
  for(const k of hits){result.topics[k]++;if(!old.length)result.additionalTopics[k]++;}
  if(f.role==="survey_feedback"){const hits=Object.keys(feedbackTopics).filter(k=>feedbackTopics[k].test(s));if(hits.length)result.feedbackCount++;for(const k of hits)result.feedbackTopics[k]++;}
 }
 return result;
}
function aggregate(role,rows){
 const total={role,nonblank:0,nonanswers:0,substantive:0,legacy:0,broad:0,newOnly:0,neither:0,feedbackCount:0,topics:countMap(topics),additionalTopics:countMap(topics),feedbackTopics:countMap(feedbackTopics)};
 for(const row of rows){if(row.role!==role)continue;for(const k of ["nonblank","nonanswers","substantive","legacy","broad","newOnly","neither","feedbackCount"])total[k]+=row[k];for(const key of ["topics","additionalTopics","feedbackTopics"])for(const k of Object.keys(total[key]))total[key][k]+=row[key][k];}
 total.legacyOrBroad=total.legacy+total.newOnly;
 if(total.legacyOrBroad+total.neither!==total.substantive||total.nonanswers+total.substantive!==total.nonblank)throw Error("count mismatch");
 total.legacyCoverage=total.substantive?total.legacy/total.substantive:null;
 total.combinedCoverage=total.substantive?total.legacyOrBroad/total.substantive:null;
 return total;
}
export function auditFourYearThemes(configs,inputs){
 const inv=auditAllYears(configs,inputs);
 const fields=configs.flatMap((cfg,i)=>cfg.text.map(f=>scanField(cfg,inputs[i],f)));
 for(const row of fields){const expected=inv.years.find(y=>y.year===row.year)?.freeText[row.field]?.nonblankOnTimestamp;if(row.nonblank!==expected)throw Error("inventory mismatch");}
 const roles=["school_experience","school_improvement","survey_feedback"].map(role=>aggregate(role,fields));
 if(roles.reduce((a,b)=>a+b.nonblank,0)!==inv.nonblankTextCells)throw Error("cell total mismatch");
 return {timestampRows:inv.timestampRows,nonblankTextCells:inv.nonblankTextCells,topicCount:Object.keys(topics).length,feedbackTopicCount:Object.keys(feedbackTopics).length,fields,roles,scope:"lexical_triage_only",inductiveCodingComplete:false,independentReview:false,verifiedIncidents:false,verifiedSchoolIdentities:false,approvedMembership:null};
}

// Research-only shared screening: preserves the exact prior denominator and 25 topics.
export function screenNeutralThemes(value){const s=norm(value);return {blank:!s,nonanswer:!!s&&nonanswer.test(s),codes:s&&!nonanswer.test(s)?Object.keys(topics).filter(k=>topics[k].test(s)):[]};}
