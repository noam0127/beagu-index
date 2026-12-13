// DEV-WC-01 residual school-comment audit. Research only.
import {lexicalContextCandidateCodes} from './school-worldcup-qualitative-context-v1.mjs';
import {screenNeutralThemes} from './school-worldcup-four-year-themes-v1.mjs';
// No raw text, school identifiers, row references or claims returned.
const expected=Object.freeze({
 2023:{column:"R",header:"15. 학교에 대한 추가적인 정보를 써주세요. (주관식)"},
 2024:{column:"AH",header:"15. 학교에 대한 추가적인 정보를 써주세요. (주관식)"},
 2025:{column:"BR",header:"51. 학교에 대한 추가적인 정보를 써주세요. (주관식)"},
 2026:{column:"ED",header:"Q51. 학교에 대한 추가적인 정보를 써주세요."}
});
const newTopics=Object.freeze({
 multilingual_support:/다문화|이주\s*배경|한국어\s*(?:학급|교육|지원)|외국인\s*학생/u,
 school_sports_team:/운동부|체육부|선수\s*육성|(?:축구|야구|농구|배구|수영)\s*부(?:\s|$|가|는|를|도|와)/u,
 open_class:/공개\s*수업|수업\s*공개|수업\s*참관|동료\s*장학|수업\s*나눔/u,
 construction_relocation:/그린\s*스마트|모듈러|석면|(?:학교|건물|교사동|본관|별관|화장실|교실).{0,20}(?:공사|증축|개축|이전|리모델링)|공사\s*(?:예정|중|완료)|(?:공사|증축|개축).{0,12}(?:기간|소음|불편)/u,
 staff_age_mix:/연령대|평균\s*연령|연령\s*구성|(?:젊은|나이\s*많은|나이\s*어린).{0,8}교사|교사.{0,15}(?:세대|연령)/u,
 catchment_context:/비학군지|학군지|학군|학구|통학구역|교육\s*환경|(?:원도심|신도시|주택가|농촌|어촌|공단)\s*(?:지역|학교)?/u,
 library_vacation_duty:/(?:방학|당번).{0,32}(?:도서관|도서실)|(?:도서관|도서실).{0,32}(?:방학|근무|당번|개방)/u,
 sick_leave_context:/병결|병가|병조퇴|(?:아프|아파|아픈).{0,20}(?:쉬|결근|출근|조퇴|신청)/u,
 student_response_support:/(?:전\s*교직원|교직원|교사|담임).{0,24}(?:피하는|피하|기피하|꺼리).{0,12}학생|학생.{0,28}(?:대응|지원\s*필요|돌봄|보호|교사.{0,8}(?:회피|기피))|(?:특수|통합)\s*(?:학급|교육)|정서\s*(?:행동|지원)/u,
 leadership_transition:/교[장감].{0,35}(?:바뀜|바뀔|바뀌|바뀐|교체|변경|정년|퇴임|이동|새로|전근|퇴직)|(?:신임|새로운|새로\s*온).{0,15}(?:교장|교감|관리자)|관리자.{0,24}(?:바뀜|바뀔|교체|변경|퇴임)/u,
 leadership_decision:/(?:관리자|교장|교감).{0,32}(?:일방적|결정|지시|간섭|독단|의견|권위|강요|통제|허락|요구)|(?:의견|결정|지시).{0,28}(?:관리자|교장|교감)/u,
 workload_general:/(?:업무|일거리|잡무).{0,16}(?:많|적|과중|과다|부담|몰리|분산|줄어|없)|(?:일이|일을).{0,10}(?:많|몰아|적|떠넘)|(?:업무량|업무\s*강도)/u,
 calendar_events:/체험학습|(?:행사|축제|교육\s*활동).{0,15}(?:많|적|없|준비|부담|강요|자율|축소)|(?:많은|적은)\s*행사/u,
 vacation_duty:/(?:방학).{0,35}(?:근무|당직|당번|출근|돌아가며|교사.{0,8}(?:근무|나오))|(?:근무|당직|당번).{0,15}방학/u,
 pupil_grouping:/(?:학생|아동).{0,15}(?:다수|많음|적음|적은|많은)|(?:학급|학년).{0,20}(?:편성|증설|감축|인원|분반)|복식\s*학급|과소\s*학급/u
});
const norm=v=>String(v??"").normalize("NFKC").trim().replace(/\s+/gu," ");
const briefEvaluation=/^(?:정말\s*|아주\s*|매우\s*|그냥\s*|대체로\s*)?(?:좋음|좋아요|좋습니다|괜찮음|괜찮아요|괜찮습니다|평범함|평범|보통|추천|추천합니다|별로임|별로예요|별로입니다|힘듦|힘들어요|힘듭니다|최고|최악)(?:[.!~ㅋㅎ ]+)?$/u;
const caution=Object.freeze({
 prospective:/예정|계획|앞으로|내년|희망|바랍|좋겠|개선.{0,8}필요/u,
 past:/작년|재작년|예전|과거|이전\s*학교|전임지|옛날/u,
 negativeOrAbsent:/없|않|아니|안\s*(?:하|해|되)|못|불가/u,
 uncertain:/모르|들었|들음|소문|추측|것\s*같|카더라|아마/u,
 contactLike:/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|(?:01[016789]|0\d{1,2})[- ]?\d{3,4}[- ]?\d{4}/u
});
const init=()=>Object.fromEntries(Object.keys(newTopics).map(k=>[k,0]));
function validate(input){
 const spec=expected[input?.year];
 if(!spec||input.sourceRole!=="selected_inventory_copy"||typeof input.sourceKey!=="string"||!input.sourceKey||typeof input.sheet!=="string"||!input.sheet||typeof input.modified!=="string"||!input.modified||!Number.isSafeInteger(input.lastRow)||input.lastRow<2)throw Error("invalid source");
 for(const [k,c,h] of [["timestamp","A","타임스탬프"],["comment",spec.column,spec.header]]){
  const a=input[k];
  if(!a||a.sourceKey!==input.sourceKey||a.sheet!==input.sheet||a.modified!==input.modified||a.requestedRange!==c+"1:"+c+input.lastRow||!Array.isArray(a.values)||a.values.length<1||a.values.length>input.lastRow||a.values[0]?.length!==1||a.values[0]?.[0]!==h||a.values.some(x=>!Array.isArray(x)||x.length>1))throw Error("invalid range "+k);
 }
}
export function auditResidualYear(input){
 validate(input);
 const base=input.timestamp.values,comments=input.comment.values;
 const stats={year:input.year,substantive:0,nonblank:0,nonanswer:0,legacy:0,newOnly:0,priorResidual:0,added:0,remaining:0,briefOnly:0,unresolvedOther:0,addedCaution:0,orphan:0,notReturned:0,topics:init(),cautionTopics:init(),flags:Object.fromEntries(Object.keys(caution).map(k=>[k,0]))};
 for(let i=1;i<Math.max(base.length,comments.length);i++){
  const t=norm(base[i]?.[0]),s=norm(comments[i]?.[0]);
  if(!t){if(s)stats.orphan++;continue;}
  if(i>=comments.length){stats.notReturned++;continue;}
  if(!s)continue;
  if(s.length>50000)throw Error("oversize comment");
  stats.nonblank++;
  const broad=screenNeutralThemes(s);
  if(broad.nonanswer){stats.nonanswer++;continue;}
  stats.substantive++;
  if(lexicalContextCandidateCodes(s).length){stats.legacy++;continue;}
  if(broad.codes.length){stats.newOnly++;continue;}
  stats.priorResidual++;
  const hits=Object.keys(newTopics).filter(k=>newTopics[k].test(s));
  if(!hits.length){stats.remaining++;if(briefEvaluation.test(s))stats.briefOnly++;else stats.unresolvedOther++;continue;}
  stats.added++;
  const flags=Object.keys(caution).filter(k=>caution[k].test(s));
  if(flags.length)stats.addedCaution++;
  for(const k of hits){stats.topics[k]++;if(flags.length)stats.cautionTopics[k]++;}
  for(const k of flags)stats.flags[k]++;
 }
 if(stats.legacy+stats.newOnly+stats.priorResidual!==stats.substantive||stats.priorResidual!==stats.added+stats.remaining||stats.remaining!==stats.briefOnly+stats.unresolvedOther)throw Error("count mismatch");
 return {...stats,scope:"school_experience_residual_lexical_triage_only",inductiveCodingComplete:false,verifiedSchoolIdentities:false,verifiedIncidents:false,approvedMembership:null};
}
export function summarizeResidualYears(years){
 if(!Array.isArray(years)||years.length!==4||years.map(y=>y.year).join(",")!=="2023,2024,2025,2026")throw Error("four years required");
 const sum=k=>years.reduce((a,y)=>a+y[k],0);
 const topics=init(),cautionTopics=init();
 for(const y of years)for(const k of Object.keys(topics)){topics[k]+=y.topics[k];cautionTopics[k]+=y.cautionTopics[k];}
 const substantive=sum("substantive"),legacy=sum("legacy"),newOnly=sum("newOnly"),added=sum("added"),priorResidual=sum("priorResidual"),remaining=sum("remaining");
 if(legacy+newOnly+added+remaining!==substantive||added+remaining!==priorResidual)throw Error("aggregate mismatch");
 return {years,nonblank:sum("nonblank"),nonanswer:sum("nonanswer"),substantive,legacy,newOnly,priorResidual,added,remaining,briefOnly:sum("briefOnly"),unresolvedOther:sum("unresolvedOther"),addedCaution:sum("addedCaution"),topics,cautionTopics,topicCount:Object.keys(newTopics).length,priorCoverage:substantive?(legacy+newOnly)/substantive:null,expandedCoverage:substantive?(legacy+newOnly+added)/substantive:null,verifiedIncidents:false,inductiveCodingComplete:false,approvedMembership:null};
}

// For joint 133-feature research, evaluate these 15 topics on all substantive comments, not only prior residuals.
export function screenResidualThemes(value){const s=norm(value);return Object.keys(newTopics).filter(k=>newTopics[k].test(s));}
