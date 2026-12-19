// Native, local-only client for the existing AAL2 Edge APIs. No web server,
// token persistence, administrative key, file access, OIDC, or GitHub writes.
import { AuthClient } from "@supabase/auth-js";
import config from "./release.json" with { type: "json" };
const { url, apikey, manifest: m, summary } = config;
const live = "https://baeguindex.com/";
const repo = "noam0127/beagu-index";
const gh = "https://api.github.com/repos/" + repo;
const raw = "https://raw.githubusercontent.com/" + repo + "/";
const runs = {
  "clean-release-validation.yml": "Clean release code-only validation",
  "v121-authorization-privacy.yml": "v1.21 authorization-privacy validation",
  "v121-school-data.yml": "v1.21 school-data validation",
  "v121-browser-ui.yml": "v1.21 browser-ui validation",
  "v121-ai-mcp-publication.yml": "v1.21 ai-mcp-publication validation",
  "v121-games-challenge.yml": "v1.21 games-challenge validation",
};

export class Stop extends Error {}
function need(ok, text) {
  if (!ok) throw new Stop(text);
}
function options(init = {}, ms = 15000) {
  return {
    ...init,
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(ms),
  };
}
async function json(r, label) {
  need(r.ok, label + " 응답을 확인하지 못했습니다. HTTP " + r.status);
  try {
    return await r.json();
  } catch {
    throw new Stop(label + " 응답이 비었거나 불완전합니다.");
  }
}

export function checkRuns(data) {
  need(
    Array.isArray(data?.workflow_runs) &&
      data.total_count === data.workflow_runs.length,
    "전체 CI 목록을 확인할 수 없습니다.",
  );
  const latest = new Map(), observed = new Set();
  for (const r of data.workflow_runs) {
    need(
      r.head_sha === m.candidate && r.head_repository?.full_name === repo &&
        r.event === "pull_request" && Number.isSafeInteger(r.id) && r.id > 0 &&
        Number.isSafeInteger(r.run_attempt) && r.run_attempt > 0 &&
        r.path?.startsWith(".github/workflows/") &&
        runs[r.path.slice(18)] === r.name,
      "예상한 CI 실행 정보와 다릅니다.",
    );
    need(!observed.has(r.id), "중복된 검사 결과입니다.");
    observed.add(r.id);
    const prev = latest.get(r.path);
    if (
      !prev || r.id > prev.id ||
      (r.id === prev.id && r.run_attempt > prev.run_attempt)
    ) latest.set(r.path, r);
  }
  need(
    latest.size === 6 && Object.keys(runs).every((file) => {
      const r = latest.get(".github/workflows/" + file);
      return r?.status === "completed" && r.conclusion === "success";
    }),
    "정확한 후보의 공식 검사 6개가 모두 성공해야 합니다.",
  );
}
export async function checkSource(request = fetch) {
  const get = async (u) =>
    json(
      await request(u, options({ headers: { Accept: "application/json" } })),
      "GitHub",
    );
  const [main, candidate, delta, checks] = await Promise.all([
    get(raw + "main/scripts/release-manager/normal-release-manifest.json"),
    get(raw + m.candidate + "/release-candidate.json"),
    get(gh + "/compare/" + m.base + "..." + m.candidate),
    get(
      gh + "/actions/runs?event=pull_request&head_sha=" + m.candidate +
        "&per_page=100",
    ),
  ]);
  need(
    Object.keys(main).length === 6 &&
      Object.keys(m).every((k) => m[k] === main[k]) &&
      m.action === "prod_apply" && m.schema === 1 &&
      candidate.version === m.version &&
      candidate.summary === summary && delta.status === "ahead" &&
      delta.merge_base_commit?.sha === m.base && Array.isArray(delta.files) &&
      delta.files.length > 0 && delta.files.length < 300,
    "운영 명세 또는 후보가 변경되었습니다. 이 버전의 도구를 종료합니다.",
  );
  checkRuns(checks);
}

