import {catalog as questionnaire2026} from './questionnaire-2026.mjs';
const historical={"2023":{"Q01":["1점: 안하는 게 당연하다","2점: 안한다","3점: 적게 한다","4점: 보통","5점: 많이 한다","6점: 하는 게 당연하다"],"Q02":["1점: 안하는 게 당연하다","2점: 안한다","3점: 적게 한다","4점: 보통","5점: 많이 한다","6점: 하는 게 당연하다"],"Q03":["1점: 안하는 게 당연하다","2점: 안한다","3점: 적게 한다","4점: 보통","5점: 많이 한다","6점: 하는 게 당연하다"],"Q04":["1점: 안하는 게 당연하다","2점: 안한다","3점: 적게 한다","4점: 보통","5점: 많이 한다","6점: 하는 게 당연하다"],"Q05":["1점: 안내는 게 당연하다","2점: 안낸다","3점: 적게 낸다","4점: 보통","5점: 많이 낸다","6점: 내는 게 당연하다"],"Q06":["1점: 안하는 게 당연하다","2점: 안한다","3점: 적게 한다","4점: 보통","5점: 많이 한다","6점: 하는 게 당연하다"],"Q07":["1점: 안하는 게 당연하다","2점: 안한다","3점: 적게 한다","4점: 보통이다","5점: 많이 한다","6점: 하는 게 당연하다"],"Q08":["1점: 안하는 게 당연하다","2점: 안한다","3점: 적게 한다","4점: 보통","5점: 많이 한다","6점: 하는 게 당연하다"],"Q09":["1점: 안맡는 게 당연하다","2점: 안맡는다","3점: 조금 맡는다","4점: 보통","5점: 많이 맡는다","6점: 맡는 게 당연하다"],"Q10":["1점: 없는 게 당연하다","2점: 없다","3점: 조금 있다","4점: 보통","5점: 많이 있다","6점: 많이 있는게 당연하다"],"Q11":["1점: 여러 휴식장소들이 있음","2점: 학년연구실과 휴식장소가 있음","3점: 학년연구실 하나 있음","4점: 학년 연구실도 없음","5점: 교실에서만 쉴 수 있음","6점: 교실에서조차 쉴 수 없음"],"Q12":["1점: 없는게 당연하다","2점: 매우 적게 있다.","3점: 있다.","4점: 보통","5점: 많다.","6점: 매우 많은 게 당연하다."],"Q13":["1점: 1회미만","2점: 1~2회","3점: 3~4회","4점: 5~6회","5점: 7~8회","6점: 9회 이상"],"Q14":["1점: 16미만","2점: 16~17","3점: 18~19","4점: 20~21","5점: 22~23","6점: 24이상"]},"2024":{"Q10":["1점: 교권침해가 없다","2점: 교권침해가 있지만 병가를 낸 교사가 없다","3점: 곧 생길 것 같다","4점: 1~2명 있다","5점: 3명 이상 있다","6점: 많은 교사가 병가를 준비중이거나 내년에 다른 학교로 전보를 쓸 것 같다"],"Q11":["1점: 학년연구실 외 여러 휴식장소들이 있다","2점: 모든 학년에 학년연구실이 있다","3점: 몇몇 학년만 학년연구실이 있다","4점: 학년 연구실이 있으나 창고다","5점: 교실에서만 쉴 수 있다","6점: 교실에서조차 쉴 수 없다"],"Q12":["1점: 분리 장소가 여러 곳이며 실제 분리된다","2점: 단 한 곳뿐이며 실제 분리된다","3점","4점: 장소는 있으나 실제 분리되지 않는다","5점: 분리 장소가 없다","6점: 어떤 일이 있어도 담임이 홀로 담당한다"],"Q13":["1점: 1회 미만","2점: 1~2회","3점: 3~4회","4점: 5~6회","5점: 7~8회","6점: 9회 이상"],"Q14":["1점: 16시간 미만","2점: 16~17시간","3점: 18~19시간","4점: 20~21시간","5점: 22~23시간","6점: 24시간 이상"],"Q01":["1점: 안한다","2점: 적게 한다(자율)","3점: 한다(자율)","4점: 한다(강요)","5점: 많이 한다(강요)","6점: 미쳤다"],"Q02":["1점: 안한다","2점: 적게 한다(자율)","3점: 한다(자율)","4점: 한다(강요)","5점: 많이 한다(강요)","6점: 관리자에게 나의 모든 걸 보고해야한다"],"Q04":["1점: 안한다","2점: 적게 한다(자율)","3점: 한다(자율)","4점: 한다(강요)","5점: 많이 한다(강요)","6점: 1박2일 여행도 안가는데 친목회라고 할 수 있나?"],"Q05":["1점: 제공되고 교직원들의 만족도가 높다","2점: 제공된다","3점: 제공되는 것 같은데 나는 먹어본 적 없다","4점: 그런 거 없다","5점: 내 돈으로 내가 산다(자율)","6점: 제공되기는 커녕 내 돈을 강제 징수한다"],"Q06":["1점: 없다","2점: 있는데 자율적이다","3점: 안하면 눈치를 준다","4점: 안하면 욕먹는다","5점: 관리자가 지시한다","6점: 너무나도 당연해서 문제라고 생각한 적이 없다."],"Q07":["1점: 안한다","2점: 1년에 1~2개 정도 한다","3점: 3~4개 정도 한다","4점: 5~6개 정도 한다","5점: 7개 이상 한다","6점: 내가 교사인지 이벤트업체직원인지 헷갈린다"],"Q08":["1점: 안한다","2점: 조금 한다","3점: 많이 한다","4점: 이러한 일들로 인해 수업에 지장이 간 적이 있다","5점: 이러한 일들로 수업을 못한 적이 있다","6점: 교사를 포함한 교직원 모두 교사가 당연히 해야하는 것이라 생각한다"],"Q09":["1점: 업무분장원칙이 분명하고 지켜진다","2점: 업무분장원칙이 존재하지만 지켜지지 않는다","3점: 업무분장원칙이 없다","4점: 소수의 특정 구성원에 의해 업무분장이 정해진다","5점: 업무분장에 대한 의논조차 하지 않는다","6점: 학폭, 기피학년은 신규와 전입교사가 맡는 게 당연하다"],"Q03":["1점","2점","3점","4점","5점","6점"]},"2025":{"Q31":["있다","없다","모름"],"Q32":["있다","없다","모름"],"Q33":["있다","없다","모름"],"Q34":["있다","없다","모름"],"Q35":["있다","없다","모름"],"Q36":["있다","없다","모름"],"Q37":["있다","없다","모름"],"Q38":["있다","없다","모름"],"Q39":["있다","없다","모름"],"Q40":["있다","없다","모름"],"Q41":["있다","없다","모름"],"Q42":["있다","없다","모름"],"Q43":["있다","없다","모름"],"Q44":["있다","없다","모름"],"Q45":["있다","없다","모름"],"Q46":["있다","없다","모름"],"Q47":["있다","없다","모름"],"Q48":["있다","없다","모름"],"Q49":["있다","없다","모름"],"Q50":["있다","없다","모름"],"Q01":["① 그런 일이 존재한다는 게 믿을 수 없다","② 나는 하지 않는데 가끔 누가 한다(자율)","③ 모두 하는 편이다(자율)","④ 안 하면 누가 하라고 시킨다(강요)","⑤ 구두보고 없이 조퇴할 수 없다(강요)"],"Q02":["① 가지 않는다.","② 1회","③ 2회","④ 3회","⑤ 4회 이상"],"Q05":["① 안 한다","② 나는 안 하지만 누군가 한다(자율)","③ 자율적으로 하루 정도 근무한다.","④ 구성원들이 자율적으로 방학 근무조를 꾸려 근무한다","⑤ 몇몇 교사 혹은 관리자들의 주도에 의해 근무조가 결정된다."],"Q06":["① 모른다","② 없다","③ 곧 생길 것 같다","④ 1명 있다","⑤ 2명 있다","⑥ 3명 이상 있다"],"Q07":["① 19시간 이하","② 20시간","③ 21시간","④ 22시간","⑤ 23시간 이상"],"Q08":["① 없다","② 1번","③ 2번","④ 3번","⑤ 4번 이상"],"Q09":["① 모른다","② 없다","③ 1회","④ 2회","⑤ 3회","⑥ 4회 이상"],"Q10":["① 교사 지원을 아끼지 않는다","② 주어진 업무를 성실히 한다","③ 무슨 일을 하는지 모르겠다","④ 자신의 업무를 교사에게 부탁한다","⑤ 교사에게 업무를 시킨다"],"Q11":["① 원칙이 분명하고 지켜진다","② 원칙은 있으나 지켜지지 않는다","③ 원칙이 없다","④ 원칙이 없이 소수에 의해 정해진다","⑤ 힘없는 신규·저연차가 기피 업무를 당연히 맡는다"],"Q12":["① 2일 이하","② 3일","③ 4일","④ 5일","⑤ 6일 이상"],"Q13":["① 안 한다","② 회비 없는 친목회(자율)","③ 매달 회비 걷는 친목회(자율)","④ 가입 안 하면 눈치 준다(강요)","⑤ 1박 2일 여행도 간다(강요)"],"Q14":["① 수업중인 교사 외의 인력에 의해 여러 장소로 실제로 분리된다","② 실제로 분리된다","③장소는 있으나 실제 분리는 안 된다","④분리 장소가 없다","⑤어떤 일이 있어도 담임 또는 수업중인 교사가 교실에서 모든 것을 해결한다"],"Q15":["① 1회미만","② 1회","③ 2~3회","④ 4~5회","⑤ 6회 이상"],"Q16":["① 즉각","② 1시간 미만","③2~3시간","④3~4시간","⑤4시간 이상"],"Q17":["① ★★★★★ (매우 만족)","② ★★★★☆","③ ★★★☆☆","④ ★★☆☆☆","⑤ ★☆☆☆☆(매우 불만족)"],"Q18":["① 충분한 예산으로 호화로운 간식이 제공된다","② 예산이 책정·집행된다","③ 책정되어 있으나 나는 집행된 간식을 본 적 없다","④ 예산 자체가 없고 교사 돈으로 충당한다(자율)","⑤ 다과비를 강제적으로 부담한다(강제)"],"Q19":["① 교사친화적으로 개선하여 적용한다","② 대부분 적용된다","③ 몇몇만 적용된다","④ 적용되지 않거나 개악되어 적용한다.","⑤ 협의회조차 안 한다"],"Q20":["① 학년연구실 외 다양한 공간이 있다","② 모든 학년에 연구실이 있다","③ 일부 학년에만 연구실이 있다","④ 연구실이 있으나 창고 수준이다","⑤ 늘봄교실로 인해 교실에서도 쉴 수 없다"],"Q21":["① 발언 자체가 없다(부조리 없음, 복지만족)","② 지원 발언이 이어진다","③ 아무런 반응이 없다","④ 뒷담·따돌림이 따른다","⑤ 발언 기회조차 없다"],"Q22":["① 1회 이하","② 2회","③ 3회","④ 4회","⑤ 5회 이상"],"Q23":["① 1회 이하","② 2회","③ 3회","④ 4회","⑤ 5회 이상"],"Q24":["① 없다","② 있는데 자율적이다","③ 안 하면 눈치 준다","④ 안 하면 욕먹는다","⑤ 너무 당연해서 문제라 생각하지 않는다"],"Q25":["① 스포츠활동이 없다","② 자율적이다","③ 가지 않으면 눈치 준다","④ 가지 않으면 뒷담한다","⑤ 가지 않으면 대놓고 욕한다"],"Q26":["① 모든 교직원이 배려와 사랑이 넘친다","② 대부분의 교직원이 배려와 사랑이 넘친다","③ 유난히 특정 교직원으로 인해 갈등이 생긴다","④ 파벌 간의 갈등이 눈에 띄게 나타난다","⑤ ‘만인에 대한 만인의 투쟁’ 상태다"],"Q27":["① 대부분 바르게 인사한다","② 몇몇만 바르게 인사한다","③ 대부분 무시한다","④ 몇몇은 서로 욕을 하며 지나간다","⑤ 교사에게 욕하며 지나간다"],"Q28":["① 모두 환하게 웃으며 인사한다","② 대부분 환하게 웃으며 인사한다","③ 인사하면 인사를 받아준다","④ 몇몇은 인사를 받지 않는다","⑤ 몇몇은 인사하면 째려본다"],"Q29":["① 당장 오늘 아파도 쉴 수 있다.","② 사전에 이야기한 경우만 쉴 수 있다.","③ 특별한 병이 있을 때만 쉴 수 있다.","④ 몸이 많이 아픈 게 아니면 참고 나와야 한다.","⑤ 무슨 일이 있어도 학교에 나와야한다."],"Q03":["교과서 구입","학운위 운영","물품 구입(컴퓨터 부속품, 프린터 토너 등)","강사 채용 및 강사 급여 관리","방과후 자유수강권 관리","정보공시","평생교육","민방위훈련","유무선네트워크 및 전산실 관리","하드디스크 파기 작업","업무 메신저 및 학교 홈페이지 관리","CCTV 관리","예산 품의","기초생활수급자 통신비 지원","정보기기(태블릿, PC, TV) 관리(불용처리 포함)","안함"],"Q04":["교장선생님 훈화말씀이 있는 전교생 아침조회(교실방송)","교장선생님 훈화말씀이 있는 전교생 아침조회(운동장 또는 강당/체육관)","운동회","학예회","수련회","바자회","학생회선거","그 밖의 학부모 초청 행사","안함"],"Q30":["모른다","기피하는 학년이 없다.","1학년","2학년","3학년","4학년","5학년","6학년"]}};
// Only original documented choices; observed answer strings are NOT a source of allowed labels.
const closedChoice=(catalog,year,id,value)=>{
  if(typeof value!=='string'||typeof id!=='string'||!/^Q\d{2}$/.test(id))return null;
  const options=catalog?.[String(year)]?.[id];
  if(!Array.isArray(options))return null;
  const v=value.trim();
  if(options.includes(v))return v;
  // Q12's third numeric source code is documented; its verbal label is unknown.
  if(Number(year)===2024&&id==='Q12'&&(v==='3'||v==='3점: 원본 선택지 설명 미확인'))return '3점';
  // The original 2025 source contains exact, unnumbered Q14 labels.
  if(Number(year)===2025&&id==='Q14'){
    const normalize=text=>text.replace(/\s+/g,'').replace(/\.$/,'');
    const bareMatches=options.filter(o=>normalize(o.replace(/^[①②③④⑤]\s*/,''))===normalize(v));
    if(bareMatches.length===1)return bareMatches[0];
  }
  // Explicit source-observed typo, independently matched to final form Q27 option 1.
  if(Number(year)===2025&&id==='Q27'&&/^(?:①|1)\s*대부 바르게 인사한다$/.test(v))return options[0];
  // These five questions have verified numeric source codes 1–6.
  if(((Number(year)===2023&&['Q11','Q12','Q13','Q14'].includes(id))||(Number(year)===2024&&id==='Q03'))&&/^[1-6](?:점)?$/.test(v))return options[Number(v[0])-1]??null;
  // Compare only equivalent numbered labels, never arbitrary text or an ordinal alone.
  const ordinal=text=>{const m=text.match(/^([①②③④⑤⑥⑦⑧⑨⑩]|10|[1-9])(?:\s*점\s*[:.]?|\s*[.)、:]|\s+)?\s*(\S.*)$/);if(!m)return null;const n='①②③④⑤⑥⑦⑧⑨⑩'.includes(m[1])?'①②③④⑤⑥⑦⑧⑨⑩'.indexOf(m[1])+1:Number(m[1]);return n+':'+m[2].replace(/\s+/g,'').replace(/[.]$/,'');};
  const key=ordinal(v);
  if(!key)return null;
  const matches=options.filter(o=>ordinal(o)===key);
  return matches.length===1?matches[0]:null;
};

