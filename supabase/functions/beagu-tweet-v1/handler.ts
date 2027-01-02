declare const EdgeRuntime: { waitUntil(task: Promise<unknown>): void };
import { createClient } from "npm:@supabase/supabase-js@2.58.0";
import { prepare, classify, assess } from "./policy.mjs";
const env = (s: string) => Deno.env.get(s) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false },
});
const actions = new Set(
  "pass status list detail mine activity discussion feed alerts ledger read create edit delete view heart report appeal".split(
    " ",
  ),
);
const errors = [
  "SLOW",
  "ACTIVE",
  "EXPIRED",
  "LEVEL",
  "LOGIN",
  "STALE",
  "DENIED",
  "CLOSED",
  "REFRESH_DAY",
  "ONCE",
  "LIMIT50",
  "BALANCE",
  "LENGTH",
  "PRIVACY",
  "REVIEW",
  "AI",
  "DUPLICATE",
];
// Explicit safe default: unset or invalid -> 0 (no EXP deduction; auto-block off).
const expPenalty = () => {
  const raw = env("TWEET_EXP_PENALTY").trim();
  if (!raw) return 0;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0 && value <= 100 ? value : 0;
};
const ai = (text: string) =>
  assess(text, env("TWEET_FLASH_MODEL"), env("GEMINI_API_KEY"));
async function review(i: number) {
  const { data, error: inspectError } = await db.rpc("beagu_tweet_review_v1", {
    i,
    rev: 0,
    decision: "inspect",
    category: "other",
    penalty: 0,
  });
  if (inspectError) throw Error(inspectError.message);
  if (!data?.body) return;
  let decision = "manual",
    category = "other";
  const penalty = expPenalty();
  try {
    const result = await ai(prepare(data.body, 280).masked);
    if (["abuse", "privacy", "spam", "sexual", "other"].includes(result.reason))
      category = result.reason;
    if (
      env("TWEET_AUTO_REVIEW") === "true" &&
      ["allow", "block"].includes(result.decision) &&
      result.private === false &&
      (result.decision !== "block" || (penalty >= 1 && penalty <= 100))
    )
      decision = result.decision;
  } catch {
    /* keep manual */
  }
  const { error: decideError } = await db.rpc("beagu_tweet_review_v1", {
    i,
    rev: data.version,
    decision,
    category,
    penalty,
  });
  if (decideError) throw Error(decideError.message);
}
export async function handle(req: Request) {
  const origin = req.headers.get("origin") || "";
  const headers = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers":
      "content-type,x-beagu-session,authorization",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
    "Cache-Control": "private,no-store",
  };
  const reply = (value: unknown, status = 200) =>
    Response.json(value, { status, headers });
  if (!origin || !env("TWEET_ORIGINS").split(",").includes(origin))
    return new Response(null, { status: 403 });
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST" || env("TWEET_ENABLED") !== "true")
    return reply({ error: "OFF" }, 503);
  try {
    const token = req.headers.get("X-Beagu-Session") || "";
    const digest = /^[a-f0-9]{64}$/.test(token)
      ? Array.from(
          new Uint8Array(
            await crypto.subtle.digest(
              "SHA-256",
              new TextEncoder().encode(token),
            ),
          ),
          (v) => v.toString(16).padStart(2, "0"),
        ).join("")
      : "";
    const rpc = async (p: object) => {
      const { data, error } = await db.rpc("beagu_tweet_v1", {
        p_digest: digest,
        p,
      });
      if (error) throw Error(error.message);
      return data;
    };
    const raw = await req.text();
    if (raw.length > 12000) return reply({ error: "LENGTH" }, 413);
    const parsed = JSON.parse(raw);
    if (parsed.action === "staff") {
      const jwt = req.headers
        .get("Authorization")
        ?.match(/^Bearer ([A-Za-z0-9._-]+)$/)?.[1];
      if (!jwt) return reply({ error: "FORBIDDEN" }, 403);
      const { data: verified, error } = await db.auth.getUser(jwt);
      if (error || !verified.user) return reply({ error: "FORBIDDEN" }, 403);
      const payload = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const claims = JSON.parse(
        atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, "=")),
      );
      if (
        claims.sub !== verified.user.id ||
        claims.aal !== "aal2" ||
        !claims.session_id
      )
        return reply({ error: "FORBIDDEN" }, 403);
      const { data, error: failed } = await db.rpc("beagu_tweet_staff_v1", {
        staff: verified.user.id,
        sid: claims.session_id,
        operation: parsed.operation,
        i: parsed.id ?? null,
        rev: parsed.version ?? null,
        category: parsed.category ?? "other",
        penalty: expPenalty(),
      });
      return failed ? reply({ error: "FORBIDDEN" }, 403) : reply(data);
    }
    const {
      action,
      id,
      version,
      after,
      before,
      offset,
      topic,
      on,
      day,
      body,
      nonce,
      omit,
    } = parsed;
    if (
      !actions.has(action) ||
      [id, after, before, offset, version, parsed.through, parsed.bucket].some(
        (x) => x != null && (!Number.isSafeInteger(x) || x < 0),
      )
    )
      throw Error("INVALID");
    if (["heart", "report"].includes(action) && typeof on !== "boolean")
      throw Error("INVALID");
    if (action === "feed" && env("TWEET_FEED") === "false")
      return reply({ rows: [] });
    if (["alerts", "read"].includes(action) && env("TWEET_ALERTS") === "false")
      return reply({ rows: [] });
    if (
      ["create", "edit", "pass", "heart"].includes(action) &&
      env("TWEET_WRITES") === "false"
    )
      return reply({ error: "PAUSED" }, 503);
    const p = {
      action,
      id,
      version,
      after,
      before,
      offset,
      topic,
      on,
      day,
      nonce,
      scope:
        parsed.scope === "post" || parsed.scope === "comment"
          ? parsed.scope
          : undefined,
      through: parsed.through,
      bucket: parsed.bucket,
      kind: typeof parsed.kind === "string" ? parsed.kind : undefined,
    };
    if (["create", "edit"].includes(action)) {
      const access = await rpc({ action: "prepare", intent: action, id });
      if (access.level < 1) throw Error("LEVEL");
      const input = prepare(body, access.until ? 280 : 140);
      const checked = classify(
        input,
        await ai(input.masked),
        Array.isArray(omit) ? omit : [],
        {
          schoolChips:
            access.school_chips === true || parsed.schoolChips === true,
        },
      );
      Object.assign(p, checked);
      if (action === "create" && id != null)
        Object.assign(p, { chips: [], featured: false });
    }
    const data = await rpc(p);
    if (action === "status" && env("TWEET_ALERTS") === "false") data.unread = 0;
    if (action === "report" && on)
      EdgeRuntime.waitUntil(
        review(id).catch((err) => {
          console.error(
            "beagu-tweet review failed:",
            err instanceof Error ? err.message : String(err),
          );
        }),
      );
    return reply(data);
  } catch (e) {
    const key =
      e instanceof Error && errors.includes(e.message)
        ? e.message
        : "UNAVAILABLE";
    return reply({ error: key }, key === "UNAVAILABLE" ? 503 : 400);
  }
}
