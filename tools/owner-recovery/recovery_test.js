// Offline tests. The SDK is real, all transports and interactive input are synthetic.
// No --allow-net, private credentials, files containing sessions or privileged keys.
import assert from "node:assert/strict";
import {
  checkLive,
  checkRuns,
  checkSource,
  createSession,
  run,
  Stop,
} from "./recovery.js";
import config from "./release.json" with { type: "json" };

const { manifest: m, summary } = config;
const repo = "noam0127/beagu-index";
const checks = [
  ["clean-release-validation", "Clean release code-only validation"],
  ["v121-authorization-privacy", "v1.21 authorization-privacy validation"],
  ["v121-school-data", "v1.21 school-data validation"],
  ["v121-browser-ui", "v1.21 browser-ui validation"],
  ["v121-ai-mcp-publication", "v1.21 ai-mcp-publication validation"],
  ["v121-games-challenge", "v1.21 games-challenge validation"],
];
function runs() {
  return {
    total_count: 6,
    workflow_runs: checks.map(([file, name], i) => ({
      id: 100 + i,
      run_attempt: 1,
      run_number: 10,
      head_repository: { full_name: repo },
      head_sha: m.candidate,
      event: "pull_request",
      path: ".github/workflows/" + file + ".yml",
      name,
      status: "completed",
      conclusion: "success",
    })),
  };
}
const json = (data, status = 200) => Response.json(data, { status });
function safeRequest(init) {
  assert.equal(init.credentials, "omit");
  assert.equal(init.redirect, "error");
  assert.equal(init.cache, "no-store");
  assert.ok(init.signal instanceof AbortSignal);
  const headers = new Headers(init.headers);
  assert.equal(headers.has("origin"), false);
  return headers;
}
function publicRead(init) {
  const headers = safeRequest(init);
  assert.equal(headers.has("apikey") || headers.has("authorization"), false);
  assert.equal(init.method ?? "GET", "GET");
}

