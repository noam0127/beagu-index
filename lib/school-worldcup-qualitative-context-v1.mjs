// Offline lexical context triage. Caution flags are not semantic findings.
// Do not return original text, row references, school identities or approved cards.
import {assertQualitativeHeader,lexicalCandidateCodes} from "./school-worldcup-research-v1.mjs";
import {tradeoffVocabulary} from "./school-worldcup-tradeoffs-v1.mjs";
const extra=Object.freeze({
 teacher_autonomy:/교사.{0,24}(?:자율성|전문성.{0,8}존중)|(?:수업|학급\s*운영).{0,24}(?:자율|자유롭게)/u,
 collegial_support:/(?:동료|교사|학년).{0,24}(?:서로\s*돕|협력|지지|도와주|챙겨주)/u,
 fair_work:/업무\s*분장.{0,24}(?:공정|공평|합리|원칙.{0,8}지켜)/u,
 low_admin:/(?:행정\s*업무|공문|기안).{0,24}(?:적[다은음]|거의\s*없|부담.{0,8}(?:적|없))/u,
 small_classes:/(?:학급당|반당|한\s*반에|학급\s*학생\s*수).{0,18}(?:적[다은음]|소인수|\d+\s*명\s*(?:이하|미만))/u,
 parent_support:/학부모.{0,24}(?:협조|협력|응원|지지|이해해)/u,
 rights_support:/교권.{0,24}(?:보호|지원|대응|보장)/u,
 comfortable_facilities:/(?:학교\s*시설|교실|건물).{0,24}(?:쾌적|깨끗|깔끔|신축)/u,
 good_equipment:/(?:교육\s*기자재|학습\s*기자재|수업\s*물품).{0,24}(?:충분|넉넉|잘\s*갖춰)/u,
 convenient_commute:/(?:출퇴근|통근).{0,24}(?:편리|가깝|짧|편함|수월)/u,
 predictable_hours:/(?:근무\s*시간|출퇴근\s*시간|퇴근\s*시간).{0,24}(?:일정|예측|정해진|지켜)/u,
 rest_space:/(?:휴게실|휴식\s*공간|연구실).{0,24}(?:충분|넉넉|여러|쉴\s*수)/u,
 aging_facilities:/(?:시설|건물|교실|화장실).{0,24}(?:노후|낡|오래됐|오래된)/u,
 heavy_admin:/(?:행정\s*업무|공문|기안).{0,24}(?:과다|과중|너무\s*많|많[다은음아]|부담)/u,
 heavy_parent_complaints:/(?:학부모\s*민원|악성\s*민원).{0,24}(?:많|심하|과다|부담|힘들)/u,
 large_classes:/(?:학급당|반당|한\s*반에|학급\s*학생\s*수).{0,18}(?:많[다은음아]|과밀|\d+\s*명\s*(?:이상|초과))|과밀\s*학급/u,
 long_commute:/(?:출퇴근|통근).{0,24}(?:멀|길|오래\s*걸|힘들)/u,
 poor_rights_support:/교권.{0,24}(?:방치|보호.{0,8}(?:부족|없)|지원.{0,8}(?:부족|없))/u,
 heavy_student_guidance:/(?:생활\s*지도|학생\s*지도).{0,24}(?:과중|부담|힘들|어렵)/u,
 unfair_work:/업무\s*분장.{0,24}(?:불공정|불합리|편중|원칙.{0,8}(?:없|안\s*지켜))/u,
 poor_rest_space:/(?:휴게실|휴식\s*공간|연구실).{0,24}(?:부족|없|좁|쉴\s*수\s*없)/u,
 limited_equipment:/(?:교육\s*기자재|학습\s*기자재|수업\s*물품).{0,24}(?:부족|없|낡|고장)/u,
 staff_conflict:/(?:교직원|교사|동료).{0,24}(?:갈등|불화|분열|편\s*가르)/u
});
const flags=Object.freeze({
 desired:/희망|바람|바랍|좋겠|좋을\s*것|개선.{0,8}(?:필요|해\s*주)|있었으면|없었으면|해\s*주었으면|하면\s*좋/u,
 negation:/없|않|아니|안\s*(?:하|해|나|되|받)|불가|못\s*(?:하|해|쓰|받|쓰|나)|무관/u,
 past:/작년|재작년|예전|과거|이전\s*학교|전\s*학교|전임지|이전\s*근무지|옛날|지금은\s*다르/u,
 conditional:/만약|가정하|가정해|라면|다면|일\s*경우|할\s*경우/u,
 uncertainty:/잘\s*모르|모르겠|들었|들음|소문|카더라|추측|같다고|것\s*같/u,
 contactLike:/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|(?:01[016789]|0\d{1,2})[- ]?\d{3,4}[- ]?\d{4}/u
});
const all=Object.freeze(Object.values(tradeoffVocabulary).flatMap(x=>Object.keys(x)));
const allSet=new Set(all),nonanswer=/^(?:없(?:음|습니다|어요|다)?|해당\s*없음|모름|무응답|[-. ]+|x|n\/a)[.!]?$/iu;
const norm=x=>String(x??"").normalize("NFKC").trim().replace(/\s+/gu," ");
function validateHeader(year,kind,header){
 if(kind==="additional"){assertQualitativeHeader(year,header);return}
 if(kind!=="improvement"||year!==2026||norm(header)!=="현재 근무하고 계신 학교에서 개선되었으면 하는 점을 알려주세요.")throw Error("UNVERIFIED_CONTEXT_HEADER");
}
function candidates(s){
 const result=new Set(lexicalCandidateCodes(s));
 for(const [code,re] of Object.entries(extra))if(re.test(s))result.add(code);
 if([...result].some(x=>!allSet.has(x)))throw Error("UNKNOWN_CANDIDATE");
 return result;
}
function scanContext({year,kind,header,first,last,ranges}){
 validateHeader(year,kind,header);
 if(!Number.isSafeInteger(first)||first<2||!Number.isSafeInteger(last)||last<first||!Array.isArray(ranges))throw Error("INVALID_RANGE");
 const keys=Object.keys(flags),counts=Object.fromEntries(all.map(code=>[code,{matched:0,caution:0,unflagged:0,...Object.fromEntries(keys.map(k=>[k,0]))}]));
 let prior=first-1,returned=0,unread=0,unreturned=0,blank=0,nonanswers=0,comments=0,matchedComments=0,matchedCodes=0,cautionComments=0;
 for(const {lo,hi,rows} of ranges){
  if(!Number.isSafeInteger(lo)||!Number.isSafeInteger(hi)||lo<=prior||lo<first||hi<lo||hi>last)throw Error("INVALID_RANGE");
  unread+=lo-prior-1;prior=hi;
  if(rows===null){unread+=hi-lo+1;continue}
  if(!Array.isArray(rows)||rows.length>hi-lo+1)throw Error("INVALID_ROWS");
  returned+=rows.length;unreturned+=hi-lo+1-rows.length;
  for(const row of rows){
   if(!Array.isArray(row)||row.length>1)throw Error("INVALID_ROW");
   const raw=String(row[0]??"");if(raw.length>50000)throw Error("OVERSIZE_COMMENT");
   const full=norm(raw);if(!full){blank++;continue}if(nonanswer.test(full)){nonanswers++;continue}
   comments++;
   const clauseHits=new Map();
   // Full-comment search preserves cross-clause lexical hits; full-comment flags
   // deliberately over-flag ambiguous context rather than infer polarity.
   for(const code of candidates(full))clauseHits.set(code,new Set());
   for(const rawClause of raw.split(/[\n\r.!?。！？;；]+/u)){
    const clause=norm(rawClause);if(!clause)continue;
    for(const code of candidates(clause)){if(!clauseHits.has(code))clauseHits.set(code,new Set());for(const k of keys)if(flags[k].test(clause))clauseHits.get(code).add(k)}
   }
   if(!clauseHits.size)continue;
   matchedComments++;matchedCodes+=clauseHits.size;
   const globalFlags=keys.filter(k=>flags[k].test(full));let rowCaution=false;
   for(const [code,set] of clauseHits){const a=counts[code];a.matched++;
    for(const k of globalFlags)set.add(k);
    for(const k of set)a[k]++;
    // An improvement prompt is a separate elicitation frame, even without keywords.
    if(set.size||kind==="improvement"){a.caution++;rowCaution=true}else a.unflagged++;
   }
   if(rowCaution)cautionComments++;
  }
 }
 unread+=last-prior;
 return Object.freeze({year,kind,gridRows:last-first+1,returned,unread,unreturned,blank,nonanswers,comments,matchedComments,matchedCodes,cautionComments,codeCounts:Object.freeze(Object.fromEntries(Object.entries(counts).map(([k,v])=>[k,Object.freeze(v)]))),lexicalCoverage:all.length,independentReview:false,uniqueRespondentsVerified:false,approvedTradeoffs:null,approvedMembership:null,status:"review_queue_only"});
}
export {scanContext};

// Neutral lexical candidates for the research-only multi-year theme audit.
// These codes are search matches, never evidence or approved traits.
export function lexicalContextCandidateCodes(value){const s=norm(value);return s&&!nonanswer.test(s)?[...candidates(s)]:[];}
