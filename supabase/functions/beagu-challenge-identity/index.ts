import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';

// Legacy contract, now read-only: existing personal session or registered device
// proof is required. Visits must never issue a code or establish ownership.
const url = Deno.env.get('SUPABASE_URL')!;
const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const allowed = new Set([
  'https://baeguindex.com', 'https://www.baeguindex.com',
  'https://noam0127.github.io', 'http://localhost:8000', 'http://127.0.0.1:8000'
]);
const enc = new TextEncoder();
const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (value: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(value))));
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const cors = (origin: string) => ({
  'Access-Control-Allow-Origin': allowed.has(origin) ? origin : 'https://baeguindex.com',
  'Access-Control-Allow-Headers': 'content-type, x-beagu-session',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Vary': 'Origin'
});
const respond = (data: unknown, code: number, origin: string) =>
  new Response(JSON.stringify(data), { status: code, headers: {
    ...cors(origin), 'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'
  } });

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('Origin') || '';
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== 'POST') return respond({ error: 'METHOD_NOT_ALLOWED' }, 405, origin);
  if (origin && !allowed.has(origin)) return respond({ error: 'ORIGIN_NOT_ALLOWED' }, 403, origin);
  if ((Number(req.headers.get('Content-Length')) || 0) > 512) return respond({ error: 'TOO_LARGE' }, 413, origin);
  try {
    const sessionToken = (req.headers.get('X-Beagu-Session') || '').trim();
    if (!/^[a-f0-9]{64}$/.test(sessionToken)) return respond({ error: 'AUTH_REQUIRED' }, 401, origin);
    const sessionDigest = await sha256(sessionToken);
    const { data: session, error: sessionError } = await admin.from('beagu_level_sessions')
      .select('access_level,expires_at,identity_visitor_id,identity_campaign,member_id').eq('token_sha256', sessionDigest).maybeSingle();
    if (sessionError) return respond({ error: 'SESSION_UNAVAILABLE' }, 503, origin);
    if (!session || Number(session.access_level) < 1 ||
      !Number.isFinite(Date.parse(session.expires_at)) ||
      Date.parse(session.expires_at) <= Date.now()) {
      return respond({ error: 'AUTH_REQUIRED' }, 401, origin);
    }

    const raw = await req.text();
    if (enc.encode(raw).byteLength > 512) return respond({ error: 'TOO_LARGE' }, 413, origin);
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return respond({ error: 'INVALID_JSON' }, 400, origin); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return respond({ error: 'INVALID_BODY' }, 400, origin);
    const input = body as Record<string, unknown>;
    if (input.action !== 'issue' || Object.keys(input).some(k => !['action','visitor','deviceSecret'].includes(k))) {
      return respond({ error: 'INVALID_REQUEST' }, 400, origin);
    }
    // An authenticated personal session identifies the participant, never the device.
    const boundVisitor = session.identity_campaign === '2026' && typeof session.identity_visitor_id === 'string'
      ? session.identity_visitor_id.toLowerCase() : null;
    if (session.identity_visitor_id && (!boundVisitor || !uuid.test(boundVisitor)))
      return respond({ error: 'AUTH_REQUIRED' }, 401, origin);
    if (boundVisitor) {
      const { data: earned, error: earnedError } = await admin.rpc('beagu_has_earned_challenge_visitor', { p_visitor: boundVisitor });
      if (earnedError) return respond({ error: 'SESSION_UNAVAILABLE' }, 503, origin);
      if (Number(session.access_level) !== 2 || earned !== true)
        return respond({ error: 'AUTH_REQUIRED' }, 401, origin);
    }
    const hasProof=input.visitor!==undefined||input.deviceSecret!==undefined;
    // v2.02.38p(로컬 배치 45차): 자체설문 1스테이지(Lv.1 이상) 신규 개인회원은 세션의 member_id 로
    //  챌린지 참여 순번(949번~)을 발급받는다. 레거시 개인 세션(identity_visitor_id)은 기존 경로 그대로.
    const sessionMember = !boundVisitor && typeof session.member_id === 'string' && uuid.test(session.member_id)
      ? session.member_id.toLowerCase() : null;
    let data: Record<string, unknown> | null = null;
    let memberBound = false;
    if (sessionMember) {
      const { data: issued, error: issueError } = await admin.rpc('beagu_issue_member_challenge_identity_v1', {
        p_digest: sessionDigest,
      });
      if (issueError) {
        console.error('member challenge seq issuance error', issueError.code || 'UNKNOWN');
        return respond({ error: 'ISSUE_UNAVAILABLE' }, 503, origin);
      }
      const d = (issued && typeof issued === 'object' ? issued : {}) as Record<string, unknown>;
      if (d.ok !== true) return respond({ error: 'PERSONAL_PROOF_REQUIRED' }, 403, origin);
      memberBound = d.member_bound === true;
      data = {
        available: true,
        identityCode: d.identity_code,
        participantNo: d.participant_no,
        visitorId: d.visitor_id ?? sessionMember,
        level: 1,
        memberBound,
      };
    } else {
      if (hasProof && (typeof input.visitor !== 'string' || !uuid.test(input.visitor) ||
        typeof input.deviceSecret !== 'string' || !/^[a-f0-9]{64}$/.test(input.deviceSecret)))
        return respond({ error: 'INVALID_REQUEST' }, 400, origin);
      const { data: legacyData, error } = await admin.rpc('beagu_member_legacy_v1', {
        p_digest:sessionDigest,p_visitor:hasProof?String(input.visitor).toLowerCase():null,
        p_device_hash:hasProof?await sha256(String(input.deviceSecret)):null
      });
      if (error) {
        console.error('challenge code issuance error', error.code || 'UNKNOWN');
        return respond({ error: 'ISSUE_UNAVAILABLE' }, 503, origin);
      }
      if(legacyData?.error || legacyData?.available!==true)return respond({error:'PERSONAL_PROOF_REQUIRED'},403,origin);
      data = legacyData;
    }
    const visitor=data.visitorId;
    const number = Number(data?.participantNo);
    const code = data?.identityCode;
    if (!Number.isSafeInteger(number) || number < 1 ||
      typeof code !== 'string' || !/^(?:BG26-(?:[A-F0-9]{4}-){4}[A-F0-9]{4}|BG26-[A-HJ-NP-Z2-9]{6}-[A-HJ-NP-Z2-9]{6}|[A-HJ-NP-Z2-9]{10})$/.test(code)) {
      return respond({ error: 'INVALID_ISSUED_DATA' }, 503, origin);
    }
    if (boundVisitor) {
      const { data: owner, error: ownerError } = await admin.rpc('beagu_earned_challenge_visitor', { p_code: code });
      if (ownerError || owner !== boundVisitor) return respond({ error: 'OWNERSHIP_VERIFICATION_FAILED' }, 403, origin);
    }
    return respond({ participantNo: number, identityCode: code, visitorId: visitor, lv1Code: data.level===1,
      personalCode:true, level:data.level, lv2Access: Boolean(boundVisitor), memberBound: memberBound === true }, 200, origin);
  } catch (error) {
    console.error('challenge identity unexpected error', error instanceof Error ? error.name : 'Error');
    return respond({ error: 'INTERNAL_ERROR' }, 500, origin);
  }
});
