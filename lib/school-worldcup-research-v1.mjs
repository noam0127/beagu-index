// Offline/private research helper. Not imported by the website or game server.
// Only lexical candidates and non-identifying audit counts. Never infer school
// incidents, current conditions, cluster membership or approved tradeoffs.
const patterns=Object.freeze({
  rat_sightings:/쥐(?:가|는|를|도|와|랑|떼|똥|배설물|사체|\s*(?:출현|나옴|나와|나오|발견|소리|문제|때문|있|없|출몰|[·,]))|생쥐|들쥐/u,
  snake_sightings:/뱀/u,
  water_leaks:/누수|물(?:이|은)?\s*(?:새[는다요서]|샘|샌다|샙니다)|비(?:가|는)?\s*(?:새[는다면요서]|샘|샌다|샙니다)|빗물.{0,15}(?:새|샘|들어|떨어)|천장.{0,15}(?:물이|누수|물방울|빗물)/u,
  pest_problems:/바퀴벌레|벌레\s*(?:가|출현|출몰|많|나오|나와)|해충/u,
  poor_heating_cooling:/냉난방|난방|에어컨|온수/u
});
const nonresponse=/^(?:없(?:음|습니다|어요|다)?|해당\s*없음|모름|무응답|없다|없습니다[.!]?|[-. ]+|x|n\/a)$/iu;
const questionHeaders=Object.freeze({
  2023:"15. 학교에 대한 추가적인 정보를 써주세요. (주관식)",
  2024:"15. 학교에 대한 추가적인 정보를 써주세요. (주관식)",
  2025:"51. 학교에 대한 추가적인 정보를 써주세요. (주관식)",
  2026:"Q51. 학교에 대한 추가적인 정보를 써주세요."
});
const norm=x=>String(x??"").normalize("NFKC").trim().replace(/\s+/gu," ");
function assertQualitativeHeader(year,header){
  if(!Object.hasOwn(questionHeaders,year)||norm(header)!==questionHeaders[year])throw Error("UNVERIFIED_QUALITATIVE_HEADER");
}
function scanQualitativeRanges({year,header,first,last,ranges}){
  assertQualitativeHeader(year,header);
  if(!Number.isSafeInteger(first)||first<2||!Number.isSafeInteger(last)||last<first||!Array.isArray(ranges))throw Error("INVALID_AUDIT_RANGE");
  let prev=first-1,requested=0,returned=0,blank=0,unreturned=0,unread=0,nonblank=0,nonanswers=0;
  const signals=Object.fromEntries(Object.keys(patterns).map(k=>[k,0]));
  const gaps=[];
  for(const span of ranges){
    const {lo,hi,rows}=span;
    if(!Number.isSafeInteger(lo)||!Number.isSafeInteger(hi)||lo<=prev||lo<first||hi<lo||hi>last)throw Error("INVALID_AUDIT_RANGE");
    if(lo>prev+1){gaps.push([prev+1,lo-1]);unread+=lo-prev-1}
    prev=hi;
    const n=hi-lo+1;requested+=n;
    // Null means inaccessible, not zero comments. An empty returned values
    // array is not proof of a fully blank source range either.
    if(rows===null){gaps.push([lo,hi]);unread+=n;continue}
    if(!Array.isArray(rows)||rows.length>n)throw Error("INVALID_AUDIT_ROWS");
    returned+=rows.length;unreturned+=n-rows.length;
    for(const row of rows){
      if(!Array.isArray(row)||row.length>1)throw Error("INVALID_AUDIT_ROWS");
      const s=norm(row[0]);if(!s){blank++;continue}
      nonblank++;
      if(nonresponse.test(s)){nonanswers++;continue}
      for(const [code,re] of Object.entries(patterns))if(re.test(s))signals[code]++;
    }
  }
  if(prev<last){gaps.push([prev+1,last]);unread+=last-prev}
  return Object.freeze({year,gridRows:last-first+1,requestedRows:requested,returnedRows:returned,explicitBlankRows:blank,unreturnedRows:unreturned,unreadRows:unread,nonblankComments:nonblank,nonanswers,lexicalCandidates:Object.freeze(signals),unreadRanges:Object.freeze(gaps.map(x=>Object.freeze(x))),status:"needs_context_review",approvedTradeoffs:null});
}
// Research-only decision guard: reviewers must resolve records and evidence
// before any event coding. It does not confer catalog/publication authority.
function reviewedEventStatus(row){
  if(row?.withdrawn===true)return "excluded";
  if(row?.correctionsResolved!==true||row?.schoolLinkVerified!==true||row?.duplicateResolved!==true)return "unresolved";
  if(row?.context==="negated"||row?.context==="hypothetical"||row?.context==="unrelated")return "excluded";
  if(row?.context!=="observed"||!Object.hasOwn(patterns,row?.code)||row?.independentReviewAgreed!==true)return "unresolved";
  if(row?.temporalStatus==="past_resolved")return "historical_only";
  if(row?.temporalStatus!=="current_verified")return "time_uncertain";
  return "reviewed_candidate";
}
export { assertQualitativeHeader, scanQualitativeRanges, reviewedEventStatus };
