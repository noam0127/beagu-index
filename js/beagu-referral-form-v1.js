(() => {
  'use strict';
  const isShortLink = /\/r\/(?:index\.html)?$/.test(location.pathname);
  const params = new URLSearchParams(location.search);
  const ref = isShortLink ? location.hash.slice(1) : params.get('ref');
  if (!isShortLink && !params.has('ref')) return;
  const notice = document.getElementById('referralNotice');
  const fallback = document.getElementById('referralFallback');
  const feedback = document.getElementById('referralSubmitFeedback');
  const retry = document.getElementById('referralRetry');
  const cfg = window.BEAGU_REFERRAL_FORM_CONFIG || {};
  const CHECKIN_URL = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-referral-checkin-v1';
  const CHECKIN_TIMEOUT_MS = 12000;
  const validRef = /^(?:[a-f0-9]{64}|[A-Za-z0-9_-]{8})$/.test(ref || '');
  const validEntry = /^entry\.\d{3,20}$/.test(cfg.entryName || '');
  let inFlight = false, redirected = false, attempt = 0, respondent = '';
  function show(message) {
    if (notice) { notice.hidden = false; notice.textContent = message; }
    if (fallback) fallback.hidden = false;
    if (feedback) feedback.textContent = message;
  }
  function failure(message, canRetry = false) {
    document.documentElement.classList.remove('beagu-referral-pending');
    show(message);
    if (retry) { retry.hidden = !canRetry; retry.disabled = false; }
  }
  function browserVisitor() {
    // Retain the existing pseudonym to help prevent duplicate referral credits.
    const key = 'beagu-visitor-v1';
    const valid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
    try {
      const existing = localStorage.getItem(key);
      if (valid.test(existing || '')) return existing;
    } catch (_) {}
    const created = crypto.randomUUID();
    try { localStorage.setItem(key, created); } catch (_) {}
    return created;
  }
  if (!validRef) { failure('올바르지 않은 추천 링크입니다. 일반 설문을 이용해 주세요.'); return; }
  if (!validEntry) { failure('추천 설문 연결을 확인할 수 없습니다. 일반 설문을 이용해 주세요.'); return; }
  let formTarget;
  try {
    formTarget = new URL(cfg.formUrl);
    if (formTarget.protocol !== 'https:' || formTarget.hostname !== 'docs.google.com' ||
        !formTarget.pathname.startsWith('/forms/d/e/')) throw Error('FORM_CONFIG_INVALID');
  } catch (_) {
    failure('추천 설문 연결을 확인할 수 없습니다. 일반 설문을 이용해 주세요.'); return;
  }
  // Check-in alone does not grant Lv.2; only verified Google Forms submissions do.
  async function connect() {
    if (inFlight || redirected) return;
    inFlight = true;
    const currentAttempt = ++attempt;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    let timer, timedOut = false;
    show('추천 설문으로 연결하고 있어요. 잠시만 기다려 주세요.');
    if (retry) { retry.hidden = true; retry.disabled = true; }
    try {
      respondent ||= browserVisitor();
      // Bound both the request and response body; a stalled JSON body must not
      // leave the visitor waiting indefinitely. A retry uses the same visitor.
      const request = (async () => {
        const res = await fetch(CHECKIN_URL, {
          method: 'POST', cache: 'no-store',
          headers: {'Content-Type': 'application/json'},
          ...(controller ? {signal: controller.signal} : {}),
          body: JSON.stringify({action: 'checkin', ref, respondent})
        });
        const data = await res.json().catch(() => ({}));
        return {res, data};
      })();
      const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          controller?.abort();
          reject(Error('CHECKIN_TIMEOUT'));
        }, CHECKIN_TIMEOUT_MS);
      });
      const {res, data} = await Promise.race([request, deadline]);
      if (currentAttempt !== attempt || redirected) return;
      if (res.ok && data.destination !== undefined) {
        // Fixed same-site targets only. Do not forward the referral code or
        // record a survey handoff when the administrator has redirected traffic.
        const target = data.destination === 'home' ? 'https://baeguindex.com/'
          : data.destination === 'game' ? 'https://baeguindex.com/teacher-volleyball.html' : null;
        if (!target) throw Error('REFERRAL_DESTINATION_INVALID');
        redirected = true;
        try { location.replace(target); }
        catch (error) { redirected = false; throw error; }
        return;
      }
      if (!res.ok || typeof data.proof !== 'string' ||
          !/^BR1\.[a-f0-9]{64}\.[a-f0-9-]{36}\.\d{10}\.[a-f0-9]{64}$/.test(data.proof))
        throw Error('CHECKIN_UNAVAILABLE');
      const form = new URL(formTarget);
      form.searchParams.set('usp', 'pp_url');
      form.searchParams.set(cfg.entryName, data.proof);
      // Best-effort signal immediately before handing off to Google Forms.
      // Does NOT establish that the Form loaded or that an answer was submitted.
      const handoff = JSON.stringify({action:'handoff',proof:data.proof});
      let queued = false;
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
          queued = navigator.sendBeacon(CHECKIN_URL,new Blob([handoff],{type:'text/plain'})) === true;
        }
      } catch (_) { /* Try the existing keepalive path if the beacon was refused. */ }
      if (!queued) {
        try {
          void fetch(CHECKIN_URL,{
            method:'POST',cache:'no-store',keepalive:true,
            headers:{'Content-Type':'text/plain'},body:handoff
          }).catch(()=>{});
        } catch (_) { /* A failed tracking ping must not block the survey. */ }
      }
      redirected = true;
      try { location.replace(form.toString()); }
      catch (error) { redirected = false; throw error; }
    } catch (_) {
      if (currentAttempt !== attempt || redirected) return;
      failure(timedOut
        ? '추천 연결이 지연되고 있어요. 아래에서 다시 확인해 주세요.'
        : '추천 인증을 연결하지 못했습니다. 다시 확인하거나 일반 설문에 참여해 주세요.', true);
    } finally {
      clearTimeout(timer);
      if (currentAttempt === attempt) inFlight = false;
    }
  }
  retry?.addEventListener('click', () => { void connect(); });
  void connect();
})();
