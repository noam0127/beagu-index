// The review list is never preloaded or persisted.
(() => {
  const host = document.querySelector("#adminPanelContent");
  if (
    !host ||
    (SUPABASE_URL === "https://snvzwrexuqavnfvzgxqj.supabase.co" &&
      !["https://baeguindex.com", "https://www.baeguindex.com"].includes(
        location.origin,
      ))
  )
    return;
  const pane = document.createElement("details");
  pane.className = "admin-review-disclosure";
  pane.innerHTML =
    '<summary>트윗 신고·이의신청</summary><button type="button">목록 새로고침</button><div role="status"></div><div></div>';
  host.prepend(pane);
  const [, refresh, status, rows] = pane.children;
  let epoch = 0;
  function clear() {
    epoch++;
    rows.replaceChildren();
    status.textContent = "";
    refresh.disabled = false;
  }
  function visible() {
    return (
      pane.open &&
      !host.hidden &&
      !document.hidden &&
      !document.querySelector("#adminDashboard").hidden
    );
  }
  async function request(operation, item = {}, category = "other") {
    clear();
    const id = ++epoch;
    if (!visible()) return;
    refresh.disabled = true;
    try {
      const auth = await supabaseClient.auth.getSession();
      const token = auth.data?.session?.access_token;
      if (!token || id !== epoch) throw Error();
      const result = await fetch(
        SUPABASE_URL + "/functions/v1/beagu-tweet-v1",
        {
          method: "POST",
          cache: "no-store",
          referrerPolicy: "no-referrer",
          credentials: "omit",
          redirect: "error",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "staff",
            operation,
            id: item.id,
            version: item.version,
            category,
          }),
        },
      );
      const response = await result.json();
      if (!visible() || epoch !== id) return;
      if (!result.ok) throw Error();
      if (operation !== "queue") return request("queue");
      status.textContent = response.rows.length
        ? ""
        : "검토할 항목이 없습니다.";
      for (const row of response.rows) {
        const article = document.createElement("article");
        const line = (tag, value) => {
          const el = document.createElement(tag);
          el.textContent = value;
          article.append(el);
          return el;
        };
        line(
          "strong",
          (row.appeal ? "이의신청" : "신고") +
            " · " +
            (row.reply ? "댓글" : "본글"),
        );
        if (row.context) line("p", "앞선 글 · " + row.context);
        line("p", row.body);
        const select = line("select", "");
        select.setAttribute("aria-label", "검토 사유");
        for (const [value, title] of Object.entries({
          abuse: "모욕·비방",
          privacy: "개인정보",
          sexual: "음란물",
          spam: "광고",
          other: "기타",
        }))
          select.add(new Option(title, value));
        if (row.appeal) {
          select.value = row.reason;
          select.disabled = true;
        }
        for (const [action, name] of row.appeal
          ? [
              ["restore", "복구"],
              ["uphold", "차단 유지"],
            ]
          : [
              ["allow", "정상"],
              ["block", "차단"],
            ]) {
          const btn = line("button", name);
          btn.type = "button";
          btn.onclick = () => {
            if (confirm(name + " 처리할까요?"))
              request(action, row, select.value);
          };
        }
        rows.append(article, document.createElement("hr"));
      }
      if (response.rows.length === 30) {
        const more = document.createElement("button");
        more.type = "button";
        more.textContent = "다음 목록";
        more.onclick = () => request("queue", response.rows.at(-1));
        rows.append(more);
      }
    } catch {
      if (id === epoch)
        status.textContent =
          "권한이나 최신 상태를 확인한 뒤 다시 시도해 주세요.";
    } finally {
      if (id === epoch) refresh.disabled = false;
    }
  }
  refresh.onclick = () => request("queue");
  pane.ontoggle = () => (pane.open ? request("queue") : clear());
  document.addEventListener("visibilitychange", clear);
  window.addEventListener("pagehide", clear);
  supabaseClient?.auth.onAuthStateChange(() => clear());
  for (const node of [host, document.querySelector("#adminDashboard")])
    new MutationObserver(() => {
      if (!visible()) clear();
    }).observe(node, { attributes: true, attributeFilter: ["hidden"] });
})();