Deno.test("pinned release and six distinct successful checks on that release", () => {
  assert.deepEqual(m, {
    schema: 1,
    action: "prod_apply",
    version: "v2.00.16.1",
    base: "cc1c83bda830c5e782bc47da54b43c54349da63b",
    candidate: "5563b0bcff63843b8fccee98ab6f6bcffd48d9ef",
    blob: "d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3",
  });
  checkRuns(runs());
  for (
    const change of [
      { head_sha: m.base },
      { head_repository: { full_name: "fork/example" } },
      { path: ".github/workflows/unexpected.yml" },
      { event: "push" },
      { run_attempt: 0 },
      { id: 101 },
      { name: "unexpected" },
      { status: "in_progress" },
      { conclusion: "failure" },
    ]
  ) {
    const data = runs();
    Object.assign(data.workflow_runs[0], change);
    assert.throws(() => checkRuns(data), Stop);
  }
  assert.throws(() => checkRuns({ ...runs(), total_count: 7 }), Stop);
  const data = runs();
  data.workflow_runs.push({
    ...data.workflow_runs[0],
    id: 777,
    run_number: 11,
    conclusion: "cancelled",
  });
  data.total_count++;
  assert.throws(() => checkRuns(data), Stop);
});
Deno.test("checkSource reads the exact public manifest, revision, comparison and full CI", async () => {
  const raw = "https://raw.githubusercontent.com/" + repo + "/",
    api = "https://api.github.com/repos/" + repo;
  const urls = [
    raw + "main/scripts/release-manager/normal-release-manifest.json",
    raw + m.candidate + "/release-candidate.json",
    api + "/compare/" + m.base + "..." + m.candidate,
    api + "/actions/runs?event=pull_request&head_sha=" + m.candidate +
    "&per_page=100",
  ];
  const source = async (overrides = {}) => {
    const rows = [m, { version: m.version, summary }, {
      status: "ahead",
      merge_base_commit: { sha: m.base },
      files: [{}],
    }, runs()];
    const seen = [];
    await checkSource((u, init) => {
      publicRead(init);
      assert.ok(urls.includes(u));
      seen.push(u);
      const idx = urls.indexOf(u);
      return json({ ...rows[idx], ...overrides[idx] });
    });
    assert.deepEqual(seen.sort(), urls.slice().sort());
  };
  await source();
  for (
    const change of [
      { 0: { blob: m.base } },
      { 0: { action: "prod_rollback" } },
      { 0: { unexpected: true } },
      { 1: { version: "v2.00.16.2" } },
      { 1: { summary: "changed" } },
      { 2: { merge_base_commit: { sha: m.candidate } } },
      { 2: { files: [] } },
      { 2: { files: Array(300).fill({}) } },
      { 3: { total_count: 8 } },
    ]
  ) {
    await assert.rejects(source(change), Stop);
  }
});
Deno.test("checkLive verifies the real local directory blob twice and rejects bad public bytes", async () => {
  const roster = await Deno.readFile(
    new URL(
      "../../data/public-compare-school-directory-v1.json",
      import.meta.url,
    ),
  );
  const meta = {
    schema: 1,
    version: "v2.00.16",
    commit: m.base,
    environment: "production",
  };
  const probe = async (index = -1, replacement) => {
    const queries = [];
    await checkLive((url, init) => {
      publicRead(init);
      const u = new URL(url), isMeta = queries.length % 2 === 0;
      assert.equal(u.origin, "https://baeguindex.com");
      assert.equal(
        u.pathname,
        isMeta
          ? "/release-info.json"
          : "/data/public-compare-school-directory-v1.json",
      );
      assert.ok(u.searchParams.get("release_check"));
      if (queries.push(u.search) - 1 === index) return replacement;
      return isMeta ? json(meta) : new Response(roster, {
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    });
    assert.equal(queries.length, 4);
    assert.notEqual(queries[0], queries[2]);
  };
  await probe();
  const corrupt = roster.slice();
  corrupt[corrupt.length - 1] ^= 1;
  for (
    const [i, response] of [
      [0, new Response("")],
      [2, json({ ...meta, version: m.version })],
      [0, json({ ...meta, commit: m.candidate })],
      [2, json({ ...meta, environment: "candidate" })],
      [1, new Response(roster, { headers: { "Content-Type": "text/plain" } })],
      [1, json({}, 503)],
      [3, json({})],
      [
        3,
        new Response(corrupt, {
          headers: { "Content-Type": "application/json" },
        }),
      ],
    ]
  ) {
    await assert.rejects(probe(i, response), Stop);
  }
});

function idle() {
  return {
    state: {
      production_sha: m.base,
      production_version: "v2.00.16",
      public_data_blob_sha: m.blob,
      draft_sha: m.base,
    },
    job: null,
    recent_jobs: [],
    direct_release_v1: true,
    quick_apply_v1: true,
    dispatch_configured: true,
    direct_candidate_ready: false,
  };
}
const receipt = {
  queued: true,
  action: "prod_quick_apply",
  service: "GitHub Actions",
  job_id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
  dispatch: "dispatched",
};
// The real AuthClient makes the password, list, challenge, verify and signout calls.
// Fake bearer values intentionally cannot be used as tokens against any server.
function harness(o = {}) {
  const log = [], writes = [], lines = [], hidden = [], violations = [];
  const user = {
    id: "fixture-user",
    factors: [{
      id: "fixture-factor",
      factor_type: "totp",
      status: o.factor ?? "verified",
    }],
  };
  const session = (access_token) => ({
    access_token,
    refresh_token: "fake-refresh",
    token_type: "bearer",
    expires_in: 3600,
    user,
  });
  let token = "fixture-first", checks = 0, states = 0, proofs = 0;
  const transport = (url, init) => {
    const u = new URL(url);
    const headers = safeRequest(init);
    assert.equal(u.origin, config.url);
    assert.equal(headers.get("apikey"), config.apikey);
    const p = u.pathname.replace("/auth/v1/", "").replace("/functions/v1/", "");
    assert.equal(init.method, p === "user" ? "GET" : "POST");
    const body = init.body ? JSON.parse(init.body) : {};
    log.push(p + (body.action ? "/" + body.action : ""));
    if (p === "token") {
      assert.equal(u.search, "?grant_type=password");
      assert.equal(body.email, "fixture@example.invalid");
      assert.equal(body.password, "fake-secret");
      return o.denyPassword
        ? json({ message: "rejected" }, 400)
        : json(session(token));
    }
    assert.equal(headers.get("Authorization"), "Bearer " + token);
    if (p === "user") return json(user);
    if (p === "factors/fixture-factor/challenge") {
      return json({ id: "challenge-example" });
    }
    if (p === "factors/fixture-factor/verify") {
      assert.deepEqual(body, {
        code: "000000",
        challenge_id: "challenge-example",
      });
      if (o.denyCode) return json({ message: "rejected" }, 400);
      token = "fixture-mfa";
      return json(session(token));
    }
    if (p === "logout") {
      assert.equal(u.search, "?scope=local");
      return new Response(null, { status: 204 });
    }
    if (p === "beagu-admin-access" && body.action === "status") {
      return json({
        permitted: true,
        role: o.role ?? "owner",
        mfa_required: true,
      });
    }
    assert.equal(token, "fixture-mfa");
    if (p === "beagu-admin-access" && body.action === "verify") {
      return json({
        permitted: true,
        role: "owner",
        mfa_verified: ++proofs !== o.denyProof,
      });
    }
    assert.equal(p, "beagu-release-manager-v1");
    if (body.action === "status") {
      const current = idle();
      o.state?.(current, ++states);
      return json(current);
    }
    assert.equal(body.action, "prod_quick_apply");
    writes.push(body);
    return o.reply ? o.reply() : json(receipt, 202);
  };
  const sdk = createSession(async (u, init) => {
    try {
      return await transport(u, init);
    } catch (e) {
      // Record assertion errors even when the SDK turns an exception into an auth error.
      if (e instanceof assert.AssertionError) violations.push(e);
      throw e;
    }
  });
  const responses = [
    "fixture@example.invalid",
    "fake-secret",
    o.code ?? "000000",
    o.answer ?? "APPLY 5563b0bc",
  ];
  const invoke = async (mode = "apply") => {
    try {
      await run({
        mode,
        session: sdk,
        show: (t) => lines.push(t),
        input: (_, mask) => {
          hidden.push(mask);
          return responses.shift();
        },
        source: () => {
          log.push("source");
        },
        publicCheck: () => {
          log.push("live");
          if (++checks === o.staleAt) throw new Stop("stale");
        },
      });
    } finally {
      assert.deepEqual(violations, []);
      assert.doesNotMatch(
        lines.join(" "),
        /fixture-|example\.invalid|fake-secret|000000|fake-refresh/,
      );
      assert.equal((await sdk.client.getSession()).data.session, null);
    }
  };
  return { invoke, writes, log, lines, hidden };
}

Deno.test("check-only requires no credentials or administrative calls", async () => {
  const h = harness();
  await h.invoke("check");
  assert.deepEqual(h.log, ["source", "live"]);
  assert.deepEqual(h.hidden, []);
});
Deno.test("status works independently of Pages and never submits a deployment", async () => {
  const h = harness({
    state: (x) => {
      x.job = { status: "queued" };
      x.recent_jobs = [{ to_sha: m.candidate }];
    },
  });
  await h.invoke("status");
  assert.deepEqual(h.log, [
    "token",
    "beagu-admin-access/status",
    "user",
    "factors/fixture-factor/challenge",
    "factors/fixture-factor/verify",
    "beagu-admin-access/verify",
    "beagu-release-manager-v1/status",
    "logout",
  ]);
  assert.deepEqual(h.hidden, [true, true, true]);
  assert.equal(h.writes.length, 0);
});
Deno.test("status never reports a malformed response as idle", async () => {
  for (
    const state of [
      (x) => delete x.job,
      (x) => delete x.recent_jobs,
      (x) => x.state.production_sha = null,
      (x) => x.job = { status: "unknown" },
    ]
  ) {
    const h = harness({ state });
    await assert.rejects(h.invoke("status"), Stop);
    assert.equal(h.writes.length, 0);
    assert.equal(h.lines.length, 0);
  }
});
Deno.test("password, role, enrolled factor, TOTP and server proof are required", async () => {
  for (
    const o of [
      { denyPassword: true },
      { role: "admin" },
      { factor: "unverified" },
      { code: "x" },
      { denyCode: true },
      { denyProof: 1 },
      { denyProof: 2 },
    ]
  ) {
    const h = harness(o);
    await assert.rejects(h.invoke(), Stop);
    assert.equal(h.writes.length, 0);
    if (!o.denyPassword) assert.equal(h.log.at(-1), "logout");
    if (!o.denyProof || o.denyProof === 1) {
      assert.ok(!h.log.includes("beagu-release-manager-v1/status"));
    }
  }
});
Deno.test("changed job, draft, publication, directory or prior submission blocks the write", async () => {
  for (
    const change of [
      (x) => x.job = { status: "queued" },
      (x) => delete x.job,
      (x) => x.state.production_sha = m.candidate,
      (x) => x.state.draft_sha = m.candidate,
      (x) => x.state.public_data_blob_sha = m.base,
      (x) => x.quick_apply_v1 = false,
      (x) => x.dispatch_configured = false,
      (x) => x.direct_release_v1 = false,
      (x) => x.recent_jobs = [{ to_sha: m.candidate, status: "failed" }],
      (x) => delete x.recent_jobs,
    ]
  ) {
    const h = harness({
      state: (x, n) => {
        if (n === 2) change(x);
      },
    });
    await assert.rejects(h.invoke(), Stop);
    assert.equal(h.writes.length, 0);
  }
  for (const staleAt of [1, 2]) {
    const h = harness({ staleAt });
    await assert.rejects(h.invoke(), Stop);
    assert.equal(h.writes.length, 0);
    if (staleAt === 1) assert.equal(h.hidden.length, 0);
  }
});
Deno.test("only exact explicit confirmation permits a single pinned request", async () => {
  const cancelled = harness({ answer: "yes" });
  await cancelled.invoke();
  assert.equal(cancelled.writes.length, 0);
  const h = harness();
  await h.invoke();
  assert.deepEqual(h.hidden, [true, true, true, false]);
  assert.deepEqual(h.writes, [{
    action: "prod_quick_apply",
    candidate_sha: m.candidate,
    expected_production_sha: m.base,
    expected_draft_sha: m.base,
    version: m.version,
    summary,
    confirmed_direct: true,
  }]);
  for (
    const action of [
      "source",
      "live",
      "beagu-admin-access/verify",
      "beagu-release-manager-v1/status",
    ]
  ) {
    assert.equal(h.log.filter((v) => v === action).length, 2);
  }
  assert.equal(h.log.at(-1), "logout");
});
Deno.test("ambiguous writes do not retry or fall back to another route", async () => {
  for (
    const reply of [
      () => {
        throw new Error("unknown");
      },
      () => new Response("", { status: 202 }),
      () => json(receipt, 200),
      () => json({ ...receipt, queued: false }, 202),
      () => json({ error: "unexpected" }, 503),
      () => json({ error: "public_base_mismatch" }, 409),
    ]
  ) {
    const h = harness({ reply });
    await assert.rejects(
      h.invoke(),
      (e) => e instanceof Stop && e.message.includes("재전송"),
    );
    assert.equal(h.writes.length, 1);
    assert.equal(h.log.at(-1), "logout");
  }
});
