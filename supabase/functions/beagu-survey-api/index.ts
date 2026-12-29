import { createClient } from "https://esm.sh/@supabase/supabase-js@2.58.0";
import { createSurveyHandler } from "./handler.mjs";

const url = Deno.env.get("SUPABASE_URL")!;
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const allowed = new Set([
  "https://baeguindex.com",
  "https://www.baeguindex.com",
  "https://noam0127.github.io",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
]);

const bytes = new TextEncoder();
const hex = (buf: Uint8Array) => Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
const hash = async (s: string) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes.encode(s))));

const cors = (origin: string) => ({
  "Access-Control-Allow-Origin": allowed.has(origin) ? origin : "https://baeguindex.com",
  "Access-Control-Allow-Headers": "content-type, x-beagu-session, x-beagu-survey-token, apikey, authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
});

const send = (body: unknown, status: number, origin: string) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...cors(origin),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

const handleSurveyAction = createSurveyHandler({ admin, hash });

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin") || "";
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "POST") return send({ error: "METHOD_NOT_ALLOWED" }, 405, origin);
  if (origin && !allowed.has(origin)) return send({ error: "ORIGIN_NOT_ALLOWED" }, 403, origin);
  if ((Number(req.headers.get("Content-Length")) || 0) > 16_384) return send({ error: "TOO_LARGE" }, 413, origin);

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (bytes.encode(raw).byteLength > 16_384) return send({ error: "TOO_LARGE" }, 413, origin);
    body = JSON.parse(raw);
  } catch {
    return send({ error: "INVALID_JSON" }, 400, origin);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return send({ error: "INVALID_BODY" }, 400, origin);
  }

  try {
    const sessionToken = (req.headers.get("X-Beagu-Survey-Token") || "").trim();
    const levelToken = (req.headers.get("X-Beagu-Session") || "").trim();
    const result = await handleSurveyAction(body, { sessionToken, levelToken });
    return send(result.body, result.status, origin);
  } catch {
    return send({ error: "INTERNAL_ERROR" }, 500, origin);
  }
});