export async function checkLive(request = fetch) {
  for (let i = 0; i < 2; i++) {
    const suffix = "?release_check=" + crypto.randomUUID();
    const r = await request(live + "release-info.json" + suffix, options());
    const meta = await json(r, "운영 버전");
    need(
      meta.schema === 1 && meta.environment === "production" &&
        meta.commit === m.base &&
        meta.version === "v2.00.16",
      "이미 적용됐거나 운영 기준이 변경되었습니다. 재전송하지 마세요.",
    );
    const roster = await request(
      live + "data/public-compare-school-directory-v1.json" + suffix,
      options(),
    );
    need(
      roster.status === 200 &&
        roster.headers.get("content-type")?.startsWith("application/json"),
      "운영 학교 명부 응답을 확인할 수 없습니다.",
    );
    const data = new Uint8Array(await roster.arrayBuffer());
    need(
      data.length === 585817,
      "운영 학교 명부가 비었거나 크기가 바뀌었습니다.",
    );
    const b = new TextEncoder().encode("blob " + data.byteLength + "\0");
    const all = new Uint8Array(b.length + data.length);
    all.set(b);
    all.set(data, b.length);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-1", all));
    need(
      Array.from(digest, (n) => n.toString(16).padStart(2, "0")).join("") ===
        m.blob,
      "운영 학교 명부와 발행 명세가 일치하지 않습니다.",
    );
  }
}

