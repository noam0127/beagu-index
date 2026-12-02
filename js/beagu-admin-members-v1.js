/* Admin member directory. Browser holds no service-role credentials. */
(() => {
  "use strict";
  const api = SUPABASE_URL + "/functions/v1/beagu-admin-members-v1";
  const $ = id => document.getElementById(id);
  let ready = false, role = "", search = "", page = 1;
  let total = 0, pageSize = 20, selectedId = "", serial = 0, pending = false;
  const text = (id, value) => { $(id).textContent = value; };
  const node = (tag, cls, value) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (value != null) e.textContent = String(value);
    return e;
  };
  const date = value => {
    if (!value) return "기록 없음";
    const parsed = new Date(value);
    return Number.isNaN(parsed.valueOf()) ? "기록 없음" :
      parsed.toLocaleString("ko-KR", {timeZone:"Asia/Seoul",hour12:false});
  };
  function smsStatus(item) {
    if (item.sms_status === "consented")
      return item.sms_phone_verified ? "수신 동의 · 번호 확인" : "수신 동의 · 번호 미인증";
    if (item.sms_status === "withdrawn") return "동의 철회";
    if (item.sms_status === "not_consented") return "동의 안 함";
    return "동의 기록 없음";
  }
  async function request(action, args = {}) {
    const {data, error} = await supabaseClient.auth.getSession();
    if (error || !data?.session?.access_token) throw new Error("session_required");
    const response = await fetch(api, {
      method:"POST", cache:"no-store",
      headers: {
        "Content-Type":"application/json",
        "apikey":SUPABASE_PUBLISHABLE_KEY,
        "Authorization":"Bearer " + data.session.access_token,
      },
      body:JSON.stringify({action,...args}),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) {
      const err = new Error(result.error || "member_service_unavailable");
      err.status = response.status;
      throw err;
    }
    return result.data;
  }

  // Read-only founding supporter candidates. No assignment or access-level changes.
  function foundersPanel() {
    let panel = $("adminFoundingCandidates");
    if (panel) return panel;
    panel = node("section","ranking-card");
    panel.id = "adminFoundingCandidates";
    panel.hidden = true;
    const heading = node("h4","","창립 서포터 후보 · 최초 이메일 등록");
    const message = node("p","subtle","관리자 인증 후 조회합니다.");
    message.id = "adminFoundingStatus";
    message.setAttribute("role","status");
    const rows = node("div");
    rows.id = "adminFoundingRows";
    panel.append(heading,message,rows);
    $("adminFoundersMount").append(panel);
    return panel;
  }
  function clearFounders(message, visible) {
    const panel = foundersPanel();
    panel.hidden = !visible;
    $("adminFoundingRows").replaceChildren();
    text("adminFoundingStatus",message);
  }
  function validFounders(data) {
    if (data?.state !== "review_required" || !Array.isArray(data.candidates) ||
        data.candidates.length !== 2) return false;
    const [a,b] = data.candidates;
    const valid = (r,i) => r && r.ordinal === i &&
      typeof r.id === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r.id) &&
      typeof r.registered_at === "string" && Number.isFinite(Date.parse(r.registered_at));
    return valid(a,1) && valid(b,2) && a.id.toLowerCase() !== b.id.toLowerCase() &&
      Date.parse(a.registered_at) < Date.parse(b.registered_at);
  }
  async function refreshFounders(seq) {
    if (role !== "owner") { clearFounders("",false); return; }
    clearFounders("최초 등록 기록 확인 중",true);
    try {
      const data = await request("founding_candidates");
      if (seq !== serial || role !== "owner") return;
      if (!validFounders(data)) {
        clearFounders("후보를 확정할 수 없습니다. 등록 기록을 검토해 주세요.",true);
        return;
      }
      const rows = $("adminFoundingRows");
      for (const member of data.candidates) {
        const line = node("div","admin-member-detail-line");
        const label = node("strong","","창립 서포터 " + String(member.ordinal).padStart(3,"0") + "호 후보");
        const info = node("span","",date(member.registered_at) + " · 인증 완료 · 이메일 광고 동의 미확인");
        const button = node("button","secondary member-mini-action","기존 회원 상세");
        button.type = "button";
        button.addEventListener("click",() => { if (role === "owner") { $("adminMemberManagement").querySelector("details").open=true; void showDetail(member.id); $("adminMemberDetailPanel").scrollIntoView({block:"nearest"}); } });
        line.append(label,info,button);
        rows.append(line);
      }
      text("adminFoundingStatus","후보 2명 · S+ 미부여 · 테스트 계정 및 등록 이력 검토 필요");
    } catch {
      if (seq !== serial || role !== "owner") return;
      clearFounders("후보 조회 불가 · 서버 기능 승인 및 적용 필요",true);
    }
  }


  let participationSerial=0, participationPage=1, participationSearch=null;
  const participationMetrics=[
    ["issued_codes","누적 발급 코드"],["device_claim_codes","기기 연결 기록"],
    ["linked_codes","추천 프로필 연결"],["retained_session_codes","보존 인증 세션 연결"],
    ["issued_links","추천 프로필 발급"],["disabled_links","비활성 추천 프로필"],
    ["lv2_profiles","현재 Lv.2 프로필"],["upgrade_records","승급 기록"],
    ["valid_referrals","누적 인정 추천"],["credited_events","인정 판정 이벤트"],
    ["already_upgraded_events","기승급 추천 이벤트"],["pending_events","품질 검토 대기 판정"],
    ["same_device_events","동일 기기 판정"],["open_events","링크 진입 이벤트"],
    ["proof_events","추천 증명 발급"],["handoff_events","설문 이동 시도"]
  ];
  function parseParticipantSearch(value) {
    const term=String(value).trim();
    if(!term)return null;
    if(!/^[0-9]{1,16}$/.test(term))throw new Error('invalid_participant_no');
    const n=Number(term);
    if(!Number.isSafeInteger(n)||n<1)throw new Error('invalid_participant_no');
    return n;
  }
  function validParticipation(d,page,participantNo=null) {
    return d && d.page===page && d.participant_no===participantNo && d.page_size===25 &&
      Number.isSafeInteger(d.matched_codes)&&d.matched_codes>=0&&d.matched_codes<=d.issued_codes&&
      (participantNo===null||d.matched_codes<=1)&&
      typeof d.as_of==="string" && Number.isFinite(Date.parse(d.as_of)) &&
      participationMetrics.every(([k])=>Number.isSafeInteger(d[k])&&d[k]>=0) &&
      Array.isArray(d.rows) && d.rows.length===Math.max(0,Math.min(25,d.matched_codes-(page-1)*25)) &&
      d.rows.every((r,i)=>r&&Number.isSafeInteger(r.participant_no)&&r.participant_no>0 &&
        (i===0||r.participant_no>d.rows[i-1].participant_no) &&
        typeof r.issued_at==="string"&&Number.isFinite(Date.parse(r.issued_at)) &&
        (participantNo===null||r.participant_no===participantNo) &&
        ["linked","retained_session","device_claim"].every(k=>typeof r[k]==="boolean") &&
        ["device_claimed_at","first_retained_session_at","last_retained_session_at","referral_issued_at","upgraded_at"].every(k=>r[k]===null||(typeof r[k]==="string"&&Number.isFinite(Date.parse(r[k])))) &&
        Number.isSafeInteger(r.retained_session_count)&&r.retained_session_count>=0&&
        Number.isSafeInteger(r.unexpired_session_count)&&r.unexpired_session_count>=0&&r.unexpired_session_count<=r.retained_session_count&&
        r.retained_session===(r.retained_session_count>0)&&r.device_claim===(r.device_claimed_at!==null)&&r.linked===(r.referral_issued_at!==null)&&
        (r.retained_session_count===0)===(r.first_retained_session_at===null)&&
        (r.retained_session_count===0)===(r.last_retained_session_at===null));
  }
  async function refreshParticipation(page=1,participantNo=participationSearch) {
    const root=$("adminParticipationSnapshot"),seq=++participationSerial;
    root.replaceChildren();root.hidden=role!=="owner";
    if(root.hidden)return;
    root.append(node("p","subtle","참여관리 기록 조회 중"));
    try {
      const d=await request("participation_snapshot",{page,participant_no:participantNo});
      if(seq!==participationSerial||role!=="owner")return;
      if(!validParticipation(d,page,participantNo))throw new Error("invalid_snapshot");
      participationPage=page;participationSearch=participantNo;root.replaceChildren();
      const grid=node("div","metrics");
      for(const [key,label] of participationMetrics){
        const card=node("article");card.append(node("h4","",label),node("strong","",d[key].toLocaleString("ko-KR")));grid.append(card);
      }
      root.append(grid,node("p","subtle","전체 보존 기록 · "+date(d.as_of)+" · 보존 세션 없음은 미사용을 뜻하지 않습니다. 이벤트 수는 고유 인원이나 설문 제출 건수가 아닙니다."));
      const details=node("details","ranking-card admin-review-disclosure");
      details.append(node("summary","","참여코드 발급대장 · "+page+"쪽 / "+Math.max(1,Math.ceil(d.matched_codes/25))+"쪽"));
      const form=node("form","admin-members-pagination"),searchLabel=node("label","","참여번호 검색 "),field=node("input"),go=node("button","secondary","검색"),clear=node("button","secondary","전체");
      field.type="search";field.inputMode="numeric";field.maxLength=16;field.placeholder="참여번호";field.value=participantNo===null?"":String(participantNo);field.autocomplete="off";
      searchLabel.append(field);go.type="submit";clear.type="button";form.append(searchLabel,go,clear);
      form.addEventListener("submit",e=>{e.preventDefault();try{const n=parseParticipantSearch(field.value);field.setCustomValidity("");if(role==="owner")void refreshParticipation(1,n);}catch{field.setCustomValidity("양의 정수 참여번호를 입력하세요.");field.reportValidity();}});
      field.addEventListener("input",()=>field.setCustomValidity(""));
      clear.addEventListener("click",()=>{if(role==="owner")void refreshParticipation(1,null);});
      details.append(form,node("p","subtle","검색 결과 "+d.matched_codes.toLocaleString("ko-KR")+"개 · 참여번호만 검색하며 코드 원문은 표시하지 않습니다."));
      const scroll=node("div","admin-members-scroll");
      const table=node("table","admin-members-table"),head=node("thead"),tr=node("tr"),body=node("tbody");
      for(const label of ["참여번호","발급 시각","기기 연결","추천 연결","보존 인증 세션","사용 이력"]){const th=node("th","",label);th.scope="col";tr.append(th);}
      head.append(tr);
      for(const r of d.rows){
        const line=node("tr");
        for(const v of [r.participant_no,date(r.issued_at),r.device_claim?"기록 있음":"기록 없음",r.linked?"연결":"연결 기록 없음",r.retained_session_count+"건"])line.append(node("td","",v));
        const cell=node("td"),history=node("details");
        history.append(node("summary","","상세"));
        for(const [label,value] of [["기기 최초 연결",r.device_claimed_at],["보존 세션 최초",r.first_retained_session_at],["보존 세션 최근",r.last_retained_session_at],["추천 프로필 발급",r.referral_issued_at],["승급 기록",r.upgraded_at]])history.append(node("p","subtle",label+": "+(value===null?"기록 없음":date(value))));
        history.append(node("p","subtle","미만료 보존 세션 "+r.unexpired_session_count+"건 · 현재 접속 여부 아님"));cell.append(history);line.append(cell);body.append(line);
      }
      if(!d.rows.length){const empty=node("tr"),cell=node("td","subtle","해당 참여번호의 발급 기록이 없습니다.");cell.colSpan=6;empty.append(cell);body.append(empty);}
      table.append(head,body);scroll.append(table);details.append(scroll);
      const controls=node("div","admin-members-pagination");
      for(const [label,target,disabled] of [["이전",page-1,page<=1],["다음",page+1,page*25>=d.matched_codes],["새로고침",page,false]]){
        const b=node("button","secondary",label);b.type="button";b.disabled=disabled;b.addEventListener("click",()=>{if(role==="owner")void refreshParticipation(target,participantNo);});controls.append(b);
      }
      details.append(controls);details.open=true;root.append(details);
    }catch{
      if(seq!==participationSerial||role!=="owner")return;
      root.replaceChildren(node("p","subtle","참여관리 조회 불가 · 서버 승인 및 연결 확인 필요"));
      const retry=node("button","secondary","다시 조회");retry.type="button";retry.addEventListener("click",()=>void refreshParticipation(page,participantNo));root.append(retry);
    }
  }

  function status(message, error = false) {
    text("adminMembersStatus", message);
    $("adminMembersStatus").classList.toggle("admin-members-error", error);
  }
  function showRows(rows) {
    const body = $("adminMembersRows");
    body.replaceChildren();
    if (!rows.length) {
      const tr = node("tr"), td = node("td", "empty", "해당하는 회원이 없습니다.");
      td.colSpan = 6;
      tr.append(td);body.append(tr);return;
    }
    for (const member of rows) {
      const tr = node("tr");
      const email = node("td");
      email.append(node("strong", "member-email", member.email || "이메일 없음"),
        node("small", "member-id", member.id));
      const memberType = member.is_admin ? "관리자" : "일반 회원";
      tr.append(email, node("td", "", memberType),
        node("td", "", member.email_confirmed ? "인증 완료" : "이메일 미인증"),
        node("td", "", member.lv2_account_linked ? "연결됨" : "미연결"),
        node("td", "", member.is_suspended ? "이용 정지" : "정상"));
      const action = node("td");
      const button = node("button", "secondary member-mini-action", "상세");
      button.type = "button";
      button.addEventListener("click", () => { void showDetail(member.id); });
      action.append(button);tr.append(action);
      body.append(tr);
    }
  }
  async function refresh() {
    if (!role) return;
    const seq = ++serial;
    void refreshFounders(seq);
    status("회원 목록을 불러오는 중입니다.");
    $("adminMembersPrev").disabled = true;
    $("adminMembersNext").disabled = true;
    try {
      const data = await request("list", {page,search});
      if (seq !== serial || !role) return;
      total = data.total_matches;
      pageSize = data.page_size;
      text("adminMembersTotal", Number(data.total_users_scanned).toLocaleString("ko-KR"));
      text("adminMembersAdminCount", Number(data.total_admins_scanned).toLocaleString("ko-KR"));
      text("adminMembersUnconfirmed", Number(data.unconfirmed_scanned).toLocaleString("ko-KR"));
      text("adminMembersSuspended", Number(data.suspended_scanned).toLocaleString("ko-KR"));
      showRows(data.rows || []);
      const pages = Math.max(1, Math.ceil(total / pageSize));
      text("adminMembersPage", page + " / " + pages);
      $("adminMembersPrev").disabled = page <= 1;
      $("adminMembersNext").disabled = page >= pages;
      const scanned = Number(data.total_users_scanned).toLocaleString("ko-KR");
      status(total.toLocaleString("ko-KR") + "명 검색됨 · 인증 계정 " + scanned + "개 조회" +
        (data.truncated ? " · 대량 계정의 일부만 검색됨" : "") +
        " · 참여코드 발급자 수와는 다릅니다.");
    } catch {
      if (seq !== serial || !role) return;
      showRows([]);
      status("회원 목록을 불러오지 못했습니다. 관리자 인증 상태 또는 연결을 확인해 주세요.", true);
    }
  }
  function row(label, value) {
    const line = node("div","admin-member-detail-line");
    line.append(node("dt","",label),node("dd","",value));
    return line;
  }
  function populateDetails(info) {
    const panel = $("adminMemberDetailPanel"), root = $("adminMemberDetail");
    root.replaceChildren();
    const member = info.profile;
    const dl = node("dl","admin-member-details");
    dl.append(
      row("이메일", member.email || "기록 없음"),
      row("회원 ID", member.id),
      row("계정 유형", member.is_admin ? "관리자 · " + member.admin_role : "일반 회원"),
      row("이메일 인증", member.email_confirmed ? "완료" : "미완료"),
      row("계정 생성", date(member.created_at)),
      row("최근 로그인", date(member.last_sign_in_at)),
      row("계정 상태", member.is_suspended ? "이용 정지 · " + date(member.banned_until) + "까지" : "정상"),
      row("Lv2 계정 연결", member.lv2_account_linked ? "연결 완료 · " + date(member.lv2_linked_at) : "연결 기록 없음"),
      row("문자 안내", smsStatus(member))
    );
    root.append(dl);
    const logTitle = node("h5","","최근 회원 관리 기록");
    root.append(logTitle);
    const history = info.moderation_history || [];
    if (!history.length) root.append(node("p","subtle","기록 없음"));
    else for (const event of history) {
      const details = event.details || {};
      root.append(node("p","admin-member-history",
        date(event.occurred_at) + " · " + event.event_type +
        (typeof details.reason === "string" ? " · 사유: " + details.reason : "")));
    }
    const canModerate = role === "owner" && !member.is_admin;
    $("adminMemberModeration").hidden = !canModerate;
    $("adminMemberSuspend24").hidden = member.is_suspended;
    $("adminMemberSuspend7").hidden = member.is_suspended;
    $("adminMemberRestore").hidden = !member.is_suspended;
    text("adminMemberActionStatus",canModerate
      ? "정지는 새 로그인에 적용됩니다. 이미 발급된 세션·참여코드까지 즉시 무효화하지 않습니다."
      : "계정 상태를 조회할 수 있습니다. 관리자 계정은 이 메뉴에서 정지할 수 없습니다.");
    panel.hidden = false;
  }
  async function showDetail(id) {
    selectedId = id;
    $("adminMemberDetailPanel").hidden = false;
    text("adminMemberActionStatus","회원 상세 정보를 확인하는 중입니다.");
    try {
      const info = await request("detail",{user_id:id});
      if (!role || selectedId !== id) return;
      populateDetails(info);
    } catch {
      if (selectedId === id)
        text("adminMemberActionStatus","상세 정보를 불러오지 못했습니다. 다시 시도해 주세요.");
    }
  }
  async function moderate(operation) {
    if (pending || role !== "owner" || !selectedId) return;
    const reason = $("adminMemberReason").value.trim();
    if (reason.length < 8 || reason.length > 200) {
      text("adminMemberActionStatus","처리 사유를 8~200자로 입력해 주세요.");return;
    }
    const label = operation === "suspend_24h" ? "24시간 정지" :
      operation === "suspend_7d" ? "7일 정지" : "정지 해제";
    if (!window.confirm("선택한 회원에 대해 '" + label + "' 작업을 실행할까요?")) return;
    pending = true;
    for (const button of document.querySelectorAll("[data-member-operation]")) button.disabled = true;
    text("adminMemberActionStatus",label + " 처리 중입니다.");
    try {
      await request("moderate", {user_id:selectedId,operation,reason});
      $("adminMemberReason").value = "";
      await showDetail(selectedId);
      await refresh();
      text("adminMemberActionStatus",label + " 처리 완료 · 감사 기록 저장");
    } catch {
      text("adminMemberActionStatus","처리를 확인하지 못했습니다. 상태 및 감사 기록을 다시 조회해 주세요.");
    } finally {
      pending = false;
      for (const button of document.querySelectorAll("[data-member-operation]")) button.disabled = false;
    }
  }
  function prepareListeners() {
    if (ready) return;
    ready = true;
    $("adminMembersSearchForm").addEventListener("submit", event => {
      event.preventDefault();search = $("adminMembersSearch").value.trim();page = 1;
      selectedId = "";$("adminMemberDetailPanel").hidden = true;
      void refresh();
    });
    $("adminMembersClear").addEventListener("click", () => {
      $("adminMembersSearch").value = "";search = "";page = 1;
      selectedId = "";$("adminMemberDetailPanel").hidden = true;
      void refresh();
    });
    $("adminMembersReload").addEventListener("click",() => {void refresh();});
    $("adminMembersPrev").addEventListener("click",() => {
      if (page <= 1) return;page--;void refresh();
    });
    $("adminMembersNext").addEventListener("click",() => {
      if (page * pageSize >= total) return;page++;void refresh();
    });
    $("adminMemberClose").addEventListener("click",() => {
      selectedId = "";$("adminMemberDetailPanel").hidden = true;
    });
    document.querySelectorAll("[data-member-operation]").forEach(button => {
      button.addEventListener("click",()=>{void moderate(button.dataset.memberOperation);});
    });
  }
  function mount(adminRole) {
    role = String(adminRole || "");
    participationPage=1;participationSearch=null;
    void refreshParticipation(1,null);
    prepareListeners();
    page = 1;search = "";selectedId = "";
    $("adminMembersSearch").value = "";
    $("adminMemberDetailPanel").hidden = true;
    void refresh();
  }
  function reset() {
    role = "";serial++;selectedId = "";page = 1;search = "";total = 0;
    clearFounders("",false);
    participationSerial++;participationPage=1;participationSearch=null;
    $("adminParticipationSnapshot").replaceChildren();$("adminParticipationSnapshot").hidden=true;
    $("adminMemberDetail").replaceChildren();
    $("adminMemberDetailPanel").hidden = true;
    $("adminMembersRows").replaceChildren();
    for (const id of ["adminMembersTotal","adminMembersAdminCount",
      "adminMembersUnconfirmed","adminMembersSuspended"]) text(id,"—");
    status("관리자 인증 후 표시됩니다.");
  }
  window.BeaguMembersAdmin = {mount,reset};
})();