export const historicalChoice=(year,id,value)=>closedChoice(historical,year,id,value);
// 원본 설문의 보기 순서(문서화된 선택지 배열). 상위 5개 동률을 원래 보기 순서로 확정할 때만 쓴다.
export const historicalOptionOrder=(year,id)=>{const list=historical?.[String(year)]?.[id];return Array.isArray(list)?[...list]:[];};
const nonAnswer2026=new Set(["잘 모르겠다","판단하기 어렵다","해당하지 않거나 판단하기 어렵다","잘 모르거나 당시 참여하지 않았다","담임교사가 아니다","동료교사들의 사용 현황을 잘 모르겠다","경험이 없거나 판단하기 어렵다","대상 학생이 없다","자동차로 출근하지 않는다","미정·잘 모르겠다","해당 없음"]);
const isNonAnswer2026=v=>typeof v==='string'&&nonAnswer2026.has(v.trim().replace(/\s+/g,' ').replace(/\.$/,'').replace(/^잘모르겠다$/,'잘 모르겠다'));
export {isNonAnswer2026};
function normalizeSchoolTime2026(id,value){
  if(id!=='Q19'&&id!=='Q20'||typeof value!=='string')return null;
  const label=id==='Q19'?'오전':'오후';
  if(value===label)return label; // historic editions contain only this label
  const clock=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  const shown=/^(오전|오후) (1[0-2]|[1-9])시 ([0-5]\d)분$/.exec(value);
  if(!clock&&!shown)return null;
  const hour=clock?Number(clock[1])%12||12:Number(shown[2]);
  const minute=clock?clock[2]:shown[3];
  return label+' '+hour+'시 '+minute+'분';
}
export {normalizeSchoolTime2026};
  // Presentation only: ordinal positions, not scores or all-response means.
  // Only explicitly ordered prefixes may be averaged. For nominal ties, choose
  // an actual tied option in questionnaire order, never an invented category.
  const ordinalCounts=Object.freeze({
    Q01:5,Q02:5,Q03:5,Q04:5,Q05:5,Q06:5,Q07:5,Q08:5,Q09:5,Q10:5,Q11:5,
    Q12:4,Q13:4,Q14:5,Q15:5,Q16:5,Q17:5,Q18:5,Q21:5,Q22:5,
    Q23:4,Q24:4,Q25:4,Q30:4,Q34:4,Q39:4,Q41:3,Q42:4,Q47:3,Q49:5
  });
  // A verified positive choice overrides the mutually exclusive absence label
  // within this question (and, for Q45, within this grid row) only.
  const exclusiveNone2026=Object.freeze({
    Q26:'위 업무 중 교사가 담당하는 업무가 없다',
    Q35:'위 항목에 해당하는 행사·활동이 없다',
    Q36:'위 항목에 해당하는 행사·활동이 없다',
    Q37:'교직원 스포츠활동을 운영하지 않는다',
    Q45:'이용 가능한 비품·통신시설 없음'
  });
  function displayResult(r,m){
    if(m.kind==='multi'||r.questionId==='Q45'){
      const absent=exclusiveNone2026[r.questionId];
      const isNone=v=>v===absent||v==='하나도 없음';
      const hasPositive=r.values.some(v=>!isNone(v)&&!isNonAnswer2026(v)&&v!=='기타');
      return hasPositive?{...r,values:r.values.filter(v=>!isNone(v))}:r;
    }
    if(!['choice','grid'].includes(m.kind)||r.questionId==='Q45'||r.values.length<2)return r;
    const options=m.kind==='grid'?m.columns:m.options;
    const count=ordinalCounts[r.questionId];
    const ordered=count?options.slice(0,count):[];
    const positions=r.values.map(v=>ordered.indexOf(v));
    const canAverage=count&&ordered.length===count&&positions.every(i=>i>=0)&&
      ordered.every(v=>v!=='기타'&&!isNonAnswer2026(v));
    const chosen=canAverage
      ?ordered[Math.round(positions.reduce((sum,i)=>sum+i,0)/positions.length)]
      :options.find(v=>r.values.includes(v));
    return chosen===undefined?r:{...r,values:[chosen]};
  }

