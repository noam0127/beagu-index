// v2.02.28s · 학교 상세 하단 「역대 주관식 정보」와 댓글 — Edge (운영 DB 미적용 후보, 자정 통합 배포용)
//  · action:'list'    { schoolId }                      → Lv.3(경험치 400)만: 연도 + 일반화 한 문장 목록
//  · action:'comment' { schoolId, year, text }          → Lv.3만: 먼저 저장(pending) → AI 요약·검토 → 게시 + EXP·배구공 보상
//  · 권한·상한·보상·문장 검사는 SQL(public.beagu_school_subjective_* · school_note_sentence_ok_v1)이 최종 판정한다.
//  · AI: GEMINI_API_KEY(우선) → GROQ_API_KEY(백업). 둘 다 없거나 실패하면 보수적 로컬 폴백, 그래도 안 되면 보류(hold).
//  · 새 시크릿 없음(기존 QA 키 이름 재사용). 배포: supabase functions deploy beagu-school-subjective-v1 --no-verify-jwt
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import {
  buildSummaryPrompt, normalizeAiOutput, fallbackSummary, isCommentTextValid,
} from '../_shared/school-subjective-summary-v1.mjs';

const url = Deno.env.get('SUPABASE_URL')!;
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const allowed = new Set([
  'https://baeguindex.com', 'https://www.baeguindex.com', 'https://noam0127.github.io',
  'http://localhost:8000', 'http://127.0.0.1:8000',
]);
const cors = (origin: string) => ({
  'Access-Control-Allow-Origin': allowed.has(origin) ? origin : 'https://baeguindex.com',
  'Access-Control-Allow-Headers': 'content-type, x-beagu-session, apikey, authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Vary': 'Origin',
});
const send = (body: unknown, status: number, origin: string) => new Response(JSON.stringify(body), {
  status,
  headers: {
    ...cors(origin), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(status === 503 && body && typeof body === 'object' && 'error' in body && (body as { error?: string }).error === 'READ_BUSY' ? { 'Retry-After': '2' } : {}),
  },
});
const bytes = new TextEncoder();
const hex = (buf: Uint8Array) => Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
const hash = async (s: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.encode(s))));
const SCHOOL_RE = /^[A-Z0-9]{7}$/;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function callAi(prompt: string): Promise<string | null> {
  const geminiKey = Deno.env.get('GEMINI_API_KEY') || '';
  if (geminiKey) {
    try {
      const model = Deno.env.get('GEMINI_MODEL') || 'gemini-2.0-flash';
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(12000),
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 200, responseMimeType: 'text/plain' },
          }),
        },
      );
      if (r.ok) {
        const d = await r.json();
        const text = (d?.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p?.text || '').join('');
        if (text) return text;
      }
    } catch (_) { /* next provider */ }
  }
  const groqKey = Deno.env.get('GROQ_API_KEY') || '';
  if (groqKey) {
    try {
      const model = Deno.env.get('GROQ_MODEL') || 'openai/gpt-oss-120b';
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${groqKey}` },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], temperature: 0.2, max_tokens: 160 }),
      });
      if (r.ok) {
        const d = await r.json();
        const text = d?.choices?.[0]?.message?.content;
        if (typeof text === 'string' && text) return text;
      }
    } catch (_) { /* fall through */ }
  }
  return null;
}

async function summarize(rawText: string, year: number): Promise<{ sentence: string | null; via: 'ai' | 'fallback' | 'none' }> {
  const prompt = buildSummaryPrompt(rawText, year);
  const ai = await callAi(prompt);
  if (ai) {
    const cleaned = normalizeAiOutput(ai);
    if (cleaned) return { sentence: cleaned, via: 'ai' };
  }
  const fb = fallbackSummary(rawText);
  if (fb) return { sentence: fb, via: 'fallback' };
  return { sentence: null, via: 'none' };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('Origin') || '';
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== 'POST') return send({ error: 'METHOD_NOT_ALLOWED' }, 405, origin);
  if (origin && !allowed.has(origin)) return send({ error: 'ORIGIN_NOT_ALLOWED' }, 403, origin);
  if ((Number(req.headers.get('Content-Length')) || 0) > 4096) return send({ error: 'TOO_LARGE' }, 413, origin);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return send({ error: 'INVALID_JSON' }, 400, origin); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return send({ error: 'INVALID_BODY' }, 400, origin);

  const rawToken = (req.headers.get('X-Beagu-Session') || '').trim();
  if (!/^[a-f0-9]{64}$/.test(rawToken)) return send({ ok: false, error: 'AUTH_REQUIRED' }, 401, origin);
  const tokenHash = await hash(rawToken);
  const action = String(body.action || '');
  const schoolId = typeof body.schoolId === 'string' ? body.schoolId.trim() : '';
  if (!SCHOOL_RE.test(schoolId)) return send({ ok: false, error: 'INVALID_SCHOOL' }, 400, origin);

  try {
    if (action === 'list') {
      if (Object.keys(body).some((k) => !['action', 'schoolId'].includes(k))) return send({ ok: false, error: 'INVALID_BODY' }, 400, origin);
      const { data, error } = await admin.rpc('beagu_school_subjective_notes_v1', { p_token_hash: tokenHash, p_school_id: schoolId });
      if (error || !data) return send({ ok: false, error: 'NOTES_UNAVAILABLE' }, 503, origin);
      if (data.error === 'AUTH_REQUIRED') return send(data, 401, origin);
      if (data.error === 'LEVEL3_REQUIRED') return send(data, 403, origin);
      if (data.error) return send(data, 400, origin);
      return send(data, 200, origin);
    }

    if (action === 'comment') {
      if (Object.keys(body).some((k) => !['action', 'schoolId', 'year', 'text'].includes(k))) return send({ ok: false, error: 'INVALID_BODY' }, 400, origin);
      const year = Number(body.year);
      const text = typeof body.text === 'string' ? body.text : '';
      if (!Number.isInteger(year) || year < 2023 || year > 2100) return send({ ok: false, error: 'INVALID_YEAR' }, 400, origin);
      if (!isCommentTextValid(text)) return send({ ok: false, error: 'INVALID_TEXT' }, 400, origin);

      // 1) 먼저 저장(대기) — 서버가 Lv.3·상한·중복을 판정한다.
      const submitted = await admin.rpc('beagu_school_subjective_comment_v1', {
        p_token_hash: tokenHash, p_school_id: schoolId, p_year: year, p_text: text.trim(),
      });
      if (submitted.error || !submitted.data) return send({ ok: false, error: 'COMMENT_UNAVAILABLE' }, 503, origin);
      const s = submitted.data;
      if (s.ok !== true) {
        if (s.error === 'AUTH_REQUIRED') return send(s, 401, origin);
        if (s.error === 'LEVEL3_REQUIRED') return send(s, 403, origin);
        const status = s.error === 'DAILY_LIMIT_REACHED' || s.error === 'SCHOOL_DAILY_LIMIT_REACHED' || s.error === 'DUPLICATE_COMMENT' ? 429 : 400;
        return send(s, status, origin);
      }
      const commentId = String(s.comment_id || '');

      // 2) AI 요약·익명화 → 3) 최종 게시/보류.
      const { sentence, via } = await summarize(text, year);
      if (sentence) {
        const fin = await admin.rpc('beagu_school_subjective_finalize_v1', {
          p_comment_id: commentId, p_decision: 'publish', p_sentence: sentence, p_note: 'ai:' + via,
        });
        if (!fin.error && fin.data && fin.data.ok === true) {
          const f = fin.data;
          return send({
            ok: true, status: f.status === 'published' ? 'published' : 'pending_review',
            comment_id: commentId, year: f.year || year, sentence: f.sentence || sentence,
            award: f.award || null, daily_used: s.daily_used, daily_limit: s.daily_limit,
            school_daily_limit: s.school_daily_limit,
          }, 200, origin);
        }
        if (!fin.error && fin.data?.error === 'INVALID_SENTENCE') {
          // AI 문장이 안전 검사를 통과하지 못하면 게시하지 않고 보류한다.
        }
      }
      const hold = await admin.rpc('beagu_school_subjective_finalize_v1', {
        p_comment_id: commentId, p_decision: 'hold', p_sentence: null, p_note: sentence ? 'summary rejected by safety check' : 'ai unavailable',
      });
      if (hold.error) return send({ ok: false, error: 'COMMENT_UNAVAILABLE' }, 503, origin);
      return send({
        ok: true, status: 'pending_review', comment_id: commentId, year,
        daily_used: s.daily_used, daily_limit: s.daily_limit, school_daily_limit: s.school_daily_limit,
      }, 200, origin);
    }

    return send({ ok: false, error: 'UNKNOWN_ACTION' }, 400, origin);
  } catch (err) {
    console.error('beagu-school-subjective-v1 error', err instanceof Error ? err.name : 'Error');
    await sleep(0);
    return send({ ok: false, error: 'INTERNAL_ERROR' }, 500, origin);
  }
});
