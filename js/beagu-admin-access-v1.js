/* Admin login is separate from the Lv.0/1/2 participation-code system.
 * No visit-stats, school-search telemetry, or game scripts are loaded on this page.
 * The server alone decides administrative membership and requires an AAL2 token.
 */
(() => {
  "use strict";
  const api = SUPABASE_URL + "/functions/v1/beagu-admin-access";
  const auth = supabaseClient.auth;
  const $ = (id) => document.getElementById(id);
  const notice = $("adminNotice");
  const sections = ["adminLogin","adminMfa","adminDashboard"];
  let activeFactorId = "";
  let pending = false;
  let period='30d',scale='day',dashboard=null,requestSeq=0,liveSeq=0,liveTimer=null;
  let activeTab="overview";

  // Top-level admin sections. Only the chosen panel is shown; role-gated panels stay hidden.
  function setTab(name,options={}){
    activeTab=["overview","2026","content","ops","tools"].includes(name)?name:"overview";
    document.querySelectorAll("[data-admin-tab]").forEach(tab=>{
      const on=tab.dataset.adminTab===activeTab;
      tab.setAttribute("aria-selected",String(on));
      tab.setAttribute("aria-pressed",String(on));
      tab.tabIndex=on?0:-1;
      if(on&&options.focus)tab.focus();
    });
    document.querySelectorAll("[data-admin-panel]").forEach(panel=>{
      panel.hidden=panel.dataset.adminPanel!==activeTab;
    });
    if(activeTab==="2026"){
      const box=$("admin2026Box");
      if(box)box.open=true;
    }
    if(options.scroll){const top=$("adminDashboard");if(top)top.scrollIntoView({block:"start"});}
  }
  const tabButtons=[...document.querySelectorAll("[data-admin-tab]")];
  tabButtons.forEach((tab,index)=>{
    tab.addEventListener("click",()=>setTab(tab.dataset.adminTab));
    tab.addEventListener("keydown",event=>{
      if(!["ArrowRight","ArrowLeft","Home","End"].includes(event.key))return;
      event.preventDefault();
      let next=index;
      if(event.key==="ArrowRight")next=(index+1)%tabButtons.length;
      if(event.key==="ArrowLeft")next=(index-1+tabButtons.length)%tabButtons.length;
      if(event.key==="Home")next=0;
      if(event.key==="End")next=tabButtons.length-1;
      setTab(tabButtons[next].dataset.adminTab,{focus:true});
    });
  });
  document.querySelectorAll("[data-admin-tab-target]").forEach(button=>{
    button.addEventListener("click",()=>setTab(button.dataset.adminTabTarget,{scroll:true}));
  });
  async function loadLiveRelease(){
    const version=$("adminLiveReleaseVersion"),name=$("adminLiveReleaseName"),when=$("adminLiveReleaseWhen");
    if(!version)return;
    try{
      const response=await fetch("/release-info.json",{cache:"no-store"});
      if(!response.ok)throw Error("release_info_unavailable");
      const info=await response.json();
      if(!info||typeof info.version!=="string"||!info.version)throw Error("release_info_invalid");
      version.textContent=info.version+(typeof info.commit==="string"&&info.commit?" · "+info.commit.slice(0,8):"");
      if(name)name.textContent=typeof info.name==="string"&&info.name?"「"+info.name+"」":"";
      const built=info.builtAt?new Date(info.builtAt):null;
      if(when)when.textContent=built&&Number.isFinite(built.getTime())?
        "실웹 게시 "+built.toLocaleString("ko-KR",{timeZone:"Asia/Seoul",hour12:false}):"게시 시각 미확인";
    }catch{
      version.textContent="확인 불가";
      if(name)name.textContent="실웹 릴리스 정보를 읽지 못했습니다.";
      if(when)when.textContent="";
    }
  }

  function show(section, message, error = false) {
    for (const id of sections) $(id).hidden = id !== section;
    if(section!=="adminDashboard"){window.BeaguHomeNoticeAdmin?.reset();window.BeaguCultureBoardAdmin?.reset();window.BeaguLinkRoutingAdmin?.reset();window.BeaguLinkInflowAdmin?.reset();}
    if(section!=="adminDashboard"){requestSeq++;clearReport127("관리자 인증 후 표시됩니다.");const navStatus=$("adminOverview127Status");if(navStatus)navStatus.textContent="";}
    notice.textContent = message;
    notice.classList.toggle("error", error);
  }
  function warn(message) {
    notice.textContent = message;
    notice.classList.add("error");
  }
  function busy(value) {
    pending = value;
    document.querySelectorAll("button").forEach(button => { if(!button.closest("#adminHomeNoticeSection"))button.disabled = value; });
  }
  async function gate(action) {
    const {data, error} = await auth.getSession();
    const token = data?.session?.access_token;
    if (error || !token) throw new Error("session_required");
    const response = await fetch(api, {
      method:"POST", cache:"no-store",
      headers: {
        "Authorization":"Bearer " + token,
        "apikey":SUPABASE_PUBLISHABLE_KEY,
        "Content-Type":"application/json"
      },
      body:JSON.stringify({action})
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err = new Error(json.error || "admin_gate_unavailable");
      err.status = response.status;
      throw err;
    }
    return json;
  }
  const num=v=>v==null?"미수집":Number.isFinite(Number(v))?Number(v).toLocaleString("ko-KR"):"미수집";
  const make=(tag,cls="",txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=String(txt);return el};
  const errMessage="통계 API에 연결하지 못했습니다. 관리자 인증 상태와 서버 설정을 확인해 주세요.";
  function fill(kind,info){
    document.querySelectorAll("[data-"+kind+"]").forEach(el=>{
      const k=el.dataset[kind],v=info?.[k];
      el.textContent=kind==="search"&&k==="conversion_rate"?(count127(info?.searches)>0&&count127(info?.detail_entries)!==null?(info.detail_entries/info.searches).toFixed(2)+"회":"—"):num(v);
    });
  }
  function keyFor(day){
    if(scale==="day")return day;
    if(scale==="month")return day.slice(0,7);
    const d=new Date(day+"T00:00:00Z");
    if(Number.isNaN(d.getTime()))return day;
    d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
    return d.toISOString().slice(0,10);
  }
  function eventGroups129(rows,metric,second,scaleValue){
    if(!Array.isArray(rows)||!["day","week","month"].includes(scaleValue))return null;
    const seen=new Set(),groups=new Map();
    for(const r of rows){
      if(!r||typeof r.day!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(r.day)||seen.has(r.day))return null;
      const date=new Date(r.day+"T00:00:00Z");if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==r.day)return null;
      seen.add(r.day);let key=r.day;
      if(scaleValue==="month")key=key.slice(0,7);
      if(scaleValue==="week"){date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);key=date.toISOString().slice(0,10);}
      const g=groups.get(key)||{key,value:0,second:0},x=count127(r[metric]),y=count127(r[second]);
      g.value=g.value===null||x===null?null:g.value+x;g.second=g.second===null||y===null?null:g.second+y;groups.set(key,g);
    }
    return [...groups.values()].sort((a,b)=>a.key.localeCompare(b.key)).slice(-120);
  }
  function renderChart(id,rows,metric){
    const search=metric==="searches",second=search?"details":"completed",names=search?["검색 확정","상세 진입"]:["게임 시작","완료 기록"];
    const groups=eventGroups129(rows,metric,second,scale),periodName={today:"오늘","7d":"최근 7일","30d":"최근 30일",all:"전체"}[period]||"선택 기간";
    const label={day:"일별",week:"주별(월요일 시작)",month:"월별"}[scale];
    const note=periodName+" · "+label+" · 한국시간 · "+(search?"개인별 전환율 아님":"두 게임 합산 · 공식 세션 기록 기준")+(rows?.length===120?" · 최근 120개 기록 날짜":"")+" · 기록이 없는 날짜는 표시하지 않음";
    drawVisit127(id,groups?.map(g=>({key:g.key,label:scale==="month"?g.key:g.key.slice(5),full:g.key+(scale==="week"?" 주 시작":""),value:g.value,second:g.second}))??null,"회",note,names);
  }
  function count127(v){return Number.isSafeInteger(v)&&v>=0?v:null;}
  function visitGroups127(rows,scale){
 if(!Array.isArray(rows)||!["day","week","month"].includes(scale))return null;
 const days=new Set(),groups=new Map();
 for(const r of rows){
  if(!r||typeof r.day!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(r.day)||days.has(r.day))return null;
  const date=new Date(r.day+"T00:00:00Z");
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==r.day)return null;
  days.add(r.day);
  let key=r.day;
  if(scale==="month")key=key.slice(0,7);
  if(scale==="week"){date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);key=date.toISOString().slice(0,10);}
  const group=groups.get(key)||{key,visitors:0,views:0,days:0,first:r.day,last:r.day};
  const visitors=count127(r.visitors),views=count127(r.views);
  if(visitors!==null&&views!==null&&visitors>views)return null;
  group.visitors=group.visitors===null||visitors===null?null:group.visitors+visitors;
  group.views=group.views===null||views===null?null:group.views+views;
  group.days++;if(r.day<group.first)group.first=r.day;if(r.day>group.last)group.last=r.day;
  groups.set(key,group);
 }
 return [...groups.values()].sort((a,b)=>a.key.localeCompare(b.key));
}
  function hourly127(data){
 if(!Array.isArray(data?.hourly_visits))return null;
 const slots=new Map();
 for(const r of data.hourly_visits){if(!r||!Number.isInteger(r.hour)||r.hour<0||r.hour>23||slots.has(r.hour))return null;slots.set(r.hour,count127(r.views));}
 const date=new Date(data.as_of),hour=Number.isFinite(date.getTime())?(date.getUTCHours()+9)%24:null;
 return Array.from({length:24},(_,i)=>({key:String(i).padStart(2,"0"),value:data.period==="today"&&hour!==null&&i>hour?null:slots.get(i)??null,description:data.period==="today"&&hour!==null&&i>hour?"아직 집계 전":slots.get(i)==null?"미집계":`${i}시~${i+1}시`}));
}
  function axis127(values){
 const max=Math.max(0,...values.filter(v=>v!==null));
 const rough=Math.max(1,max/4),power=10**Math.floor(Math.log10(rough));
 const step=[1,2,5,10].map(n=>n*power).find(n=>n>=rough)||power*10;
 return {step,max:step*4};
}
  function measurement127(data,total){
 const measured=count127(data?.visits),visitors=count127(data?.visitors),ai=count127(data?.ai_visitors),all=count127(total);
 const valid=measured!==null&&visitors!==null&&ai!==null&&measured>=visitors&&visitors>=ai;
 if(!valid)return {status:"조회 실패 또는 미집계",ready:false,ai:null,share:null,measured:null};
 if(measured===0)return {status:"계측 기록 없음 · AI 유입 미확인",ready:false,ai:null,share:null,measured:0};
 return {status:"계측 방문 "+measured.toLocaleString("ko-KR")+"회"+(all!==null&&all>=measured?" / 전체 "+all.toLocaleString("ko-KR")+"회":"")+" · "+(ai===0?"AI 출처 확인 0명 (실제 AI 유입 부재를 뜻하지 않음)":"AI 출처 확인 "+ai.toLocaleString("ko-KR")+"명")+" · 한국시간",ready:true,ai,share:visitors>0?100*ai/visitors:null,measured};
}
  function drawVisit127(id,rows,unit,note,names=null){
    const root=$(id),previous=root.dataset.selected||"";root.replaceChildren();
    root.setAttribute("role","group");
    if(!rows?.length){delete root.dataset.selected;root.append(make("p","empty",rows===null?"미집계 · 통계 확인 불가":"해당 기간의 집계 기록이 없습니다."));return;}
    const detail=make("p","visit127-detail",note);detail.setAttribute("role","status");detail.setAttribute("aria-live","polite");
    const plot=make("div","visit127-plot"),axis=make("div","visit127-axis"),scroll=make("div","visit127-scroll"),bars=make("div","visit127-bars");
    const range=axis127(rows.flatMap(x=>names?[x.value,x.second]:[x.value]));
    axis.append(make("span","visit127-unit",unit));
    for(let n=4;n>=0;n--){const tick=make("span","visit127-tick",num(Math.round(range.max*n/4)));tick.style.top=(4-n)*25+"%";axis.append(tick);}
    const buttons=[];
    const shown=v=>v===null?"미집계":num(v)+unit;
    const description=r=>r.full+" · "+(names?names[0]+" "+shown(r.value)+" · "+names[1]+" "+shown(r.second):shown(r.value))+(r.extra?" · "+r.extra:"");
    function select(index){const r=rows[index];root.dataset.selected=r.key;buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===index)));detail.textContent=description(r);}
    for(const [i,r] of rows.entries()){
      const col=make("button","visit127-column");col.type="button";col.setAttribute("aria-pressed","false");
      col.setAttribute("aria-label",description(r));
      const track=make("span","visit127-track"),bar=make("span","visit127-bar");
      if(r.value===null){bar.classList.add("visit127-missing");bar.style.height="0";}
      else bar.style.height=(r.value/range.max*100)+"%";
      const value=make("span","visit127-value",names?(r.value===null?"—":num(r.value))+" / "+(r.second===null?"—":num(r.second)):(r.value===null?"—":num(r.value)));
      track.append(bar);
      if(names){track.classList.add("tidy-paired");const secondBar=make("span","visit127-bar tidy-second");secondBar.style.height=(r.second===null?0:r.second/range.max*100)+"%";track.append(secondBar);}
      track.append(value);
      col.append(track,make("span","visit127-label",r.label));col.addEventListener("click",()=>select(i));buttons.push(col);bars.append(col);
    }
    scroll.append(bars);plot.append(axis,scroll);
    if(names){const legend=make("div","tidy-legend");for(const name of names)legend.append(make("span","",name));root.append(legend);}
    root.append(plot,detail,make("p","visit127-note",note));
    const i=rows.findIndex(r=>r.key===previous);if(i>=0)select(i);else if(names)select(rows.length-1);
  }
  function renderVisitTrend127(data){
    const grouped=visitGroups127(data?.visit_trend,scale),unit=scale==="day"?"명":"명·일";
    const note=(scale==="day"?"일별 추정 고유 방문자":"일별 고유 방문자의 합계(연인원) · 주·월 고유 방문자 수는 기존 API 미제공")+" · 선택 기간만 포함"+(data?.visit_trend?.length===120?" · 최근 120개 날짜 제한":"")+(scale==="month"&&grouped?.length===1?" · 다른 월을 보려면 30일 또는 전체 선택":"");
    drawVisit127("adminVisitChart",grouped?.map(g=>({key:g.key,label:scale==="month"?g.key:g.key.slice(5),full:scale==="week"?g.key+" 주 시작":g.key,value:g.visitors,extra:"기록 범위 "+g.first+"~"+g.last+" · 페이지 방문 "+(g.views===null?"미집계":num(g.views)+"회")}))??null,unit,note);
  }
  function renderRanks(){
    const root=$("adminSchoolRanking");root.replaceChildren();
    if(!dashboard)return;
    const mode=$("adminSchoolRankingMode").value;
    const rows=mode==="views"?dashboard.school_views?.top:mode==="selected"?dashboard.top_selected:mode==="searched"?dashboard.top_searched:
      mode==="detailed"?dashboard.top_detailed:dashboard.game_schools;
    const field=mode==="views"?"views":mode==="played"?"plays":"hits";
    const term=$("adminSchoolRankingSearch").value.trim().toLocaleLowerCase("ko");
    const matched=(rows||[]).filter(x=>String(x.school_name||"").toLocaleLowerCase("ko").includes(term))
      .sort((a,b)=>(Number(b[field])||0)-(Number(a[field])||0));
    if(!matched.length){root.append(make("p","empty",term?"일치하는 학교가 없습니다.":"해당 기간에 저장된 학교별 기록이 없습니다."));return;}
    matched.forEach((v,i)=>{
      const row=make("div","rank-line");
      row.append(make("span","rank-number",String(i+1).padStart(2,"0")),
        make("span","rank-school",v.school_name||v.school_id||"학교 미등록"),
        make("span","rank-count",num(v[field])+"회"));root.append(row);
    });
  }
  function renderGames(){
    const root=$("adminGameCards");root.replaceChildren();
    const named=[["선생님배구","volleyball"],["험난한 교직생활","teacher_run"]];
    for(const [name,code] of named){
      const card=make("article","game-stat");card.append(make("h4","",name));
      const data=(dashboard?.games||[]).find(g=>g.game===code);
      const plays=Array.isArray(dashboard?.games)?(data?count127(data.plays):0):null;
      card.append(make("strong","game-value",plays===null?"미집계":num(plays)+"회"));
      if(plays===null||plays===0){card.append(make("p","help",plays===null?"게임 집계를 확인할 수 없습니다.":"선택 기간에 기록된 시작 세션이 없습니다. 완료율·평균 시간은 기록이 생성되면 표시됩니다."));root.append(card);continue;}
      const details=make("dl");
      for(const [k,v] of [["완료한 게임",count127(data?.completed)===null?"미집계":num(data.completed)+"회"],
        ["완료율",data?.completion_rate==null?"계산 불가":num(data.completion_rate)+"%"],
        ["완료 게임 평균 시간",data?.average_seconds==null?"기록 없음":num(data.average_seconds)+"초"]]){
        details.append(make("dt","",k),make("dd","",v));
      }
      card.append(details);root.append(card);
    }
    const list=$("adminGameDifficulty");list.replaceChildren();
    const rows=dashboard?.game_difficulty||[];
    if(!rows.length)list.append(make("p","empty","난이도별 기록이 없습니다."));
    rows.forEach(row=>list.append(make("span","pill",row.difficulty+" · "+num(row.plays)+"회")));
  }
  function renderScores(){
    const root=$("adminGameScores");root.replaceChildren();
    const now=Date.now();
    const today=new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Seoul"});
    const scores=(dashboard?.retained_game_scores||[]).filter(row=>{
      const t=Date.parse(row.created_at);
      if(!Number.isFinite(t))return false;
      if(period==="today")return new Date(t).toLocaleDateString("sv-SE",{timeZone:"Asia/Seoul"})===today;
      if(period==="7d")return now-t<=7*86400000;
      if(period==="30d")return now-t<=30*86400000;
      return true;
    }).sort((a,b)=>Number(b.score)-Number(a.score)).slice(0,15);
    if(!scores.length){root.append(make("p","empty","현재 기간에 보관된 최고점 기록이 없습니다."));return;}
    const names={volleyball:"선생님배구",volleyball_25:"선생님배구",teacher_run:"험난한 교직생활",teacher_run_retirement:"험난한 교직생활"};
    scores.forEach((v,i)=>{
      const line=make("div","rank-line");
      line.append(make("span","rank-number",i+1),
        make("span","rank-school",(names[v.game]||"게임")+" · "+(v.school_name||"학교 미등록")),
        make("span","rank-count",num(v.score)+"점"));root.append(line);
    });
  }
  function renderAudit(){
    const root=$("adminAudit");root.replaceChildren();
    const rows=dashboard?.security?.recent||[];
    if(!rows.length){root.append(make("p","empty","해당 기간에 관리자 감사 기록이 없습니다."));return;}
    rows.forEach(entry=>{
      const line=make("div","audit-line");
      const when=entry.occurred_at?new Date(entry.occurred_at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul",hour12:false}):"기록 시간 없음";
      line.append(make("span","event",String(entry.event_type)+" · "+String(entry.outcome)),make("time","muted",when));
      root.append(line);
    });
  }
  function showLiveTraffic(data){
    const count=count127(data?.active_browsers_5m);
    $("adminOnlineCount").textContent=Number.isSafeInteger(count)&&count>=0?num(count)+"명":"집계 확인 불가";
    const hourly=hourly127(data);
    drawVisit127("adminHourlyChart",hourly?.map(r=>({key:r.key,label:r.key+"시",full:r.key+"시",value:r.value,extra:r.description}))??null,"회","한국시간 · 선택 기간의 시간대별 페이지 방문 횟수 · 고유 방문자 수는 기존 API 미제공");
    const when=data?.as_of?new Date(data.as_of).toLocaleTimeString("ko-KR",{timeZone:"Asia/Seoul",hour12:false}):"시각 확인 불가";
    $("adminLiveAsOf").textContent="최근 갱신 "+when+" · 30초마다 자동 확인 · 동시 접속은 5분 활동 기준 추정치";
  }
  const perfPages={
    'index':'홈','search':'학교검색 Lv.0','search-lv1':'학교검색 Lv.1',
    'statistics':'학교비교','school-report':'학교 상세','result':'조사결과',
    'challenge':'챌린지','volleyball':'선생님배구','teacher-run':'험난한 교직생활'
  };
  const perfActions={
    'navigation':'페이지 로딩','school_search':'학교 검색',
    'school_selection':'학교 선택','compare_directory':'비교 목록'
  };
  function renderPerformance(data){
    const root=$("adminPerfRows");
    root.replaceChildren();
    if(!data||!Array.isArray(data.rows)){
      const line=make("tr"),cell=make("td","empty","측정 자료를 가져오지 못했습니다.");
      cell.colSpan=7;line.append(cell);root.append(line);
      $("adminPerfAsOf").textContent="속도 통계 확인 불가 · 다음 자동 갱신에서 재시도합니다.";
      return;
    }
    const rows=data.rows.filter(item=>item && typeof item.page==='string' &&
      typeof item.operation==='string' && Number.isSafeInteger(Number(item.samples)) &&
      Number(item.samples)>0);
    if(!rows.length){
      const line=make("tr"),cell=make("td","empty","아직 수집된 성능 표본이 없습니다.");
      cell.colSpan=7;line.append(cell);root.append(line);
    }
    const ms=value=>Number.isFinite(Number(value))&&value!=null?
      Math.round(Number(value)).toLocaleString("ko-KR")+"ms":"—";
    rows.sort((a,b)=>String(a.page).localeCompare(String(b.page))||
      String(a.operation).localeCompare(String(b.operation)));
    for(const item of rows){
      const row=make("tr");
      row.append(make("td","perf-page",perfPages[item.page]||item.page),
        make("td","",perfActions[item.operation]||item.operation),
        make("td","",num(item.samples)),
        make("td","",ms(item.p50_ms)),
        make("td","",ms(item.p90_ms)),
        make("td","",ms(item.p99_ms)));
      const rate=item.operation==='navigation'?"측정 안 함":
        (Number.isFinite(Number(item.failure_rate))?Number(item.failure_rate).toFixed(1)+"%":"—");
      row.append(make("td","perf-rate",rate));
      root.append(row);
    }
    const when=data.as_of?new Date(data.as_of).toLocaleTimeString("ko-KR",
      {timeZone:"Asia/Seoul",hour12:false}):"시각 확인 불가";
    $("adminPerfAsOf").textContent="최근 측정 갱신 "+when+
      " · 측정 표본 "+num(rows.reduce((sum,item)=>sum+Number(item.samples),0))+
      "건 · 적은 표본의 P99는 참고용";
  }
  function renderTelemetryHealth(data){
    // The retired quota guard no longer records decisions. Its zero counters
    // and hourly "insufficient" result cannot describe current visit ingestion.
    const value=data?.saved_visits_24h;
    const count=typeof value==="number"?value:
      typeof value==="string"&&/^\d+$/.test(value)?Number(value):NaN;
    const hasCount=Number.isSafeInteger(count)&&count>=0;
    const el=document.querySelector('[data-telemetry="saved_visits_24h"]');
    if(el)el.textContent=hasCount?num(count):"확인 불가";
    const status=$("adminTelemetryAsOf");
    const monitor=$("adminTelemetryHourlyStatus");
    if(!data||!hasCount){
      status.textContent="방문 저장 집계를 가져올 수 없습니다. 다음 갱신에서 재시도합니다.";
      monitor.textContent="수집 상태 확인 불가 · 조회 실패는 방문 저장 중단을 뜻하지 않습니다.";
      return;
    }
    const savedAt=Date.parse(data.latest_saved_visit||"");
    const last=Number.isFinite(savedAt)?
      new Date(savedAt).toLocaleString("ko-KR",{timeZone:"Asia/Seoul",hour12:false}):
      count===0?"지난 24시간 방문 저장 기록 없음":"저장 시각 확인 불가";
    status.textContent="최근 저장 방문: "+last;
    monitor.textContent=count===0?
      "최근 24시간 저장 기록 없음 · 방문이 없었던 경우와 수집 실패를 이 집계만으로 구분할 수 없습니다.":
      "최근 24시간 실제 저장 "+num(count)+"건 · 전체 수집 성공률이나 현재 접속자 수를 뜻하지 않습니다.";
  }
  async function refreshLiveTraffic(){
    if(document.hidden||$("adminDashboard").hidden)return;
    const seq=++liveSeq,requestedPeriod=period;
    const {data,error}=await auth.getSession();
    if(error||!data?.session?.access_token)throw Error("session_required");
    const response=await fetch(SUPABASE_URL+"/functions/v1/beagu-admin-dashboard-v1",{
      method:"POST",cache:"no-store",
      headers:{"Content-Type":"application/json","apikey":SUPABASE_PUBLISHABLE_KEY,
               "Authorization":"Bearer "+data.session.access_token},
      body:JSON.stringify({action:"live_traffic",period:requestedPeriod})
    });
    const payload=await response.json().catch(()=>({}));
    if(!response.ok||!payload.traffic)throw Error("traffic_unavailable");
    if(seq!==liveSeq||requestedPeriod!==period||$("adminDashboard").hidden)return;
    showLiveTraffic(payload.traffic);
    renderPerformance(payload.performance);
    renderTelemetryHealth(payload.telemetry_health);
    window.BeaguAdminPulse?.renderLive(payload.traffic,payload.performance,payload.telemetry_health);
  }
  function refreshLiveSafely(){
    const request=refreshLiveTraffic(),seq=liveSeq,requestedPeriod=period;
    void request.catch(()=>{
      if(seq!==liveSeq||requestedPeriod!==period||$("adminDashboard").hidden)return;
      $("adminLiveAsOf").textContent="실시간 통계를 갱신하지 못했습니다. 연결과 관리자 인증을 확인하세요.";
      $("adminOnlineCount").textContent="확인 불가";
      drawVisit127("adminHourlyChart",null,"회","");
      $("adminPerfAsOf").textContent="속도 통계를 갱신하지 못했습니다. 다음 갱신에서 재시도합니다.";
      renderTelemetryHealth(null);
      window.BeaguAdminPulse?.renderLive(null,null,null);
    });
  }
  function renderReferralFunnel(data){
    const root=$("adminReferralFunnelRows");
    root.replaceChildren();
    const status=$("adminReferralFunnelStatus");
    if(!data||!Array.isArray(data.rows)){
      const tr=make("tr"),td=make("td","empty","추천 링크 통계 조회 실패 · 다시 확인해 주세요.");
      td.colSpan=10;tr.append(td);root.append(tr);
      status.textContent="추천 링크 통계 서버를 확인하지 못했습니다.";
      return;
    }
    const term=$("adminReferralCodeSearch").value.trim().toLowerCase();
    const rows=data.rows.filter(x=>x&&typeof x.code==="string"&&
      x.code.toLowerCase().includes(term));
    if(!rows.length){
      const tr=make("tr"),td=make("td","empty",
        term?"해당하는 전용코드가 없습니다.":"전용 링크 발급 기록이 없습니다.");
      td.colSpan=10;tr.append(td);root.append(tr);
    }
    for(const x of rows){
      const tr=make("tr");
      for(const value of [
        x.code, num(x.opened),num(x.proof_issued),num(x.handoffs),
        num(x.form_events),num(x.credited),num(x.lifetime_valid),
        window.BeaguAdminPulse?.referralRatio(x.proof_issued,x.opened)??"확인 불가",
        window.BeaguAdminPulse?.referralRatio(x.form_events,x.handoffs)??"확인 불가",
        window.BeaguAdminPulse?.referralRatio(x.form_events,x.opened)??"확인 불가"
      ])tr.append(make("td","",value));
      root.append(tr);
    }
    const when=data.as_of?new Date(data.as_of).toLocaleString("ko-KR",
      {timeZone:"Asia/Seoul",hour12:false}):"시각 확인 불가";
    const note=data.period==="all"?" · 접속 기록은 최근 30일만":"";
    status.textContent="집계 "+when+" · "+num(rows.length)+"개 코드 표시(최대 200개 조회)"+note+
      " · 기간별 이벤트 수의 단순 비율이며 동일인 완료율이 아닙니다. 과거 접속 이력은 소급하지 않습니다.";
  }
  function renderMeasurement(data,total){
    const state=measurement127(data,total),ready=state.ready;
    const val=(n)=>Number.isSafeInteger(n)&&n>=0?num(n):'—';
    const pct=(n,d)=>Number.isFinite(n)&&d>0?(100*n/d).toFixed(1)+'%':'—';
    const set=(id,v)=>{const el=$(id);if(el)el.textContent=v;};
    set('adminMeasurementStatus',state.status);
    set('adminAiVisitors',ready?val(data.ai_visitors):'—');
    set('adminAiShare',ready?pct(data.ai_visitors,data.visitors):'—');
    set('adminMobileShare',ready&&Array.isArray(data.devices)?pct(data.devices.find(x=>x.device==='mobile')?.visits??0,data.visits):'—');
    set('adminMeasuredVisits',state.measured===null?'—':val(state.measured));
    const labels={chatgpt:'ChatGPT',gemini:'Gemini',claude:'Claude',perplexity:'Perplexity',copilot:'Copilot',mobile:'모바일',desktop:'데스크톱',tablet:'태블릿',unknown:'미확인',ios:'iOS/iPadOS',android:'Android',windows:'Windows',macos:'macOS',linux:'Linux',chromeos:'ChromeOS'};
    const label=x=>Object.hasOwn(labels,x)?labels[x]:String(x||'미확인');
    function rows(id,list,format){const root=$(id);if(!root)return;root.replaceChildren();if(!Array.isArray(list)||!list.length){root.append(make('p','empty','계측 기록 없음'));return;}for(const item of list.slice(0,366))root.append(make('p','subtle',format(item)));}
    const sourceRows=ready&&Array.isArray(data.ai_sources)?['chatgpt','gemini','claude','perplexity','copilot'].map(source=>data.ai_sources.find(x=>x.source===source)||(state.ai===0?{source,visits:0,visitors:0,devices:[]}:{source,visits:null,visitors:null,devices:[]})):[];
    rows('adminAiRows',sourceRows,x=>label(x.source)+' · '+val(x.visitors)+'명 / '+val(x.visits)+'회'+(x.devices?.length?' · '+x.devices.map(d=>label(d.device)+' '+val(d.visits)+'회').join(' · '):''));
    rows('adminDeviceRows',data?.devices,x=>label(x.device)+' · '+val(x.visitors)+'명 / '+val(x.visits)+'회 ('+pct(x.visits,data.visits)+') · 학교검색 페이지 방문 '+pct(x.search_visitors,x.visitors));
    rows('adminOsRows',data?.os,x=>label(x.os)+' · '+val(x.visitors)+'명 / '+val(x.visits)+'회');
    rows('adminAiPages',data?.pages,x=>String(x.page)+' · '+val(x.visits)+'회');
    rows('adminAiTrend',data?.trend,x=>String(x.day)+' · '+val(x.visits)+'회');
    rows('adminDevicePerf',data?.performance,x=>label(x.device)+' · '+(x.operation==='navigation'?'로딩':x.operation==='school_search'?'학교 검색':String(x.operation))+' · '+val(x.samples)+'표본 · 평균 '+(x.avg_ms==null?'—':val(x.avg_ms)+'ms')+' · 실패율 '+(x.operation==='navigation'?'측정 안 함':pct(x.failures,x.samples)));
  }
  document.querySelectorAll('[data-admin-open]').forEach(a=>a.addEventListener('click',()=>{const d=$(a.dataset.adminOpen)?.querySelector('details');if(d)d.open=true;}));
  // Only the new overview navigation gets this guard. Never unhide a role-gated section.
  $("adminOverview127")?.addEventListener("click",event=>{
    const link=event.target.closest?.('a[href^="#"]');
    if(!link)return;
    const target=$(link.getAttribute("href").slice(1));
    const status=$("adminOverview127Status");
    if(!target||target.closest("[hidden],[inert]")){
      event.preventDefault();
      if(status)status.textContent="현재 권한 또는 연결 상태에서는 이 기능을 열 수 없습니다.";
      return;
    }
    if(status)status.textContent="";
  });
  function formatReport127(data,period){
 if(!data||typeof data!=="object")return "통계를 확인하지 못했습니다.";
 const periods={today:"오늘(진행 중, 한국시간)", "7d":"최근 7일(이동 기간)","30d":"최근 30일(이동 기간)",all:"전체(수집 기간)"};
 const count=(v)=>Number.isSafeInteger(v)&&v>=0?v.toLocaleString("ko-KR"):"미확인";
 const date=typeof data.as_of==="string"?new Date(data.as_of):null;
 const stamp=date&&Number.isFinite(date.getTime())?date.toLocaleString("ko-KR",{timeZone:"Asia/Seoul",hour12:false}):"미확인";
 const ai=measurement127(data.measurement,data.site?.page_views),share=ai.share===null?"미확인":ai.share.toFixed(1)+"%";
 return ["배구지수 운영보고서","기간: "+(periods[period]||"미확인"),"집계 시각: "+stamp,
 "페이지 방문: "+count(data.site?.page_views),"추정 고유 방문자: "+count(data.site?.estimated_unique_visitors),
 "학교 검색 확정: "+count(data.search?.searches),"중복 제거 학교 조회: "+count(data.school_views?.total),
 "챌린지 신규 참여: "+count(data.challenge?.participants),"레벨2 승급: "+count(data.challenge?.level_2_upgrades),
 "AI 출처 확인 추정 방문자: "+count(ai.ai),"AI 비중(계측 방문자 기준): "+share, "AI 계측 상태: "+ai.status,
 "관리자 권한 거부: "+count(data.security?.access_denials),
 "구글폼즈 유입: 수집 준비 중 · 검색 키워드: 공식 도구에서 확인",
 "실제 조사 제출 전환율: 아직 제공하지 않음",
 "현재 접속 · 오류 시간대: 실시간 통계 및 성능 지표 참조",
 "AI 인용률이나 설문 제출 수로 해석하지 않습니다."].join("\n");
}
  function clearReport127(message){const el=$("adminReport127Text");if(el)el.textContent=message;$("adminReport129Cards")?.replaceChildren();if($("adminReport129Status"))$("adminReport129Status").textContent=message;}
  function renderReport129(data){
    clearReport127(formatReport127(data,period));
    const root=$("adminReport129Cards"),status=$("adminReport129Status");
    if(!root||!status)return;
    const periods={today:"오늘(진행 중)","7d":"최근 7일","30d":"최근 30일",all:"전체"};
    const date=new Date(data.as_of);status.textContent=(periods[period]||"선택 기간")+" · "+(Number.isFinite(date.getTime())?date.toLocaleString("ko-KR",{timeZone:"Asia/Seoul",hour12:false}):"집계 시각 미확인");
    const ai=measurement127(data.measurement,data.site?.page_views);
    for(const [label,value,unit] of [["페이지 방문",data.site?.page_views,"회"],["추정 고유 방문자",data.site?.estimated_unique_visitors,"명"],["학교 검색 확정",data.search?.searches,"회"],["중복 제거 학교 조회",data.school_views?.total,"회"],["챌린지 신규 참여",data.challenge?.participants,"건"],["레벨2 승급",data.challenge?.level_2_upgrades,"건"],["AI 출처 확인",ai.ai,"명"],["관리자 권한 거부",data.security?.access_denials,"건"]]){
      const card=make("article");card.append(make("small","",label),make("strong","",count127(value)===null?"미집계":num(value)+unit));root.append(card);
    }
  }
  $("adminUtmCopy129")?.addEventListener("click",async()=>{
    const status=$("adminUtmStatus129"),source=$("adminUtm129");
    if(!status||!source||$("adminDashboard").hidden)return;
    try{await navigator.clipboard.writeText(source.textContent.trim());status.textContent="주소 복사 완료 · 수집기는 아직 비활성입니다.";}
    catch{status.textContent="자동 복사가 불가능합니다. 주소를 길게 눌러 복사하세요.";}
  });
  function displayDashboard(data){
    dashboard=data;
    renderReport129(data);
    renderMeasurement(data.measurement,data.site?.page_views);
    for(const [name,object] of [["site",data.site],["search",data.search],["view",data.school_views],
      ["level",data.levels],["challenge",data.challenge],["security",data.security]])fill(name,object);
    renderVisitTrend127(data);
    renderChart("adminSearchChart",data.search_trend,"searches");
    renderChart("adminGameChart",data.game_trend,"plays");
    renderRanks();renderGames();renderScores();renderAudit();renderReferralFunnel(data.referral_funnel);
    window.BeaguAdminPulse?.renderDashboard(data,period);
    $("adminDataAsOf").textContent="집계 시각: "+new Date(data.as_of).toLocaleString("ko-KR",{timeZone:"Asia/Seoul",hour12:false})+" · 개인정보 비표시";
  }
  async function loadMetrics(){
    const seq=++requestSeq;
    liveSeq++;dashboard=null;window.BeaguAdminPulse?.clear();
    for(const id of ["adminVisitChart","adminHourlyChart","adminSearchChart","adminGameChart"]){delete $(id).dataset.selected;$(id).replaceChildren(make("p","empty","집계 확인 중"));}
    fill("search",null);fill("view",null);$("adminGameCards").replaceChildren(make("p","empty","게임 집계 확인 중"));
    renderMeasurement(null);
    $("adminDataAsOf").textContent="통계를 불러오는 중입니다.";
    clearReport127("선택 기간 통계를 불러오는 중입니다. 실패 시 이전 수치를 표시하지 않습니다.");
    try{
    const {data,error}=await auth.getSession();
    if(error||!data?.session?.access_token)throw new Error("session_required");
    const response=await fetch(SUPABASE_URL+"/functions/v1/beagu-admin-dashboard-v1",{
      method:"POST",cache:"no-store",
      headers:{"Content-Type":"application/json","apikey":SUPABASE_PUBLISHABLE_KEY,"Authorization":"Bearer "+data.session.access_token},
      body:JSON.stringify({action:"dashboard",period})
    });
    const payload=await response.json().catch(()=>({}));
    if(!response.ok){const ex=new Error(payload.error||"dashboard_unavailable");ex.status=response.status;throw ex;}
    if(seq!==requestSeq||$("adminDashboard").hidden)return;
    if(!payload.analytics||typeof payload.analytics!=="object")throw Error("invalid_response");
    displayDashboard(payload.analytics);
    refreshLiveSafely();
    }catch(error){
      if(seq!==requestSeq||$("adminDashboard").hidden)return;
      drawVisit127("adminVisitChart",null,"명","");drawVisit127("adminHourlyChart",null,"회","");
      renderMeasurement(null);clearReport127("통계 조회 실패 · 미집계");drawVisit127("adminSearchChart",null,"회","");drawVisit127("adminGameChart",null,"회","");renderGames();
      $("adminDataAsOf").textContent="통계 조회 실패 · 이전 수치와 구분";
      throw error;
    }
  }
  document.querySelectorAll("[data-period]").forEach(button=>button.addEventListener("click",async()=>{
    period=button.dataset.period;
    document.querySelectorAll("[data-period]").forEach(btn=>btn.setAttribute("aria-pressed",String(btn===button)));
    try{await loadMetrics()}catch{warn(errMessage);}
  }));
  document.querySelectorAll("[data-scale]").forEach(button=>button.addEventListener("click",()=>{
    scale=button.dataset.scale;
    document.querySelectorAll("[data-scale]").forEach(btn=>btn.setAttribute("aria-pressed",String(btn===button)));
    if(dashboard){
      renderVisitTrend127(dashboard);
      renderChart("adminSearchChart",dashboard.search_trend,"searches");
      renderChart("adminGameChart",dashboard.game_trend,"plays");
    }
  }));
  $("adminSchoolRankingMode").addEventListener("change",renderRanks);
  $("adminSchoolRankingSearch").addEventListener("input",renderRanks);
  $("adminReferralCodeSearch").addEventListener("input",()=>{
    if(dashboard)renderReferralFunnel(dashboard.referral_funnel);
  });
  $("adminReferralFunnelReload").addEventListener("click",()=>{
    void loadMetrics().catch(()=>{$("adminReferralFunnelStatus").textContent=
      "새로고침 실패 · 관리자 인증 또는 서버 연결을 확인해 주세요.";});
  });
  async function authorized() {
    const proof = await gate("verify");
    if (!proof.permitted || !proof.mfa_verified) throw new Error("mfa_required");
    $("adminPassword").value = "";
    $("adminTotp").value = "";
    show("adminDashboard", "관리자 인증 완료 · 권한: " + proof.role);
    const hash=window.location.hash||"";
    setTab(hash.startsWith("#adminReview2026Section")?"2026":"overview");
    void loadLiveRelease();
    window.Beagu2026ReviewAdmin?.mount(proof.role);
     window.BeaguCivicAdmin?.mount(proof.role);
    window.BeaguMembersAdmin?.mount(proof.role);
    window.BeaguHomeNoticeAdmin?.mount(proof.role);
    window.BeaguCultureBoardAdmin?.mount(proof.role);
    window.BeaguLinkRoutingAdmin?.mount(proof.role);
    window.BeaguLinkInflowAdmin?.mount(proof.role);
    await loadMetrics();
    if(liveTimer===null)liveTimer=window.setInterval(()=>{
      if(!document.hidden&&!$("adminDashboard").hidden)refreshLiveSafely();
    },30000);
  }
  document.addEventListener("visibilitychange",()=>{
    if(!document.hidden&&!$("adminDashboard").hidden)refreshLiveSafely();
  });
  async function chooseFactor() {
    const {data, error} = await auth.mfa.listFactors();
    if (error) throw error;
    const verified = (data?.totp || []).filter(f => f.status === "verified");
    $("adminQrWrap").hidden = true;
    $("adminEnroll").hidden = verified.length > 0;
    $("adminMfaForm").hidden = verified.length === 0;
    activeFactorId = verified[0]?.id || "";
    $("adminMfaIntro").textContent = verified.length
      ? "등록된 인증 앱에서 생성된 6자리 코드를 입력해 주세요."
      : "관리자 접근에는 인증 앱 등록이 필요합니다. 인증 앱 등록하기를 눌러 진행하세요.";
    show("adminMfa", "2단계 인증을 완료해야 관리자 화면에 접근할 수 있습니다.");
  }
  async function restore() {
    const {data} = await auth.getSession();
    if (!data?.session) {
      show("adminLogin", "관리자 계정으로 로그인해 주세요.");
      return;
    }
    try {
      const status = await gate("status");
      if (!status.permitted) throw new Error("access_denied");
      if (status.mfa_required) await chooseFactor();
      else await authorized();
    } catch (error) {
      if (error.status === 401 || error.status === 403 || error.message === "access_denied") {
        await auth.signOut();
        show("adminLogin", "관리자 계정으로 로그인해 주세요. 계정의 권한을 확인할 수 없습니다.", true);
      } else {
        show("adminLogin", "인증 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.", true);
      }
    }
  }
  $("adminLoginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (pending) return;
    busy(true);
    try {
      const email = $("adminEmail").value.trim();
      const password = $("adminPassword").value;
      const { error } = await auth.signInWithPassword({email,password});
      $("adminPassword").value = "";
      if (error) throw new Error("invalid_credentials");
      await restore();
    } catch (error) {
      warn(error.message === "invalid_credentials"
        ? "이메일 또는 비밀번호를 확인해 주세요."
        : "로그인할 수 없습니다. 관리자 권한이나 인증 설정을 확인해 주세요.");
    } finally { busy(false); }
  });
  $("adminEnroll").addEventListener("click", async () => {
    if (pending) return;
    busy(true);
    try {
      const {data,error} = await auth.mfa.enroll({factorType:"totp",friendlyName:"배구지수 관리자"});
      if (error || !data?.id) throw error || Error("enroll_failed");
      activeFactorId = data.id;
      const qr = data.totp?.qr_code || "";
      if (!qr.startsWith("data:image/svg+xml")) throw Error("invalid_qr");
      $("adminQr").src = qr;
      $("adminQrWrap").hidden = false;
      $("adminEnroll").hidden = true;
      $("adminMfaForm").hidden = false;
      notice.textContent = "인증 앱에 등록한 뒤 표시된 6자리 코드를 입력해 주세요.";
      notice.classList.remove("error");
    } catch { warn("인증 앱을 등록할 수 없습니다. 관리자에게 설정을 확인해 주세요."); }
    finally { busy(false); }
  });
  $("adminMfaForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (pending) return;
    const code = $("adminTotp").value.trim();
    if (!/^[0-9]{6}$/.test(code) || !activeFactorId) {
      warn("인증 앱의 6자리 숫자를 입력해 주세요.");return;
    }
    busy(true);
    try {
      const {error} = await auth.mfa.challengeAndVerify({factorId:activeFactorId,code});
      if (error) throw error;
      await authorized();
    } catch {
      $("adminTotp").value = "";
      warn("2단계 인증이 완료되지 않았습니다. 코드를 확인하고 다시 시도해 주세요.");
    } finally {busy(false);}
  });
  $("adminPasswordChangeForm").addEventListener("submit",async event=>{
    event.preventDefault();
    if(pending)return;
    const first=$("adminNewPassword"),second=$("adminConfirmPassword"),status=$("adminPasswordFeedback");
    const password=first.value;
    if(password.length<16||password!==second.value){
      status.textContent="16자 이상인 같은 비밀번호를 두 칸에 입력해 주세요.";
      return;
    }
    busy(true);status.textContent="변경 요청 중입니다.";
    try{
      await gate("verify");
      const {error}=await auth.updateUser({password});
      if(error)throw error;
      status.textContent="비밀번호가 변경되었습니다. 다음 로그인부터 새 비밀번호를 사용하세요.";
      first.value="";second.value="";
    }catch{
      status.textContent="비밀번호를 변경하지 못했습니다. 다시 인증한 뒤 시도해 주세요.";
      first.value="";second.value="";
    }finally{busy(false);}
  });

  async function logout() {
    if (pending) return;
    busy(true);
    try {
      await auth.signOut();
      activeFactorId = "";
      dashboard=null;requestSeq++;renderMeasurement(null);window.BeaguAdminPulse?.clear();
      $("adminReferralFunnelRows").replaceChildren();
      $("adminReferralFunnelStatus").textContent="인증 후 표시됩니다.";
      $("adminReferralCodeSearch").value="";
      window.Beagu2026ReviewAdmin?.reset();
       window.BeaguCivicAdmin?.reset();
      window.BeaguMembersAdmin?.reset();
      $("adminPassword").value = "";
      $("adminTotp").value = "";
      $("adminQrWrap").hidden = true;
      show("adminLogin", "로그아웃했습니다.");
    } finally {busy(false);}
  }
  $("adminLogout").addEventListener("click", logout);
  $("adminMfaLogout").addEventListener("click", logout);
  void restore();
})();
