/* DEV-0588: Read-only operations pulse. All input comes from the existing
 * AAL2-gated administrator dashboard; no client telemetry or new requests. */
(() => {
  "use strict";
  const get=id=>document.getElementById(id);
  const state={analytics:null,period:"30d",live:null,performance:null,telemetry:null};
  const integer=value=>{
    if(value==null||value==="")return null;
    const n=Number(value);
    return Number.isFinite(n)&&n>=0?n:null;
  };
  const format=value=>value==null?"확인 불가":Math.round(value).toLocaleString("ko-KR");
  const toneLabels={normal:"정상",warning:"주의",reference:"참고",info:"",unknown:"확인 필요"};
  const set=(id,value,note,tone)=>{
    const el=get(id);if(el)el.textContent=value;
    const sub=get(id+"Note");if(sub&&note!==undefined)sub.textContent=note;
    if(el&&tone){
      const card=el.parentElement;card.dataset.tone=tone;
      const badge=card.querySelector?.(".kpi-badge");if(badge)badge.textContent=toneLabels[tone]||toneLabels.unknown;
    }
  };
  function seoulDay(value){
    const d=new Date(value);
    if(!Number.isFinite(d.getTime()))return null;
    const parts=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Seoul",
      year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d);
    const read=t=>Number(parts.find(p=>p.type===t)?.value);
    return Date.UTC(read("year"),read("month")-1,read("day"));
  }
  // Compare completed calendar days (yesterday through seven days back) against
  // the preceding seven days; today is excluded to avoid partial-day bias.
  function weeklyVisits(data,period){
    if(!["30d","all"].includes(period)||!Array.isArray(data?.visit_trend))return null;
    const today=seoulDay(data.as_of);if(today==null)return null;
    let recent=0,previous=0;
    for(const row of data.visit_trend){
      const day=String(row?.day||"");
      if(!/^\d{4}-\d{2}-\d{2}$/.test(day))continue;
      const distance=Math.round((today-Date.parse(day+"T00:00:00Z"))/86400000);
      const count=integer(row.views);if(count==null)continue;
      if(distance>=1&&distance<=7)recent+=count;
      else if(distance>=8&&distance<=14)previous+=count;
    }
    return {recent,previous,percent:previous>0?
      100*(recent-previous)/previous:null};
  }
  function performanceSummary(data){
    if(!data||!Array.isArray(data.rows))return null;
    const rows=data.rows.filter(x=>x&&integer(x.samples)>0);
    const screen=rows.filter(x=>x.operation==="navigation"&&
      integer(x.samples)>=10&&integer(x.p90_ms)!=null)
      .sort((a,b)=>Number(b.p90_ms)-Number(a.p90_ms))[0]||null;
    const actions=rows.filter(x=>["school_search","school_selection",
      "compare_directory"].includes(x.operation));
    let samples=0,failures=0;
    for(const row of actions){
      const n=integer(row.samples);
      const failed=integer(row.failures);
      if(n==null)continue;
      samples+=n;
      if(failed!=null)failures+=Math.min(n,failed);
      else if(integer(row.failure_rate)!=null)
        failures+=n*Math.min(100,Number(row.failure_rate))/100;
    }
    return {screen,samples,failures,
      failureRate:samples?100*failures/samples:null};
  }
  // Current ingestion stores visits directly; the retired quota guard's hourly
  // sample count must not be used as a verdict about this collector.
  function collectorStatus(data){
    const saved=integer(data?.saved_visits_24h);
    if(saved==null)return {kind:"unknown",label:"확인 불가",
      note:"방문 저장 집계를 조회하지 못했습니다."};
    if(saved===0)return {kind:"empty",label:"저장 기록 없음",
      note:"최근 24시간 저장 0건 · 방문 없음과 수집 실패는 구분할 수 없습니다."};
    const at=Date.parse(data?.latest_saved_visit||"");
    const last=Number.isFinite(at)?new Date(at).toLocaleString("ko-KR",
      {timeZone:"Asia/Seoul",hour12:false}):"시각 확인 불가";
    return {kind:"recorded",label:"저장 기록 있음",
      note:"최근 저장 "+last+" · 전체 수집 성공률 미확인"};
  }
  // These are same-period event ratios, NOT matched people/cohorts.
  // Missing counts, no denominator and inconsistent totals never become 0%.
  function referralCount(value){
    if(typeof value!=="number"&&!(typeof value==="string"&&/^\d+$/.test(value)))return null;
    const n=Number(value);
    return Number.isSafeInteger(n)&&n>=0?n:null;
  }
  function referralRatio(numerator,denominator){
    const n=referralCount(numerator),d=referralCount(denominator);
    return n!=null&&d!=null&&d>0&&n<=d?(100*n/d).toFixed(1)+"%":"비교 불가";
  }
  function referralMetrics(data){
    if(!Array.isArray(data?.rows)||data.rows.length===0)return null;
    const totals={opened:0,proof_issued:0,handoffs:0,form_events:0,credited:0};
    for(const row of data.rows){
      for(const key of Object.keys(totals)){
        const n=referralCount(row?.[key]);
        if(n==null||!Number.isSafeInteger(totals[key]+n))return null;
        totals[key]+=n;
      }
    }
    return {...totals,codes:data.rows.length};
  }
  const screenNames={
    index:"홈",search:"학교 검색", "search-lv1":"학교 검색 Lv.1",
    statistics:"참여통계", "school-report":"학교 상세",
    result:"조사결과",challenge:"챌린지",
    volleyball:"선생님배구","teacher-run":"교직생활"
  };
  function render(){
    const a=state.analytics,trend=weeklyVisits(a,state.period);
    const detail=integer(a?.search?.detail_entries);
    set("adminPulseDetail",detail==null?"확인 불가":format(detail)+"회",
      "선택 기간의 상세 진입 이벤트 · 고유 이용자 수 아님",detail==null?"unknown":"info");
    if(!["30d","all"].includes(state.period)){
      const values=a?.visit_trend;
      const today=seoulDay(a?.as_of);
      const selected=Array.isArray(values)?values.filter(row=>state.period!=="today"||
        (today!=null&&Date.parse(String(row?.day)+"T00:00:00Z")===today)):null;
      const counts=selected?.map(row=>integer(row?.views));
      const total=counts?.length&&counts.every(n=>n!=null)?counts.reduce((sum,n)=>sum+n,0):null;
      set("adminPulseGrowth",total==null?"집계 확인 불가":format(total)+"회",
        (state.period==="today"?"오늘":"최근 7일")+" 방문 기록 · 30일·전체에서 주간 변화 비교",total==null?"unknown":"info");
    }else if(!trend||trend.percent==null){
      set("adminPulseGrowth","비교 불가",trend?
        "지난 7일 "+format(trend.recent)+"회 · 앞선 7일 "+format(trend.previous)+"회":
        "방문 일별 집계가 없습니다.","unknown");
    }else{
      const change=Math.round(trend.percent);
      set("adminPulseGrowth",(change>0?"+":"")+change+"%",
        "완료된 최근 7일 "+format(trend.recent)+"회 · 앞선 7일 "+format(trend.previous)+"회",
        change<=-20?"warning":"normal");
    }
    const live=state.live;
    const online=integer(live?.active_browsers_5m);
    set("adminPulseOnline",online==null?"확인 불가":format(online)+"개",
      "최근 5분 활동한 브라우저 추정치 · 사람 수 아님",online==null?"unknown":"info");
    const health=collectorStatus(state.telemetry);
    const saved=integer(state.telemetry?.saved_visits_24h);
    set("adminPulseHealth",health.label,
      health.note+(saved==null?"":" · 24시간 저장 방문 "+format(saved)+"회"),
      health.kind==="recorded"?"normal":health.kind==="empty"?"warning":"unknown");
    const referral=referralMetrics(a?.referral_funnel);
    const scope=referral?"조회된 "+format(referral.codes)+"개 코드(최대 200개) · 기간별 참고 비율":"집계 확인 불가 · 기록 누락 여부 별도 확인";
    set("adminPulseReferralSuccess",referral?referralRatio(referral.proof_issued,referral.opened):"확인 불가",
      referral?"체크인 처리 "+format(referral.proof_issued)+" / 진입 "+format(referral.opened)+" · "+scope:scope,referral?"reference":"unknown");
    set("adminPulseSurveyCompletion",referral?referralRatio(referral.form_events,referral.opened):"확인 불가",
      referral?"제출 처리 "+format(referral.form_events)+" / 진입 "+format(referral.opened)+" · 이동 "+format(referral.handoffs)+" · "+scope:scope,referral?"reference":"unknown");
    const perf=performanceSummary(state.performance);
    const p90=integer(perf?.screen?.p90_ms);
    set("adminPulseSpeed",p90==null?"표본 없음":
      (p90/1000).toFixed(1)+"초",
      p90==null?"10개 이상 성공 표본이 있는 페이지 로딩 없음":
        (screenNames[perf.screen.page]||perf.screen.page)+" · P90 · "+format(perf.screen.samples)+"개 표본",
      p90==null?"unknown":p90>=3000?"warning":"normal");
    const rate=perf?.failureRate;
    set("adminPulseFailures",rate==null?"표본 없음":rate.toFixed(1)+"%",
      rate==null?"검색·학교 선택·비교 작업의 측정 표본 없음":
        "작업 표본 "+format(perf.samples)+"건 · HTTP 5xx 전체 비율 아님",
      rate==null?"unknown":perf?.samples>=20&&rate>=5?"warning":"normal");
    const findings=[];
    if(health.kind==="empty")findings.push("최근 24시간 저장 방문 0건입니다. 실제 유입과 수집 로그를 함께 확인하세요.");
    else if(health.kind==="unknown")findings.push("방문 저장 통계를 조회하지 못했습니다. 수집 중단이나 정상으로 단정하지 마세요.");
    if(referral?.opened>=20&&referral.proof_issued<referral.opened)
      findings.push("추천 링크 진입 대비 체크인 처리 차이가 있습니다. 체크인 오류와 계측 누락을 먼저 확인하세요.");
    if(referral?.handoffs>=20&&referral.form_events<referral.handoffs)
      findings.push("설문 이동 시도 대비 제출 처리 건수가 적습니다. 제출 지연·연동 누락과 설문 이탈 가능성을 함께 확인하세요.");
    if(rate!=null&&perf.samples>=20&&rate>=5)
      findings.push("검색·선택·비교 실패 표본이 5% 이상입니다. 해당 작업의 브라우저 오류를 살펴보세요.");
    if(p90!=null&&p90>=3000)
      findings.push("가장 느린 페이지의 P90이 3초 이상입니다. 해당 화면의 로딩 경로를 우선 점검하세요.");
    if(trend&&trend.previous>=20&&trend.percent<=-20)
      findings.push("완료된 최근 7일 방문 수가 이전 7일보다 20% 이상 줄었습니다. 유입 경로와 공개 상태를 확인하세요.");
    if(!findings.length)findings.push(
      state.live&&state.telemetry&&state.performance?
        "표시 가능한 수집 표본에서 우선 경고는 없습니다. 인증 오류·HTTP 5xx는 별도 서버 로그를 확인해야 합니다.":
        "진단 자료가 아직 모두 도착하지 않았습니다. 조회 실패를 정상으로 간주하지 않습니다.");
    const root=get("adminPulseFindings");if(root){
      root.replaceChildren();
      findings.slice(0,4).forEach(message=>{
        const li=document.createElement("li");li.textContent=message;root.append(li);
      });
    }
  }
  // Open the collapsed ancestor panels for existing quick-action anchor links.
  // This never changes a role or authorization state.
  document.addEventListener("click",event=>{
    const link=event.target?.closest?.('a[href^="#"]');
    if(!link)return;
    const target=get(decodeURIComponent((link.getAttribute("href")||"").slice(1)));
    if(!target)return;
    let ancestor=target;
    while(ancestor){
      if(ancestor.tagName==="DETAILS")ancestor.open=true;
      ancestor=ancestor.parentElement;
    }
  },true);
  window.BeaguAdminPulse={
    weeklyVisits,performanceSummary,collectorStatus,referralMetrics,referralRatio,
    renderDashboard:(data,period)=>{state.analytics=data;state.period=period;render();},
    renderLive:(traffic,performance,telemetry)=>{
      state.live=traffic;state.performance=performance;state.telemetry=telemetry;render();
    },
    clear:()=>{
      state.analytics=null;state.live=null;state.performance=null;state.telemetry=null;
      render();
    }
  };
})();