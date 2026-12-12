// Research-only snapshot of selected historical questionnaire entries.
// Reuse exact topic-mapped question text and choice labels from the existing historical JS catalog.
// Numeric codes are categorical labels, not an interval score or cross-year metric.
import {province,schoolTuple} from "./school-worldcup-school-identity-v1.mjs";
const specs={
  "2023": {
    "oral": {
      "q": "Q03",
      "num": 3,
      "header": "3. 조퇴시 관리자에게 구두보고를 해야하는가?",
      "labels": [
        "1점: 안하는 게 당연하다",
        "2점: 안한다",
        "3점: 적게 한다",
        "4점: 보통",
        "5점: 많이 한다",
        "6점: 하는 게 당연하다"
      ],
      "evidence": "documented_codebook"
    },
    "informal": {
      "q": "Q06",
      "num": 6,
      "header": "6. 특정 성별, 특정 나이의 교사가 맡아하는 비공식 업무가 있는가?(행사보조, 의자정리, 친목회 간부, 제설작업 등등)",
      "labels": [
        "1점: 안하는 게 당연하다",
        "2점: 안한다",
        "3점: 적게 한다",
        "4점: 보통",
        "5점: 많이 한다",
        "6점: 하는 게 당연하다"
      ],
      "evidence": "documented_codebook"
    },
    "admin": {
      "q": "Q08",
      "num": 8,
      "header": "8. CCTV관리, 예산 품의와 같은 일을 담임교사가 하는가?",
      "labels": [
        "1점: 안하는 게 당연하다",
        "2점: 안한다",
        "3점: 적게 한다",
        "4점: 보통",
        "5점: 많이 한다",
        "6점: 하는 게 당연하다"
      ],
      "evidence": "documented_codebook"
    },
    "unfair": {
      "q": "Q09",
      "num": 9,
      "header": "9. 학기초 업무분장에서 원칙없이 저연차 교사나 마음씨 좋은 교사가 고강도 업무를 맡는가?",
      "labels": [
        "1점: 안맡는 게 당연하다",
        "2점: 안맡는다",
        "3점: 조금 맡는다",
        "4점: 보통",
        "5점: 많이 맡는다",
        "6점: 맡는 게 당연하다"
      ],
      "evidence": "documented_codebook"
    },
    "rest": {
      "q": "Q11",
      "num": 11,
      "header": "11. 학교 근무 중 교사가 쉴 수 있는 곳이 있는가?",
      "labels": [
        "1점: 여러 휴식장소들이 있음",
        "2점: 학년연구실과 휴식장소가 있음",
        "3점: 학년연구실 하나 있음",
        "4점: 학년 연구실도 없음",
        "5점: 교실에서만 쉴 수 있음",
        "6점: 교실에서조차 쉴 수 없음"
      ],
      "evidence": "contemporaneous_announcement"
    },
    "documents": {
      "q": "Q13",
      "num": 13,
      "header": "13. 담임교사가 기안하는 공문의 개수를 선택 해주세요.  (★한달 평균)",
      "labels": [
        "1점: 1회미만",
        "2점: 1~2회",
        "3점: 3~4회",
        "4점: 5~6회",
        "5점: 7~8회",
        "6점: 9회 이상"
      ],
      "evidence": "contemporaneous_announcement"
    },
    "lessons": {
      "q": "Q14",
      "num": 14,
      "header": "14. 담임교사 일주일 평균시수를 선택해주세요.",
      "labels": [
        "1점: 16미만",
        "2점: 16~17",
        "3점: 18~19",
        "4점: 20~21",
        "5점: 22~23",
        "6점: 24이상"
      ],
      "evidence": "contemporaneous_announcement"
    }
  },
  "2024": {
    "oral": {
      "q": "Q02",
      "num": 2,
      "header": "2. 조퇴시 관리자에게 구두보고를 하는가?",
      "labels": [
        "1점: 안한다",
        "2점: 적게 한다(자율)",
        "3점: 한다(자율)",
        "4점: 한다(강요)",
        "5점: 많이 한다(강요)",
        "6점: 관리자에게 나의 모든 걸 보고해야한다"
      ],
      "evidence": "documented_codebook"
    },
    "informal": {
      "q": "Q06",
      "num": 6,
      "header": "6. 특정 성별, 특정 나이의 교사만이 맡아하는 비공식 업무가 있는가?(행사보조, 의자정리, 친목회 간부, 제설작업 등등)",
      "labels": [
        "1점: 없다",
        "2점: 있는데 자율적이다",
        "3점: 안하면 눈치를 준다",
        "4점: 안하면 욕먹는다",
        "5점: 관리자가 지시한다",
        "6점: 너무나도 당연해서 문제라고 생각한 적이 없다."
      ],
      "evidence": "documented_codebook"
    },
    "admin": {
      "q": "Q08",
      "num": 8,
      "header": "8. 과도한 업무가 교사에게 주어지는가? (예시-유무선네트워크 관리, 정보기기 관리 및 불용처리, 하드디스크 파기 작업, 업무 메신저 및 학교홈페이지 관리, CCTV관리, 예산 품의, 기초생활수급자 통신비지원, 물품구입, 프린터 토너 구입, 기자재(태블릿, PC) 관리)",
      "labels": [
        "1점: 안한다",
        "2점: 조금 한다",
        "3점: 많이 한다",
        "4점: 이러한 일들로 인해 수업에 지장이 간 적이 있다",
        "5점: 이러한 일들로 수업을 못한 적이 있다",
        "6점: 교사를 포함한 교직원 모두 교사가 당연히 해야하는 것이라 생각한다"
      ],
      "evidence": "documented_codebook"
    },
    "unfair": {
      "q": "Q09",
      "num": 9,
      "header": "9. 학기초 업무분장에서 원칙없이 전입교사, 저연차 교사, 마음씨 좋은 교사가 고강도 업무를 맡는가?",
      "labels": [
        "1점: 업무분장원칙이 분명하고 지켜진다",
        "2점: 업무분장원칙이 존재하지만 지켜지지 않는다",
        "3점: 업무분장원칙이 없다",
        "4점: 소수의 특정 구성원에 의해 업무분장이 정해진다",
        "5점: 업무분장에 대한 의논조차 하지 않는다",
        "6점: 학폭, 기피학년은 신규와 전입교사가 맡는 게 당연하다"
      ],
      "evidence": "documented_codebook"
    },
    "rest": {
      "q": "Q11",
      "num": 11,
      "header": "11. 학교 근무 중 교사가 쉴 수 있는 곳이 있는가?",
      "labels": [
        "1점: 학년연구실 외 여러 휴식장소들이 있다",
        "2점: 모든 학년에 학년연구실이 있다",
        "3점: 몇몇 학년만 학년연구실이 있다",
        "4점: 학년 연구실이 있으나 창고다",
        "5점: 교실에서만 쉴 수 있다",
        "6점: 교실에서조차 쉴 수 없다"
      ],
      "evidence": "documented_codebook"
    },
    "documents": {
      "q": "Q13",
      "num": 13,
      "header": "13. 담임교사가 기안하는 공문의 개수를 선택 해주세요.  (★한달 평균)",
      "labels": [
        "1점: 1회 미만",
        "2점: 1~2회",
        "3점: 3~4회",
        "4점: 5~6회",
        "5점: 7~8회",
        "6점: 9회 이상"
      ],
      "evidence": "documented_codebook"
    },
    "lessons": {
      "q": "Q14",
      "num": 14,
      "header": "14. 담임교사의 실제 일주일 평균시수를 선택해주세요.(고학년 기준)",
      "labels": [
        "1점: 16시간 미만",
        "2점: 16~17시간",
        "3점: 18~19시간",
        "4점: 20~21시간",
        "5점: 22~23시간",
        "6점: 24시간 이상"
      ],
      "evidence": "documented_codebook"
    }
  }
};

