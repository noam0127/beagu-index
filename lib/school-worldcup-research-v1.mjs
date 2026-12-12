// Offline/private research helper. Not imported by the website or game server.
// Only lexical candidates and non-identifying audit counts. Never infer school
// incidents, current conditions, cluster membership or approved tradeoffs.
const patterns=Object.freeze({
  rat_sightings:/쥐(?:가|는|를|도|와|랑|떼|똥|배설물|사체|\s*(?:출현|나옴|나와|나오|발견|소리|문제|때문|있|없|출몰|[·,]))|생쥐|들쥐/u,
  snake_sightings:/뱀/u,
  water_leaks:/누수|물(?:이|은)?\s*(?:새[는다요서]|샘|샌다|샙니다)|비(?:가|는)?\s*(?:새[는다면요서]|샘|샌다|샙니다)|빗물.{0,15}(?:새|샘|들어|떨어)|천장.{0,15}(?:물이|누수|물방울|빗물)/u,
  pest_problems:/바퀴벌레|벌레\s*(?:가|출현|출몰|많|나오|나와)|해충/u,
  poor_heating_cooling:/냉난방|난방|에어컨|온수/u,
  head_role_imbalance:/물\s*부장|부장.{0,24}(?:업무\s*(?:편중|불균형)|책임\s*(?:회피|불균형)|기피\s*업무|일을\s*안)/u,
  head_duty_avoidance:/부장.{0,28}(?:떠넘|전가|미루|담임.{0,8}(?:맡기|시키))/u,
  management_abuse:/갑질.{0,20}(?:관리자|교장|교감)|(?:관리자|교장|교감).{0,28}(?:갑질|폭언|부당한\s*지시|인격\s*모독)/u,
  management_micromanagement:/(?:관리자|교장|교감).{0,28}(?:과도한\s*(?:간섭|통제)|사사건건|일일이\s*간섭)/u,
  retaliation_pressure:/(?:이의\s*제기|반대\s*의견|다른\s*의견|소신).{0,30}(?:불이익|보복|압박|눈치)/u,
  colleague_noncooperation:/빌런\s*(?:동료|교사)|(?:동료|교사|학년).{0,24}(?:비협조|협조하지\s*않|업무\s*회피|일을\s*안)/u,
  colleague_bullying:/(?:동료|교사|교직원).{0,28}(?:괴롭힘|따돌림|왕따|배제|험담)|(?:직장\s*내|교직원\s*간)\s*괴롭힘/u,
  admin_office_work_shifting:/(?:행정직|행정실|행정\s*직원).{0,32}(?:떠넘|전가|미루|교사.{0,12}(?:시키|맡기))/u,
  support_staff_work_shifting:/(?:공무직|교육공무직|실무사).{0,32}(?:떠넘|전가|미루|교사.{0,12}(?:시키|맡기))/u,
  student_classroom_disruption:/어려운\s*학생|문제\s*학생|학생.{0,18}(?:수업\s*방해|지도.{0,6}(?:어렵|힘들)|통제.{0,6}(?:어렵|불가))|수업\s*방해/u,
  student_separation_gap:/(?:학생|교실).{0,20}(?:분리.{0,10}(?:불가|어렵|안\s*됨|없|안\s*해))|분리\s*(?:공간|인력).{0,8}(?:부족|없)/u,
  student_safety_incidents:/(?:학생|학생지도).{0,24}(?:폭력|폭행|안전\s*사고|신체적\s*위협)/u,
  parent_complaint_response_gap:/(?:학부모\s*민원|학부모\s*갈등|악성\s*민원).{0,28}(?:혼자|개인\s*대응|방치|지원.{0,8}(?:없|부족))/u,
  after_hours_contact:/(?:퇴근\s*후|휴일|주말|야간).{0,24}(?:업무\s*연락|업무\s*지시|연락|카톡|전화)/u,
  leave_pressure:/(?:병가|연가|조퇴|휴가).{0,26}(?:눈치|압박|강요|허락|못\s*쓰|사용\s*자제)/u,
  discriminatory_duties:/(?:성별|연차|저연차|신규|전입).{0,30}(?:업무\s*차별|부당한\s*업무|기피\s*업무|업무.{0,6}(?:몰아|전가))/u,
  forced_social_participation:/(?:회식|친목회|친목|배구|체육활동).{0,24}(?:강요|강제|불참.{0,6}(?:압박|불이익))/u,
  head_support:/부장.{0,24}(?:책임지고|지원해|도와주|앞장서|업무를\s*맡아)/u,
  respectful_management:/(?:관리자|교장|교감).{0,24}(?:존중|소통|배려|경청)/u,
  safe_dissent:/(?:이의\s*제기|반대\s*의견|다른\s*의견).{0,24}(?:존중|자유롭|안전|받아들)/u,
  colleague_responsibility:/(?:동료|교사).{0,24}(?:책임감|책임\s*있게|맡은\s*일을\s*잘)/u,
  admin_office_cooperation:/(?:행정직|행정실|행정\s*직원).{0,24}(?:협조|도와주|지원|협력)/u,
  support_staff_cooperation:/(?:공무직|교육공무직|실무사).{0,24}(?:협조|도와주|지원|협력)/u,
  student_support_team:/학생.{0,24}(?:공동\s*대응|함께\s*대응|함께\s*지도|지원팀)|위기\s*학생\s*지원/u,
  student_separation_support:/학생.{0,24}(?:분리\s*지원|분리\s*가능|분리\s*공간)|분리\s*(?:지원|인력|공간)/u,
  parent_complaint_support:/(?:민원|학부모\s*갈등).{0,24}(?:공동\s*대응|함께\s*대응|대응팀|지원)/u,
  leave_respect:/(?:병가|연가|휴가).{0,24}(?:자유롭|보장|눈치\s*없이|존중)/u,
  work_life_boundary:/(?:퇴근\s*후|휴일|주말).{0,24}(?:연락\s*(?:없|안)|사생활\s*존중|업무\s*연락\s*없)/u,
  studyroom_massage_chair:/연구실.{0,30}안마\s*의자|안마\s*의자.{0,30}연구실/u,
  studyroom_ice_dispenser:/연구실.{0,30}얼음\s*정수기|얼음\s*정수기.{0,30}연구실/u,
  studyroom_coffee_machine:/연구실.{0,30}커피\s*(?:머신|기계)|커피\s*(?:머신|기계).{0,30}연구실/u,
  ample_parking:/주차.{0,24}(?:넉넉|충분|여유|부족하지\s*않|자리.{0,5}많)/u,
  individual_dual_monitor:/(?:개인별|교사마다|1인당).{0,24}듀얼\s*모니터|듀얼\s*모니터.{0,24}(?:개인별|교사마다|1인당)/u,
  usable_teacher_restroom:/교직원\s*전용\s*화장실|교사용\s*화장실/u,
  classroom_temperature_control:/교실.{0,24}(?:냉난방|냉방|난방|에어컨).{0,24}(?:직접|자율|자유|개별)\s*조절/u,
  toilet_hot_water:/화장실.{0,24}온수|온수.{0,24}화장실/u,
  optional_social_trip:/(?:친목회?|교직원).{0,25}(?:여행|워크숍|연수).{0,25}(?:자율|선택|자유|불참\s*가능)/u,
  participant_only_trip_fee:/(?:친목여행|친목회|여행).{0,30}(?:참가자|참여자|가는\s*사람).{0,12}(?:회비|비용|부담|납부)/u,
  voluntary_volleyball:/배구.{0,24}(?:자율|자유|불참\s*가능|안\s*해도|선택)/u,
  electronic_document_only:/(?:교외|대외|외부|발송).{0,24}공문.{0,30}(?:전자결재|온라인\s*결재)/u,
  leave_without_inperson_report:/조퇴.{0,30}(?:대면\s*보고|구두\s*보고|직접\s*보고).{0,10}(?:없|불필요|안\s*해|하지\s*않)|조퇴.{0,20}(?:나이스|NEIS).{0,15}(?:만|결재)/iu,
  complaint_first_response_team:/민원\s*(?:1차\s*)?대응\s*팀|학부모.{0,18}민원.{0,18}1차\s*대응/u,
  admin_facility_support:/행정실.{0,30}(?:CCTV|시설\s*관리|물품\s*관리)/iu,
  voluntary_vacation_attendance:/방학.{0,30}(?:자율\s*근무|근무\s*자율|출근\s*자율|당번\s*없)/u,
  grade_leader_handles_duties:/부장.{0,24}(?:학년|담당).{0,20}(?:직접\s*처리|직접\s*수행|책임지고)/u,
  protected_teacher_contact:/(?:개인\s*(?:휴대전화|전화번호)|교사.{0,12}전화번호).{0,18}(?:비공개|공개하지\s*않|알려주지\s*않)/u,
  studyroom_storage:/연구실.{0,26}(?:창고|짐\s*보관)|창고.{0,26}연구실/u,
  double_parking_moves:/이중\s*주차|주차.{0,24}(?:차를\s*빼|차량\s*이동)/u,
  overnight_social_trip_pressure:/(?:친목회?|교직원).{0,35}(?:2박\s*3일|1박\s*2일|숙박|제주도?|여행).{0,35}(?:강제|강요|압박|눈치|불참)|(?:2박\s*3일|1박\s*2일|숙박|제주도?).{0,35}친목회?.{0,35}(?:강요|강제|압박|눈치|불참)/u,
  nonparticipant_trip_fee:/(?:친목회?|여행|회비).{0,35}(?:불참|안\s*가|못\s*가|참여하지\s*않).{0,35}(?:회비|비용|납부|내야|부담)|(?:불참|안\s*가|못\s*가).{0,35}(?:친목회|여행|회비).{0,24}(?:납부|내야|부담|지불)/u,
  teachers_day_leave_restriction:/스승의\s*날.{0,50}조퇴.{0,20}(?:금지|제한|불가|못|안\s*됨)|스승의\s*날.{0,40}(?:조퇴\s*금지|조퇴\s*제한)/u,
  teachers_day_pizza_pressure:/스승의\s*날.{0,60}(?:교무실.{0,24}피자|피자.{0,24}교무실|피자\s*파티)/u,
  external_document_manual_review:/(?:교외|대외|외부|발송).{0,25}공문.{0,50}(?:수기|출력|인쇄|교장실).{0,35}(?:점검|검토|결재|확인|교장실)|공문.{0,40}(?:출력|수기).{0,30}교장실/u,
  inperson_leave_report:/조퇴.{0,28}(?:교장|교감|관리자).{0,22}(?:직접|대면|구두|찾아가|보고)/u,
  teacher_cctv_management:/(?:교사|담임).{0,35}CCTV.{0,16}(?:관리|담당)|CCTV.{0,16}(?:관리|담당).{0,35}(?:교사|담임)/iu,
  teacher_toner_purchase:/(?:교사|담임).{0,35}(?:프린터\s*)?토너.{0,16}(?:구매|구입|품의)|토너.{0,16}(?:구매|구입|품의).{0,35}(?:교사|담임)/u,
  compulsory_weekly_volleyball:/(?:매주|수요일|주\s*1회).{0,24}배구.{0,24}(?:강제|강요|필참|의무|전\s*교직원)|배구.{0,24}(?:매주|수요일).{0,24}(?:강요|강제|필참|의무)/u,
  vacation_duty_rotation:/방학.{0,28}(?:교사\s*당번|근무조|당번\s*근무|교사.{0,8}당직)/u,
  central_cooling_restriction:/(?:중앙\s*냉방|중앙\s*냉난방|중앙\s*제어).{0,30}(?:제한|통제|못|안\s*됨|조절.{0,8}어려)/u,
  no_toilet_hot_water:/화장실.{0,24}온수.{0,15}(?:없|안\s*나|불가|차단)/u,
  concentrated_school_events:/(?:운동회|학예회|수학여행|학교행사).{0,50}(?:한꺼번에|같은\s*달|한\s*달에|집중|겹치)/u,
  late_parent_contact:/학부모.{0,45}(?:야간|밤늦|늦은\s*밤|퇴근\s*후).{0,35}(?:개인\s*전화|휴대전화|전화|카톡|연락)/u,
  student_guidance_alone:/(?:학생\s*지도|학생지도|수업\s*방해|문제\s*학생|어려운\s*학생).{0,40}(?:담임|교사).{0,16}(?:혼자|홀로|단독)|담임.{0,20}(?:혼자|홀로).{0,30}(?:학생\s*지도|학생지도|수업\s*방해)/u,
  senior_personal_navigation_request:/(?:선배\s*(?:교사)?|고연차\s*(?:교사)?).{0,55}(?:내비게이션|네비게이션|내비|네비).{0,25}(?:업데이트|갱신|설치|부탁|요청)|(?:내비게이션|네비게이션|내비|네비).{0,25}(?:업데이트|갱신).{0,30}(?:선배|고연차).{0,20}(?:부탁|요청|시켜|시키)/u,
  junior_unwanted_informal_speech:/(?:후배\s*(?:교사)?|저연차\s*(?:교사)?|신규\s*(?:교사)?).{0,35}(?:반말|말을\s*놓|말\s*놓)|반말.{0,25}(?:후배|저연차|신규)/u
});
const roleReviewCodes=new Set(["head_role_imbalance","head_duty_avoidance","management_abuse","management_micromanagement","retaliation_pressure","colleague_noncooperation","colleague_bullying","admin_office_work_shifting","support_staff_work_shifting","student_classroom_disruption","student_separation_gap","student_safety_incidents","parent_complaint_response_gap","after_hours_contact","leave_pressure","discriminatory_duties","forced_social_participation","head_support","respectful_management","safe_dissent","colleague_responsibility","admin_office_cooperation","support_staff_cooperation","student_support_team","student_separation_support","parent_complaint_support","leave_respect","work_life_boundary","studyroom_massage_chair","studyroom_ice_dispenser","studyroom_coffee_machine","ample_parking","individual_dual_monitor","usable_teacher_restroom","classroom_temperature_control","toilet_hot_water","optional_social_trip","participant_only_trip_fee","voluntary_volleyball","electronic_document_only","leave_without_inperson_report","complaint_first_response_team","admin_facility_support","voluntary_vacation_attendance","grade_leader_handles_duties","protected_teacher_contact","studyroom_storage","double_parking_moves","overnight_social_trip_pressure","nonparticipant_trip_fee","teachers_day_leave_restriction","teachers_day_pizza_pressure","external_document_manual_review","inperson_leave_report","teacher_cctv_management","teacher_toner_purchase","compulsory_weekly_volleyball","vacation_duty_rotation","central_cooling_restriction","no_toilet_hot_water","concentrated_school_events","late_parent_contact","student_guidance_alone","senior_personal_navigation_request","junior_unwanted_informal_speech"]);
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
  // Keywords (including slang) never establish a behavior or a safe type-level summary.
  if(roleReviewCodes.has(row.code)&&(row.behaviorEvidenceVerified!==true||row.nonIdentifyingSummaryVerified!==true))return "unresolved";
  // Voluntary personal help and mutually agreed informal speech are not negative evidence.
  if((row.code==="senior_personal_navigation_request"||row.code==="junior_unwanted_informal_speech")&&row.unwantedBoundaryVerified!==true)return "unresolved";
  if(row?.temporalStatus==="past_resolved")return "historical_only";
  if(row?.temporalStatus!=="current_verified")return "time_uncertain";
  return "reviewed_candidate";
}

// Lexical candidates only; never reviewed evidence or a public label.
function lexicalCandidateCodes(value){
  const s=norm(value);
  return s&&!nonresponse.test(s)?Object.keys(patterns).filter(k=>patterns[k].test(s)):[];
}
export { assertQualitativeHeader, scanQualitativeRanges, reviewedEventStatus, lexicalCandidateCodes };
