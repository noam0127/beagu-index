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
    $("adminMemberManagement").querySelector(".admin-member-metrics").after(panel);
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
        button.addEventListener("click",() => { if (role === "owner") void showDetail(member.id); });
        line.append(label,info,button);
        rows.append(line);
      }
      text("adminFoundingStatus","후보 2명 · S+ 미부여 · 테스트 계정 및 등록 이력 검토 필요");
    } catch {
      if (seq !== serial || role !== "owner") return;
      clearFounders("후보 조회 불가 · 서버 기능 승인 및 적용 필요",true);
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
    prepareListeners();
    page = 1;search = "";selectedId = "";
    $("adminMembersSearch").value = "";
    $("adminMemberDetailPanel").hidden = true;
    void refresh();
  }
  function reset() {
    role = "";serial++;selectedId = "";page = 1;search = "";total = 0;
    clearFounders("",false);
    $("adminMemberDetail").replaceChildren();
    $("adminMemberDetailPanel").hidden = true;
    $("adminMembersRows").replaceChildren();
    for (const id of ["adminMembersTotal","adminMembersAdminCount",
      "adminMembersUnconfirmed","adminMembersSuspended"]) text(id,"—");
    status("관리자 인증 후 표시됩니다.");
  }
  window.BeaguMembersAdmin = {mount,reset};
})();