const fields=["oral","informal","admin","unfair","rest","documents","lessons"];
const regions=["경기","서울","강원","경남","광주","경북","대전","대구","부산","울산","인천","전남","전북","제주","충남","충북"];
const norm=x=>String(x??"").normalize("NFC").trim().replace(/\s+/gu," ");
const empty=x=>!norm(x);
const schoolName=x=>/초등학교$|초$/u.test(norm(x));
const header23=["소속 지역을 체크해주세요. (가나다순)","소속 학교를 입력해주세요."];
const header24=["소속 지역을 체크해주세요.",...regions.map(p=>"("+p+") 소속 지원청을 선택해 주세요"),"소속 학교를 입력해주세요."];
function decodeLegacy(year,field,header,value){
 const spec=specs[year]?.[field];
 if(!spec||norm(header)!==norm(spec.header))throw Error("UNVERIFIED_QUESTION");
 const v=norm(value);
 if(!v)return {status:"missing"};
 if(!/^[1-6]$/u.test(v))return {status:"other"};
 const i=Number(v)-1;
 return {status:"code",code:i+1,label:spec.labels[i],evidence:spec.evidence};
}
function auditLegacyProfiles({year,index,header,last,ranges}){
 const idHeaders=year===2023?header23:year===2024?header24:null;
 if(!idHeaders||!Array.isArray(header)||JSON.stringify(header.slice(0,idHeaders.length).map(norm))!==JSON.stringify(idHeaders))throw Error("UNVERIFIED_IDENTITY_HEADER");
 const offset=idHeaders.length;
 for(const k of fields)decodeLegacy(year,k,header[offset+specs[year][k].num-1],null);
 if(year===2024&&typeof index?.currentTupleStatus!=="function")throw Error("MISSING_SCHOOL_INDEX");
 if(!Number.isSafeInteger(last)||last<2||!Array.isArray(ranges))throw Error("INVALID_RANGE");
 let previous=1,returned=0,unread=0,unreturned=0,nonblankRows=0,identityHeld=0,regionNameOnlyRows=0,candidateRows=0;
 const reasons={},groups=new Map(),results={};
 for(const k of fields)results[k]={evidence:specs[year][k].evidence,codes:[0,0,0,0,0,0],missing:0,other:0,candidateValidRows:0,schoolsWithData:0,schoolsWithMultipleRows:0,unanimousSchools:0,discordantSchools:0};
 for(const span of ranges){
  const {lo,hi,rows}=span;
  if(!Number.isSafeInteger(lo)||!Number.isSafeInteger(hi)||lo<=previous||hi<lo||hi>last)throw Error("INVALID_RANGE");
  unread+=lo-previous-1;previous=hi;
  if(rows===null){unread+=hi-lo+1;continue}
  if(!Array.isArray(rows)||rows.length>hi-lo+1)throw Error("INVALID_ROWS");
  returned+=rows.length;unreturned+=hi-lo+1-rows.length;
  for(const row of rows){
   if(!Array.isArray(row)||row.length>offset+14)throw Error("INVALID_ROW");
   if(row.every(empty))continue;
   nonblankRows++;
   const codes={};
   for(const k of fields){
    const s=results[k],j=offset+specs[year][k].num-1,v=decodeLegacy(year,k,header[j],row[j]);
    if(v.status==="code"){s.codes[v.code-1]++;codes[k]=v.code}
    else s[v.status]++;
   }
   const p=province(row[0]),n=norm(row[offset-1]);let status;
   if(!p||!schoolName(n))status="invalid_region_or_school_name";
   else if(year===2023){regionNameOnlyRows++;status="no_historical_office"}
   else{
    const filled=regions.map((_,i)=>norm(row[i+1])).map((v,i)=>v?i:-1).filter(i=>i>=0);
    const o=p==="세종"&&!filled.length?"세종":filled.length===1&&regions[filled[0]]===p?norm(row[filled[0]+1]):null;
    if(!o)status="invalid_office_branch";
    else{
     status=index.currentTupleStatus(p,o,n);
     if(status==="current_candidate"){
      const key=schoolTuple(p,o,n);if(!key)throw Error("INVALID_CURRENT_CANDIDATE");
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(codes);candidateRows++;
     }
    }
   }
   if(status!=="current_candidate"){identityHeld++;reasons[status]=(reasons[status]??0)+1}
  }
 }
 unread+=last-previous;
 const support={one:0,two:0,threeToFour:0,fivePlus:0};
 for(const group of groups.values()){
  const n=group.length;support[n===1?"one":n===2?"two":n<=4?"threeToFour":"fivePlus"]++;
  for(const k of fields){
   const v=group.flatMap(row=>row[k]===undefined?[]:[row[k]]);if(!v.length)continue;
   const s=results[k];s.candidateValidRows+=v.length;s.schoolsWithData++;
   if(v.length>1){s.schoolsWithMultipleRows++;if(new Set(v).size===1)s.unanimousSchools++;else s.discordantSchools++}
  }
 }
 for(const s of Object.values(results)){s.codes=Object.freeze(s.codes);Object.freeze(s)}
 return Object.freeze({year,gridRows:last-1,returned,unread,unreturned,nonblankRows,identityHeld,regionNameOnlyRows,candidateRows,candidateSchools:groups.size,reasons:Object.freeze(reasons),support:Object.freeze(support),fields:Object.freeze(results),crossYearScore:null,approvedMembership:null,uniqueRespondentsVerified:false,approved:false});
}
export {decodeLegacy,auditLegacyProfiles};
