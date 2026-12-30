// v2.02.37c · 학교 상세 하단 「역대 주관식 정보」 — Edge
//  · action:'list'    { schoolId }  → Lv.3(경험치 400)만: 연도 + 일반화 한 문장 목록
//  · action:'comment'               → v2.02.37c(로컬 배치 40차 · 석담님 2026-12-30 지시 "레벨3 댓글 삭제")부터 폐쇄.
//                                     410 Gone / { ok:false, error:'COMMENT_DISABLED' } 만 돌려준다. 저장·AI 요약·보상 경로 없음.
//  · 권한·문장 검사는 SQL(public.beagu_school_subjective_notes_v1 · school_note_sentence_ok_v1)이 최종 판정한다.
//  · 기존 beagu_private.school_subjective_comments_v1 테이블은 지우지 않는다(쓰기 경로만 닫음).
//  · 새 시크릿 없음. 배포: supabase functions deploy beagu-school-subjective-v1 --no-verify-jwt
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';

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

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('Origin') || '';
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== 'POST') return send({ error: 'METHOD_NOT_ALLOWED' }, 405, origin);
  if (origin && !allowed.has(origin)) return send({ error: 'ORIGIN_NOT_ALLOWED' }, 403, origin);
  if ((Number(req.headers.get('Content-Length')) || 0) > 4096) return send({ error: 'TOO_LARGE' }, 413, origin);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return send({ error: 'INVALID_JSON' }, 400, origin); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return send({ error: 'INVALID_BODY' }, 400, origin);

  const action = String(body.action || '');

  // v2.02.37c: 댓글 달기 기능 삭제 — 어떤 토큰·입력이어도 쓰기 경로에 닿지 않는다(410 Gone).
  if (action === 'comment') return send({ ok: false, error: 'COMMENT_DISABLED' }, 410, origin);

  const rawToken = (req.headers.get('X-Beagu-Session') || '').trim();
  if (!/^[a-f0-9]{64}$/.test(rawToken)) return send({ ok: false, error: 'AUTH_REQUIRED' }, 401, origin);
  const tokenHash = await hash(rawToken);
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

    return send({ ok: false, error: 'UNKNOWN_ACTION' }, 400, origin);
  } catch (err) {
    console.error('beagu-school-subjective-v1 error', err instanceof Error ? err.name : 'Error');
    return send({ ok: false, error: 'INTERNAL_ERROR' }, 500, origin);
  }
});