export function filterEdited2026Results(results){
  if(!Array.isArray(results))return [];
  return results.flatMap(r=>{
    const id=r?.questionId;
    if(typeof id!=='string'||id==='Q31'||id==='Q50'||id==='Q51'||!Object.hasOwn(questionnaire2026,id))return [];
    const m=questionnaire2026[id];
    if(!Number.isInteger(r.row)||(m.kind==='grid'?(r.row<0||r.row>=m.rows.length):r.row!==-1)||!Array.isArray(r.values))return [];
    if(id==='Q19'||id==='Q20'){
      const value=r.values.length===1?normalizeSchoolTime2026(id,r.values[0]):null;
      return value?[{questionId:id,row:r.row,values:[value]}]:[];
    }
    const options=m.kind==='grid'?m.columns:m.options;
    const values=[...new Set(r.values.filter(v=>typeof v==='string'&&(m.kind==='time'?/^([01]\d|2[0-3]):[0-5]\d$/.test(v):v!=='기타'&&!isNonAnswer2026(v)&&options.includes(v))))];
    return values.length?[displayResult({questionId:id,row:r.row,values},m)]:[];
  });
}

// Story API has no per-grid-row coordinate; only canonical fixed labels may leave it.
export function storySignalChoice(year,id,value){
  if(!Number.isInteger(year)||typeof id!=='string'||!/^Q\d{2}$/.test(id)||typeof value!=='string'||value.length>200)return null;
  if(year>=2023&&year<=2025)return historicalChoice(year,id,value);
  if(year!==2026||id==='Q31'||id==='Q51'||!Object.hasOwn(questionnaire2026,id))return null;
  const m=questionnaire2026[id];
  const v=value.trim();
  if(m.kind==='time')return /^([01]\d|2[0-3]):[0-5]\d$/.test(v)?v:null;
  const options=m.kind==='grid'?m.columns:m.options;
  return v!=='기타'&&!isNonAnswer2026(v)&&options.includes(v)?v:null;
}
