(() => {
  "use strict";
  if (window.self !== window.top || window.__tweetStarted) return;
  // Preview copies must never send a session or draft to the live project.
  if (
    !["https://baeguindex.com", "https://www.baeguindex.com"].includes(
      location.origin,
    )
  ) {
    const line = document.querySelector("#twStatus");
    if (line) line.textContent = "이 환경에서는 트윗이 연결되지 않았어요.";
    return;
  }
  window.__tweetStarted = true;
  const $ = (sel) => document.querySelector(sel);
  const endpoint =
    "https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-tweet-v1";
  const list = $("#twList"),
    editor = $("#twEditor"),
    statusLine = $("#twStatus"),
    next = $("#twMore");
  const params = new URLSearchParams(location.search);
  const mine = params.has("mine"),
    detail = Number(params.get("post")),
    topic = params.get("topic");
  const scope = ["comment", "post"].includes(params.get("scope"))
    ? params.get("scope")
    : undefined;
  const focus = Number(params.get("focus"));
  const token = () =>
    localStorage.getItem("beagu-level-session-v1") ||
    localStorage.getItem("beagu-member-login-session-v2") ||
    "";
  let status,
    generation = 0,
    refreshId = 0,
    account = token(),
    badge,
    inbox,
    activeTab,
    watch;
  const openThreads = new Set(),
    openReplies = new Set();
  const messages = {
    PAUSED: "점검 중입니다. 잠시 후 다시 시도해 주세요.",
    SLOW: "요청이 많아요. 잠시 후 다시 시도해 주세요.",
    EXPIRED: "확장권이 만료됐어요. 140자 이하로 줄이거나 다시 구매해 주세요.",
    ACTIVE: "이미 사용 중인 확장권이 있어요.",
    LEVEL: "레벨 1부터 이용할 수 있어요.",
    LOGIN: "회원번호로 로그인해 주세요.",
    DENIED: "본인 글에는 사용할 수 없어요.",
    ONCE: "오늘 이미 하트를 눌렀어요.",
    LIMIT50: "오늘의 하트 50개를 모두 사용했어요.",
    BALANCE: "배구공 잔액을 확인해 주세요.",
    REFRESH_DAY: "날짜가 바뀌었어요. 새로고침해 주세요.",
    PRIVACY: "개인정보를 지우고 다시 작성해 주세요.",
    REVIEW: "개인을 식별할 수 있는 표현이나 부적절한 내용을 확인해 주세요.",
    STALE: "내용이 변경됐어요. 다시 열어 주세요.",
    CLOSED: "현재 변경할 수 없어요.",
    LENGTH: "글자 수를 확인해 주세요.",
    DUPLICATE: "같은 내용을 연달아 올릴 수 없어요. 내용을 바꿔 주세요.",
  };
  function error(e) {
    return messages[e.message] || "잠시 후 다시 시도해 주세요.";
  }
  function el(tag, cls = "", text = "") {
    const node = document.createElement(tag);
    node.className = cls;
    node.textContent = text;
    return node;
  }
  function link(label, href, cls = "") {
    const a = el("a", cls, label);
    a.href = href;
    a.referrerPolicy = "no-referrer";
    return a;
  }
  function btn(label, text, fn) {
    const b = el("button", "", text);
    b.type = "button";
    b.title = label;
    b.setAttribute("aria-label", label);
    b.onclick = async () => {
      b.disabled = true;
      try {
        await fn(b);
      } catch (e) {
        if (statusLine) statusLine.textContent = error(e);
        else if (inbox) inbox.textContent = error(e);
      } finally {
        b.disabled = false;
      }
    };
    return b;
  }
  async function call(action, data = {}) {
    if (token() !== account) throw Error("SESSION");
    const current = generation;
    const res = await fetch(endpoint, {
      method: "POST",
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(18000),
      headers: {
        "Content-Type": "application/json",
        ...(account ? { "X-Beagu-Session": account } : {}),
      },
      body: JSON.stringify({ action, ...data }),
    });
    const value = await res.json();
    if (current !== generation || token() !== account) throw Error("SESSION");
    if (!res.ok || value.error) throw Error(value.error);
    return value;
  }
  function clearEditor() {
    if (!editor) return;
    editor.close();
    const input = editor.querySelector("textarea");
    input.value = "";
    input.readOnly = false;
    input.oninput = null;
    editor.querySelector("form").onsubmit = null;
    editor.querySelector("strong").textContent = "";
    editor.querySelector("output").textContent = "";
    editor.querySelector("[role=alert]").textContent = "";
    const schoolBox = $("#twSchoolChips");
    if (schoolBox) schoolBox.checked = false;
    $("#twPreview").replaceChildren();
  }
  function reset() {
    generation++;
    refreshId++;
    list?.replaceChildren();
    clearEditor();
    inbox?.replaceChildren();
    if (badge) badge.hidden = true;
    $(".tw-pass")?.remove();
    $(".tw-owned")?.remove();
    account = token();
    if (list) {
      history.replaceState(null, "");
      location.reload();
      return;
    }
    if (status) {
      status = undefined;
      receiptChanged = false;
      activeTab = null;
      if (badge) $("#beaguBwFab")?.append(badge);
      sync()
        .then(() => store())
        .catch(() => {});
    }
  }
  // Discard account-specific snapshots before browser back-forward caching.
  window.addEventListener("pagehide", () => {
    generation++;
    refreshId++;
    watch?.disconnect();
    if (list) {
      history.replaceState(
        {
          ...history.state,
          twY: scrollY,
          twCount: list.children.length,
          twOpen: [...openThreads],
          twReplies: [...openReplies],
        },
        "",
      );
      list.replaceChildren();
      clearEditor();
    }
    inbox?.replaceChildren();
    if (badge) badge.hidden = true;
    $(".tw-pass")?.remove();
    $(".tw-owned")?.remove();
    $(".tw-feed")?.remove();
  });
  window.addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    if (list) location.reload();
    else if (status) {
      sync()
        .then(() => store())
        .catch(() => {});
      feed().catch(() => {});
    }
  });
  window.addEventListener("storage", () => {
    if (account !== token()) reset();
  });
  for (const name of [
    "beagu:participation-logged-out",
    "beagu:participation-authenticated",
    "pageshow",
  ])
    window.addEventListener(name, () => {
      if (token() !== account) reset();
    });
  function chips(x, feed = false) {
    const box = el("div", "tw-chips");
    for (const { type, name } of x.chips.slice(0, feed ? 2 : undefined)) {
      const url =
        type === "topic"
          ? "tweet.html?topic="
          : type === "region"
            ? "home.html?region="
            : "home.html?q=";
      box.append(link(name, url + encodeURIComponent(name), "tw-" + type));
    }
    return box;
  }
  async function write(item = null, edit = false) {
    await sync();
    const limit = status.until ? 280 : 140;
    if (!edit && status.level < 1) {
      statusLine.textContent = messages.LEVEL;
      return;
    }
    const input = editor.querySelector("textarea"),
      submit = editor.querySelector("[type=submit]"),
      info = editor.querySelector("[role=alert]");
    const seg = new Intl.Segmenter("ko", { granularity: "grapheme" });
    const nonce = crypto.randomUUID();
    const omit = new Set();
    const preview = $("#twPreview");
    editor.querySelector("strong").textContent = edit
      ? "수정"
      : item?.alias
        ? "↳ " + item.alias + "에게 답글"
        : item
          ? "댓글"
          : "트윗 작성";
    const close = editor.querySelector("button");
    close.disabled = false;
    close.onclick = clearEditor;
    editor.oncancel = (event) => {
      event.preventDefault();
      if (!input.readOnly) clearEditor();
    };
    input.value = edit ? item.body : "";
    info.textContent = "";
    const rewards = status.rewards;
    const overCap =
      !edit &&
      rewards &&
      (item
        ? rewards.comment >= rewards.comment_limit
        : rewards.post >= rewards.post_limit);
    if (overCap)
      info.textContent =
        "오늘 보상 횟수를 다 받았어요. 글은 올릴 수 있지만 배구공은 지급되지 않아요.";
    submit.textContent = edit ? "저장" : "등록";
    input.oninput = () => {
      const n = [...seg.segment(input.value.normalize("NFC"))].length;
      editor.querySelector("output").textContent = n + "/" + limit;
      submit.disabled = n > limit || !input.value.trim();
      preview.replaceChildren();
      if (!item?.thread && (!item || edit))
        for (const name of "배구지수 교직문화 승진 전보 생활지도 수업 학급운영 연구 대학원 진로".split(
          " ",
        )) {
          if (input.value.includes(name) && !omit.has(name))
            preview.append(
              btn(name + " 제외", name + " ×", (b) => {
                omit.add(name);
                b.remove();
              }),
            );
        }
    };
    input.oninput();
    editor.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      const epoch = generation;
      close.disabled = true;
      input.readOnly = true;
      info.textContent = "내용 확인 중…";
      try {
        const result = await call(edit ? "edit" : "create", {
          body: input.value,
          id: item?.id,
          version: item?.version,
          nonce,
          omit: [...omit],
          schoolChips: !!$("#twSchoolChips")?.checked,
        });
        const noReward = !edit && result.awarded === 0;
        if (!edit) window.dispatchEvent(new Event("beagu:points-refresh"));
        if (!edit && item) {
          openThreads.add(result.root);
          if (item.thread) openReplies.add(item.group || item.id);
        }
        clearEditor();
        if (!edit && !item && (detail || topic || mine))
          location.href = "tweet.html";
        else await load();
        if (noReward && epoch === generation && statusLine)
          statusLine.textContent =
            "글은 올라갔어요. 오늘 보상 횟수를 넘겨 배구공은 지급되지 않았어요.";
      } catch (e) {
        if (epoch === generation) info.textContent = error(e);
      } finally {
        if (epoch === generation) {
          input.readOnly = false;
          close.disabled = false;
          submit.disabled = false;
        }
      }
    };
    editor.showModal();
    input.focus();
  }
  const officialInfo = (kind) =>
    ({
      official_topic: { badge: "🤖 볼리", cls: "tw-official tw-official-bolly" },
      archive_curation: {
        badge: "📌 배구지수 에디터",
        cls: "tw-official tw-official-editor",
      },
    })[kind];
  const time = (m) =>
    m < 1
      ? "방금"
      : m < 60
        ? m + "분 전"
        : m < 1440
          ? Math.floor(m / 60) + "시간 전"
          : Math.floor(m / 1440) + "일 전";
  function row(x, depth = 0) {
    const card = el("article", "tw-row depth" + depth),
      head = el("header"),
      bar = el("footer");
    card.dataset.id = x.id;
    const gone = ["deleted", "blocked"].includes(x.state);
    const hidden = x.state === "hidden";
    const official = officialInfo(x.kind);
    if (official) {
      head.append(el("span", official.cls, official.badge));
      if (x.kind === "archive_curation")
        head.append(el("span", "tw-archive", "「역대 응답에서」"));
    }
    head.append(
      link(
        (depth === 2 ? "↳ " : "") + (x.alias || "#" + x.number),
        "tweet.html?post=" + (x.thread || x.id) + "&focus=" + x.id,
      ),
    );
    if (x.to && depth === 2)
      head.append(btn("답글 대상", "→ " + x.to, () => jump(x.parent)));
    head.append(el("small", "", time(x.minutes)));
    if (x.mine && !gone && !hidden) {
      const menu = el("div", "tw-menu");
      menu.hidden = true;
      menu.append(
        btn("수정", "수정", () => write(x, true)),
        btn("삭제", "삭제", async () => {
          if (confirm("삭제할까요?")) {
            await call("delete", { id: x.id, version: x.version });
            await load();
          }
        }),
      );
      head.append(
        btn("더보기", "⋯", () => {
          menu.hidden = !menu.hidden;
        }),
        menu,
      );
    }
    card.append(
      head,
      el(
        "p",
        "",
        gone
          ? x.state === "deleted"
            ? "삭제된 글입니다."
            : "차단된 글입니다."
          : hidden
            ? x.body || "검토 중인 글입니다."
            : x.body,
      ),
    );
    if (hidden && x.mine)
      card.append(el("small", "", "신고가 누적되어 검토 중이에요."));
    if (mine && x.mine && Number.isInteger(x.awarded))
      head.append(el("small", "", "🏐 +" + x.awarded + " · ↳ " + x.responses));
    if (x.mine && x.state === "blocked") {
      card.append(
        el(
          "small",
          "",
          {
            privacy: "개인정보",
            abuse: "모욕·비방",
            sexual: "음란물",
            spam: "광고",
          }[x.reason] || "운영 정책 위반",
        ),
        x.appeal !== "open"
          ? el("small", "", x.appeal === "closed" ? "차단 유지" : "접수됨")
          : btn("이의신청", "이의신청", async (b) => {
              await call("appeal", { id: x.id, version: x.version });
              b.replaceWith(el("small", "", "접수됨"));
            }),
      );
    }
    if (!depth && !gone) card.append(chips(x));
    const reactions = async (b, kind, key) => {
      if (x.mine) return;
      if (status.level < 1) throw Error("LEVEL");
      const on = !x[key];
      const r = await call(kind, { id: x.id, on, day: status.day });
      x[key] = on;
      b.setAttribute("aria-pressed", String(on));
      if (kind === "heart") {
        if (r.delta) window.dispatchEvent(new Event("beagu:points-refresh"));
        x.likes += r.delta;
        b.textContent = (on ? "♥ " : "♡ ") + x.likes;
      } else b.textContent = on ? "⚑" : "⚐";
    };
    if (!gone && !hidden) {
      const heart = btn("하트", (x.liked ? "♥ " : "♡ ") + x.likes, (b) =>
        reactions(b, "heart", "liked"),
      );
      heart.disabled = x.mine;
      heart.setAttribute("aria-pressed", String(x.liked));
      bar.append(heart);
    }
    if (!depth && !mine && !hidden) {
      const group = el("section", "tw-comments");
      const toggle = btn("댓글 펼치기", "◯ " + x.comments, async (b) => {
        if (openThreads.delete(x.id)) {
          group.replaceChildren();
          b.setAttribute("aria-expanded", "false");
        } else await expand();
      });
      async function expand() {
        const gen = refreshId;
        let all = [],
          batch;
        do {
          batch = (
            await call("discussion", { id: x.id, after: all.at(-1)?.id })
          ).rows;
          all.push(...batch);
        } while (batch.length === 100);
        if (gen !== refreshId) return;
        openThreads.add(x.id);
        toggle.setAttribute("aria-expanded", "true");
        group.replaceChildren();
        const roots = new Map();
        for (const reply of all) {
          reply.group =
            reply.parent === x.id ? reply.id : roots.get(reply.parent)?.id;
          if (!reply.group) continue;
          if (reply.group === reply.id) {
            reply.children = [];
            roots.set(reply.id, reply);
          } else {
            const root = roots.get(reply.parent);
            root.children.push(reply);
            roots.set(reply.id, root);
            if (reply.id === focus) openReplies.add(root.id);
          }
        }
        for (const root of new Set(roots.values())) group.append(row(root, 1));
        if (!gone)
          group.append(btn("댓글 쓰기", "댓글을 입력하세요…", () => write(x)));
      }
      toggle.setAttribute("aria-expanded", "false");
      bar.append(toggle);
      card.append(bar, group);
      if (openThreads.has(x.id) || (focus && focus !== x.id))
        expand()
          .then(() => jump(focus))
          .catch((e) => (statusLine.textContent = error(e)));
    } else {
      card.append(bar);
      if (x.children?.length) {
        const group = el("section");
        const b = btn("답글 펼치기", "⌄ " + x.children.length, () => {
          if (!openReplies.delete(x.id)) openReplies.add(x.id);
          draw();
        });
        function draw() {
          const show = openReplies.has(x.id);
          group.replaceChildren(
            ...(show ? x.children.map((v) => row(v, 2)) : []),
          );
          b.setAttribute("aria-expanded", String(show));
        }
        bar.append(b);
        card.append(group);
        draw();
      }
      if (depth && !mine && !gone && !hidden)
        bar.append(btn("답글 쓰기", "↩", () => write(x)));
    }
    if (!gone && !hidden && !x.mine) {
      const flag = btn("신고", x.reported ? "⚑" : "⚐", (b) =>
        reactions(b, "report", "reported"),
      );
      flag.className = "tw-flag";
      flag.setAttribute("aria-pressed", String(x.reported));
      bar.append(flag);
    }
    if (!gone && !hidden && status.member && !mine) watch.observe(head);
    return card;
  }
  function jump(id) {
    if (!id) return;
    const node = list.querySelector('[data-id="' + id + '"]');
    node?.scrollIntoView({ block: "center" });
    node?.animate(
      [{ background: "#dbeafe" }, { background: "transparent" }],
      1000,
    );
  }
  let cursor;
  async function load(append = false) {
    const epoch = append ? refreshId : ++refreshId;
    if (!append) {
      watch.disconnect();
      list.replaceChildren();
      cursor = undefined;
    }
    next.disabled = true;
    try {
      const data = await call(mine ? "mine" : detail ? "detail" : "list", {
        id: detail || undefined,
        topic,
        scope: mine ? scope : undefined,
        before: cursor,
      });
      if (epoch !== refreshId) return;
      status.day = data.day;
      for (const x of data.rows) list.append(row(x, x.thread ? 1 : 0));
      cursor = data.rows.at(-1)?.id;
      statusLine.textContent = list.childElementCount
        ? ""
        : "아직 표시할 글이 없어요.";
      next.hidden = !!detail || data.rows.length < 20;
    } catch (e) {
      statusLine.textContent = error(e);
    } finally {
      next.disabled = false;
    }
  }
  function store() {
    const anchor = $("#storeInventorySection");
    if (!anchor || $(".tw-pass")) return;
    const section = el("section", "beagu-store-section tw-pass");
    section.append(
      el("h2", "", "트윗 280자 확장권"),
      el("p", "", "본글·댓글·대댓글 · 구매 즉시 7일간 · 배구공 100개"),
    );
    const feedback = el("p");
    feedback.setAttribute("role", "status");
    const nonce = crypto.randomUUID();
    if (status.until) {
      const end = new Date(status.until).toLocaleString("ko-KR", {
        timeZone: "Asia/Seoul",
      });
      feedback.textContent = end + "까지 사용 중 (한국 시간)";
      const item = el("p", "tw-owned", "트윗 280자 확장권 · " + end + "까지");
      anchor.append(item);
      $("#storeInventoryEmpty")?.setAttribute("hidden", "");
      section.append(link("트윗 작성하기 ›", "tweet.html"));
    } else {
      const buy = btn("확장권 구매", "구매하기 · 100개", async () => {
        try {
          if (
            !confirm(
              "배구공 100개로 7일간 글자 수를 280자로 늘릴까요? 만료 후에도 글은 유지되며 수정 시 140자 제한이 적용됩니다.",
            )
          )
            return;
          await call("pass", { nonce });
          location.reload();
        } catch (e) {
          feedback.textContent = error(e);
        }
      });
      buy.className = "beagu-store-btn";
      if (status.level < 1) {
        buy.disabled = true;
        feedback.textContent = "Lv.1 이상 회원번호로 로그인해 주세요.";
      }
      section.append(buy);
    }
    section.append(feedback);
    anchor.before(section);
  }
  async function mountList() {
    watch = new IntersectionObserver((entries) => {
      for (const e of entries)
        if (e.isIntersecting) {
          watch.unobserve(e.target);
          call("view", { id: Number(e.target.parentElement.dataset.id) }).catch(
            () => {},
          );
        }
    });
    if (mine || detail || topic)
      $("#main-content h1").replaceChildren(
        link("‹ " + (mine ? "내 트윗·댓글" : topic || "트윗"), "tweet.html"),
      );
    if (mine) {
      const filters = el("div", "tw-chips");
      filters.setAttribute("role", "group");
      filters.setAttribute("aria-label", "작성 기록 필터");
      for (const [key, label] of [
        [undefined, "전체"],
        ["post", "본글"],
        ["comment", "댓글·답글"],
      ]) {
        const a = link(
          label,
          "?mine=1" + (key ? "&scope=" + key : ""),
          "tw-topic",
        );
        if (scope === key) a.setAttribute("aria-current", "page");
        filters.append(a);
      }
      statusLine.before(filters);
    }
    $("#twNew").onclick = () => write();
    next.onclick = () => load(true);
    new IntersectionObserver((es) => {
      if (es[0].isIntersecting && !next.disabled && !next.hidden) load(true);
    }).observe(next);
    const saved = history.state;
    if (saved?.twCount && !mine) {
      for (const id of saved.twOpen || []) openThreads.add(id);
      for (const id of saved.twReplies || []) openReplies.add(id);
      await load();
      while (list.children.length < saved.twCount && !next.hidden) {
        const prev = cursor;
        await load(true);
        if (prev === cursor) break;
      }
      requestAnimationFrame(() => scrollTo(0, saved.twY || 0));
      return;
    }
    return load();
  }
  const paths = {
    bell: "M4 17h16l-2-4V9a6 6 0 0 0-12 0v4z M10 20q2 3 4 0",
    chat: "M3 4h18v13H9l-6 4z M7 10h10",
    clip: "M9 5H5v16h14V5h-4 M9 3h6v4H9z M9 12h6 M9 16h4",
    pen: "M4 16L17 3l4 4L8 20l-5 1z M14 6l4 4",
    ball: "M12 2a10 10 0 1 0 .01 0 M12 2v10l9 5 M12 12l-9 5 M6 4v10",
    star: "M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z",
  };
  function icon(key, label, fn) {
    const b = btn(label, "", fn);
    b.innerHTML =
      '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"><path d="' +
      paths[key] +
      '"/></svg>';
    return b;
  }
  let receiptChanged = false;
  function updateBadge() {
    if (!badge || !status) return;
    badge.hidden = !status.unread && !receiptChanged;
    badge.textContent =
      status.unread > 99
        ? "99+"
        : String(status.unread + Number(receiptChanged));
  }
  function mountWidget() {
    const panel = $("#beaguBwPanel");
    if (!panel) return;
    const root = $("#beaguBwRoot"),
      head = panel.querySelector(".beagu-bw-head");
    const wrap = el("section", "tw tw-inbox"),
      tabs = el("div", "tw-tabs");
    wrap.hidden = true;
    inbox = el("div", "tw-scroll");
    wrap.append(tabs, inbox);
    panel.append(wrap);
    let request = 0;
    root.addEventListener("beagu:receipts-changed", () => {
      receiptChanged = true;
      updateBadge();
      tabs.querySelector('[data-tab="clip"]')?.setAttribute("data-new", "1");
    });
    root.addEventListener("beagu:open-receipts", () =>
      tabs.querySelector('[data-tab="clip"]')?.removeAttribute("data-new"),
    );
    function chat() {
      request++;
      activeTab = null;
      wrap.hidden = true;
      inbox.replaceChildren();
      panel.classList.remove("tw-active");
    }
    async function render(key) {
      if (key === "clip") {
        receiptChanged = false;
        updateBadge();
        chat();
        root.dispatchEvent(new Event("beagu:open-receipts"));
        return;
      }
      const seq = ++request;
      activeTab = key;
      wrap.hidden = false;
      panel.classList.add("tw-active");
      for (const b of tabs.children)
        b.setAttribute("aria-pressed", String(b.dataset.tab === key));
      inbox.textContent = "불러오는 중…";
      if (!status?.member) {
        inbox.textContent = messages.LOGIN;
        return;
      }
      const ledger = ["ball", "star"].includes(key);
      const activity = key === "pen";
      let snapshot;
      const pageSize = activity ? 20 : ledger ? 50 : 60;
      async function page(offset = 0) {
        const { rows, through, hearts } = await call(
          activity ? "activity" : ledger ? "ledger" : "alerts",
          activity
            ? { before: offset || undefined }
            : { offset, through: snapshot },
        );
        if (seq !== request) return;
        if (!offset) {
          inbox.replaceChildren();
          snapshot = through;
        }
        if (activity && !offset)
          inbox.append(link("내 트윗·댓글 ›", "tweet.html?mine=1"));
        if (key === "ball" && !offset)
          inbox.append(el("strong", "", "오늘 하트 " + status.used + "/50"));
        if (key === "ball" && !offset && hearts)
          inbox.append(
            el(
              "small",
              "",
              "학교 " +
                hearts.school +
                " · 본글 " +
                hearts.post +
                " · 댓글 " +
                hearts.comment +
                " · 답글 " +
                hearts.reply +
                " · 취소 " +
                hearts.cancelled,
            ),
          );
        if (
          !activity &&
          !ledger &&
          !offset &&
          through &&
          (status.unread || rows.some((r) => r.unread))
        )
          inbox.append(
            btn("모두 읽음", "모두 읽음", async () => {
              await call("read", { through });
              await sync();
              if (seq === request) await render(key);
            }),
          );
        for (const r of rows) {
          if (activity) {
            const type = { post: "본글", comment: "댓글", reply: "답글" }[
              r.kind
            ];
            const counts = r.blocked
              ? "차단됨"
              : "♡ " + r.likes + "  ↳ " + r.responses;
            inbox.append(
              link(
                "#" + r.number + " " + type + " · " + counts,
                "tweet.html?post=" + r.root + "&focus=" + r.id,
              ),
            );
          } else if (ledger) {
            const amount = Number(key === "ball" ? r.balls : r.exp);
            if (!amount) continue;
            const name =
              {
                TWEET: "트윗 작성",
                REPLY: "댓글 작성",
                HEART: "하트",
                HEART_UNDO: "하트 취소",
                REVIEW: "운영 검토",
                STORE_SPEND: "스토어 사용",
                PASS: "트윗 확장권 7일",
                STAY_CATCH: "체류 보상",
                GAME_BALL: "게임",
                ADMIN_ADJUST: "관리자 조정",
              }[r.reason] || (/SURVEY/.test(r.reason) ? "설문 참여" : "활동");
            inbox.append(
              el(
                "p",
                "",
                r.day + " · " + name + "  " + (amount > 0 ? "+" : "") + amount,
              ),
            );
          } else {
            const label = {
              heart: "♡ 하트",
              reply: "↳ 답글",
              comment: "댓글",
              block: "차단",
              restore: "복구",
              uphold: "차단 유지",
            }[r.kind];
            inbox.append(
              btn(
                "알림 열기",
                (r.unread ? "● " : "") +
                  "#" +
                  r.number +
                  "  " +
                  label +
                  (r.count > 1 ? " " + r.count + "개" : ""),
                async () => {
                  await call("read", {
                    id: r.id,
                    through,
                    kind: r.kind,
                    bucket: r.bucket,
                  });
                  if (seq !== request) return;
                  location.href =
                    "tweet.html?post=" + r.root + "&focus=" + r.id;
                },
              ),
            );
          }
        }
        if (!inbox.children.length) inbox.textContent = "새로운 내역이 없어요.";
        if (rows.length === pageSize)
          inbox.append(
            btn("더 보기", "더 보기", (b) => {
              b.remove();
              return page(activity ? rows.at(-1).id : offset + pageSize);
            }),
          );
      }
      await page();
    }
    for (const [key, label] of Object.entries({
      bell: "전체",
      clip: "이 기기의 내 접수 상태",
      pen: "내 글",
      ball: "배구공",
      star: "경험치",
    })) {
      const b = icon(key, label, () => render(key));
      b.dataset.tab = key;
      tabs.append(b);
    }
    const tools = el("div", "tw tw-switch");
    tools.append(
      icon("chat", "채팅방", chat),
      icon("bell", "알림", async () => {
        await sync();
        await render("bell");
      }),
    );
    head.querySelector(".beagu-bw-head-copy").after(tools);
    badge = el("span", "tw-badge");
    $("#beaguBwFab").append(badge);
    updateBadge();
    new MutationObserver(() => {
      if (panel.hidden) chat();
    }).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
  }
  async function sync() {
    const previous = status;
    status = await call("status");
    if (
      previous &&
      (previous.member !== status.member || previous.level !== status.level)
    ) {
      if (list) {
        reset();
        throw Error("SESSION");
      }
      inbox?.replaceChildren();
    }
    if (
      previous &&
      previous.until !== status.until &&
      $("#storeInventorySection")
    ) {
      $(".tw-pass")?.remove();
      $(".tw-owned")?.remove();
      store();
    }
    updateBadge();
  }
  function menu() {
    for (const home of document.querySelectorAll(
      'nav a[href="home.html"],a[data-home-service="compass"],#bollySideMenu a[href="home.html"]',
    )) {
      if (home.parentNode.querySelector('a[href="tweet.html"]')) continue;
      const a = home.cloneNode(false);
      a.href = "tweet.html";
      a.title = "트윗";
      a.setAttribute("aria-label", "트윗");
      a.removeAttribute("id");
      a.removeAttribute("aria-current");
      if (list) a.setAttribute("aria-current", "page");
      for (const key of ["homeService", "pocketRoute"])
        if (key in a.dataset) a.dataset[key] = "tweet";
      const label = home.querySelector("span:last-child");
      if (home.querySelector("svg"))
        a.append(icon("pen", "", () => {}).firstChild);
      a.append(el("span", label?.className || "", "트윗"));
      home.after(a);
    }
  }
  async function feed() {
    const section = $("#beaguUnifiedDiscovery");
    if (!section) return;
    const { rows } = await call("feed");
    const left = section.querySelector(".tw-strip")?.scrollLeft || 0;
    section.querySelector(".tw-feed")?.remove();
    if (!rows.length) return;
    const box = el("section", "tw tw-feed"),
      strip = el("div", "tw-strip");
    box.append(link("트윗 ›", "tweet.html"), strip);
    for (const x of rows) {
      const card = el("article");
      const a = link("#" + x.number, "tweet.html?post=" + x.id);
      a.append(el("p", "", x.body));
      const official = officialInfo(x.kind);
      if (official) {
        card.append(el("span", official.cls, official.badge));
        if (x.kind === "archive_curation")
          card.append(el("span", "tw-archive", "「역대 응답에서」"));
      }
      card.append(
        a,
        chips(x, true),
        el("small", "", "♡ " + x.likes + "    ◯ " + x.comments),
      );
      strip.append(card);
    }
    section.querySelector("#beaguUnifiedSubfilters")?.after(box);
    strip.scrollLeft = left;
  }
  async function start() {
    try {
      await sync();
      const css = el("link");
      css.rel = "stylesheet";
      css.href = "styles/tweets.css?v=20270102-tweets4";
      if (!list) document.head.append(css);
      menu();
      document.addEventListener(
        "click",
        (e) => {
          if (e.target.closest("#beagu-pocket-toggle,#beagu-nav-toggle"))
            requestAnimationFrame(menu);
        },
        true,
      );
      window
        .matchMedia("(max-width:768px)")
        .addEventListener("change", () => requestAnimationFrame(menu));
      const tabs = $(".my-records-tabs");
      if (tabs)
        tabs.before(link("내 트윗·댓글 ›", "tweet.html?mine=1", "tw-record"));
      if (list) await mountList();
      mountWidget();
      store();
      feed().catch(() => {});
      setInterval(() => {
        if (!document.hidden && $("#beaguUnifiedDiscovery"))
          feed().catch(() => $(".tw-feed")?.remove());
        if (!document.hidden && activeTab)
          $("#beaguBwRoot")?.dispatchEvent(new Event("beagu:check-receipts"));
        if (!document.hidden && account)
          sync().catch(() => {
            if (inbox) inbox.replaceChildren();
            if (badge) badge.hidden = true;
            if (mine) list?.replaceChildren();
          });
      }, 30000);
    } catch (e) {
      if (statusLine) statusLine.textContent = error(e);
    }
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