export function createSession(request = fetch) {
  const client = new AuthClient({
    url: url + "/auth/v1",
    headers: { apikey },
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
    debug: false,
    fetch: (u, init) => {
      const target = new URL(u);
      need(
        target.origin === url && target.pathname.startsWith("/auth/v1/"),
        "인증 주소 오류",
      );
      return request(u, options(init));
    },
  });
  const execute = async (name, body) => {
    const { data, error } = await client.getSession();
    need(!error && data.session?.access_token, "세션이 만료되었습니다.");
    const r = await request(
      url + "/functions/v1/" + name,
      options({
        method: "POST",
        headers: {
          apikey,
          Authorization: "Bearer " + data.session.access_token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }, 45000),
    );
    if (!r.ok && body.action === "prod_quick_apply") {
      const reason = await r.json().catch(() => null);
      if (
        r.status === 409 &&
        [
          "public_base_mismatch",
          "controller_read_unverified",
          "controller_manifest_mismatch",
          "public_read_failed",
          "direct_confirmation_required",
          "release_in_progress",
          "direct_ci_required",
        ].includes(reason?.error)
      ) {
        throw new Stop(
          "서버가 적용을 보류했습니다. " + reason.error +
            " · 운영 이력부터 확인하세요.",
        );
      }
      throw new Stop("접수 여부를 확정할 수 없습니다. 다시 요청하지 마세요.");
    }
    const payload = await json(r, "관리자 서버");
    if (body.action === "prod_quick_apply") {
      need(r.status === 202, "접수 상태를 다시 확인하세요.");
    }
    return payload;
  };
  const access = (action) => execute("beagu-admin-access", { action });
  const manage = (body) => execute("beagu-release-manager-v1", body);
  return { client, access, manage };
}
function owner(proof) {
  need(
    proof?.permitted === true && proof?.role === "owner" &&
      proof.mfa_verified === true,
    "서버에서 소유자 권한과 MFA를 확인하지 못했습니다.",
  );
}
function idle(x) {
  need(
    x && Object.hasOwn(x, "job") && x.job === null &&
      x.direct_release_v1 === true &&
      x.quick_apply_v1 === true && x.dispatch_configured === true,
    "이미 진행 중인 작업이 있거나 배포 경로를 확인할 수 없습니다.",
  );
  const s = x.state;
  need(
    s?.production_sha === m.base && s.production_version === "v2.00.16" &&
      s.public_data_blob_sha === m.blob && s.draft_sha === m.base,
    "운영판, 공개 명부 또는 등록 후보가 변경되었습니다. 덮어쓰지 않습니다.",
  );
}
async function verifyAccess(session, input) {
  const { client, access } = session;
  const email = (await input("소유자 이메일", true)).trim();
  need(email.includes("@"), "이메일을 확인해 주세요.");
  const auth = await client.signInWithPassword({
    email,
    password: await input("비밀번호", true),
  });
  need(
    !auth.error && auth.data?.session,
    "로그인하지 못했습니다. 계정 또는 인증 서비스 상태를 확인하세요.",
  );
  const status = await access("status");
  need(
    status?.permitted === true && status.role === "owner" &&
      status.mfa_required === true,
    "등록된 소유자 계정과 2단계 인증이 필요합니다.",
  );
  const factors = await client.mfa.listFactors();
  const factor = factors.data?.totp?.find((x) => x.status === "verified");
  need(
    !factors.error && factor?.id,
    "검증된 인증 앱이 없습니다. 이 도구는 인증 설정을 변경하지 않습니다.",
  );
  const code = await input("등록된 인증 앱의 6자리 코드", true);
  need(/^\d{6}$/.test(code), "인증 코드 형식을 확인하세요.");
  const verified = await client.mfa.challengeAndVerify({
    factorId: factor.id,
    code,
  });
  need(
    !verified.error && verified.data?.access_token,
    "2단계 인증이 완료되지 않았습니다.",
  );
  owner(await access("verify"));
}

export async function run(
  { input, show, session, source = checkSource, publicCheck = checkLive, mode },
) {
  let attempted = false;
  try {
    if (mode !== "status") {
      await source();
      show("GitHub 명세와 공식 검사 6개가 일치합니다.");
      await publicCheck();
      show("운영 기준과 학교 명부를 두 번 확인했습니다.");
      if (mode === "check") return;
    }
    need(mode === "apply" || mode === "status", "잘못된 동작입니다.");
    await verifyAccess(session, input);
    const state = await session.manage({ action: "status" });
    if (mode === "status") {
      need(
        state && Object.hasOwn(state, "job") &&
          Array.isArray(state.recent_jobs) &&
          /^[0-9a-f]{40}$/.test(state.state?.production_sha) &&
          (state.job === null ||
            typeof state.job === "object" &&
              ["queued", "running"].includes(state.job.status)),
        "운영 상태가 불완전합니다. 재전송하지 마세요.",
      );
      show(
        state?.state?.production_sha === m.candidate
          ? "서버 이력에 v2.00.16.1 적용 기록이 있습니다."
          : state?.state?.production_sha === m.base
          ? "서버 운영판은 v2.00.16입니다."
          : "운영 기준이 변경되었습니다.",
      );
      show(
        state?.job
          ? "진행 중인 작업이 있습니다. 중복 요청하지 마세요."
          : "진행 중인 작업이 없습니다.",
      );
      if (state?.recent_jobs?.some((j) => j.to_sha === m.candidate)) {
        show("최근 이력에 이 후보의 요청이 있습니다.");
      }
      return;
    }
    idle(state);
    need(
      Array.isArray(state.recent_jobs) &&
        !state.recent_jobs.some((j) => j.to_sha === m.candidate),
      "접수 이력이 있거나 확인이 불가능합니다. 재전송하지 않습니다.",
    );
    show("운영판 v2.00.16 (" + m.base + ")");
    show("적용 대상 " + m.version + " (" + m.candidate + ")");
    show(summary);
    show("모든 방문자에게 적용되는 GitHub Pages 운영 배포 요청입니다.");
    const answer = await input(
      "동의하면 APPLY 5563b0bc 입력 · 그 외에는 취소",
      false,
    );
    if (answer !== "APPLY 5563b0bc") {
      show("취소했습니다.");
      return;
    }
    await source();
    await publicCheck();
    owner(await session.access("verify"));
    const current = await session.manage({ action: "status" });
    idle(current);
    need(
      Array.isArray(current.recent_jobs) &&
        !current.recent_jobs.some((j) => j.to_sha === m.candidate),
      "이 후보의 요청 이력을 다시 확인하세요.",
    );
    attempted = true;
    const receipt = await session.manage({
      action: "prod_quick_apply",
      candidate_sha: m.candidate,
      expected_production_sha: m.base,
      expected_draft_sha: m.base,
      version: m.version,
      summary,
      confirmed_direct: true,
    });
    need(
      receipt?.queued === true && receipt.action === "prod_quick_apply" &&
        receipt.service === "GitHub Actions" &&
        /^[0-9a-f-]{36}$/.test(receipt.job_id),
      "접수 여부가 불확실합니다. 재전송하지 마세요.",
    );
    show("접수 완료. 실제 게시와 운영 검증은 별도입니다. 재전송하지 마세요.");
  } catch (e) {
    if (e instanceof Stop) {
      if (attempted) {
        throw new Stop(
          e.message + " 재전송 금지 · 조회 전용 모드로 확인하세요.",
        );
      }
      throw e;
    }
    throw new Stop(
      attempted
        ? "응답을 확인할 수 없습니다. 재전송하지 말고 조회 전용으로 확인하세요."
        : "네트워크 또는 인증 확인이 중단되었습니다. 배포 요청을 보내지 않았습니다.",
    );
  } finally {
    if (session?.client) {
      try {
        const { data } = await session.client.getSession();
        if (data?.session) {
          const out = await session.client.signOut({ scope: "local" });
          if (out?.error) {
            show("이번 세션의 로그아웃 응답을 확인하지 못했습니다.");
          }
        }
      } catch {
        show("이번 세션의 종료를 확인하지 못했습니다.");
      }
    }
  }
}
