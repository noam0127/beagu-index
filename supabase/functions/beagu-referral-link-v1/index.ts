import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';

// Private referral-link issuer. A challenge identity is NOT a login credential.
// The enrollment gate stays closed until the actual Google Form submission path
// is wired and independently verified. No settings are changed by this code.
// Only an actual integer credit returned by the database can activate Lv2.
function verifiedReferralCredit(profile: {level?: unknown; validReferrals?: unknown} | null | undefined) {
  const raw = profile?.validReferrals;
  const count = typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0 ? raw : 0;
  return { count, earned: profile?.level === 2 && count >= 1 };
}
const endpoint = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const referralKey = Deno.env.get('BEAGU_REFERRAL_HMAC_KEY') || '';
const db = createClient(endpoint, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const allowedOrigins = new Set([
  'https://baeguindex.com', 'https://www.baeguindex.com',
  'https://noam0127.github.io', 'http://localhost:8000', 'http://127.0.0.1:8000',
]);
const encoder = new TextEncoder();
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const digest = async (data: string) =>
  hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(data))));
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const codePattern =
  /^(?:BG26-(?:[A-F0-9]{4}-){4}[A-F0-9]{4}|BG26-[A-HJ-NP-Z2-9]{6}-[A-HJ-NP-Z2-9]{6}|[A-HJ-NP-Z2-9]{10})$/;
const cors = (origin: string) => ({
  'Access-Control-Allow-Origin': allowedOrigins.has(origin) ? origin : 'https://baeguindex.com',
  'Access-Control-Allow-Headers': 'content-type, x-beagu-session',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '3600',
  Vary: 'Origin',
});
const json = (origin: string, status: number, data: unknown) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      ...cors(origin), 'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  });
// Reuse the existing MFA-managed revision ledger; no new table or public writer.
// The proof entry belongs to this specific verified Form, not an arbitrary future Form.
const referralFormAliases = new Set([
  'https://forms.gle/TPyCakK6Sj2zchRy7',
  'https://docs.google.com/forms/d/e/1FAIpQLSf3fY3b4amMyIpBLpU4tK69Bf3ZNVQ2r7eH2vBUUn0gxz7lYQ/viewform',
]);
async function referralPolicy(): Promise<{revision:number;surveyUrl:string;open:boolean}> {
  const {data,error}=await db.from('beagu_link_policy_revisions_v1')
    .select('revision,config').order('revision',{ascending:false}).limit(1).maybeSingle();
  const cfg=data?.config;
  if(error||!Number.isSafeInteger(data?.revision)||data.revision<1||!cfg||cfg.schema!==1||!['survey-open','home','survey-closed','individual'].includes(cfg.mode)||
     !cfg.routes||!['home','survey','game'].includes(cfg.routes.survey))
    throw Error('LINK_POLICY_UNAVAILABLE');
  const open=(cfg.mode==='survey-open'||(cfg.mode==='individual'&&cfg.routes.survey==='survey'))&&referralFormAliases.has(cfg.surveyUrl);
  return {revision:data.revision,surveyUrl:typeof cfg.surveyUrl==='string'?cfg.surveyUrl:'',open};
}
async function referralToken(visitor: string, code: string) {
  // Deterministic, opaque, site-specific token: no identity code in the URL.
  // Never reuse a database service role key for token signing.
  // Keep this dedicated key stable; explicit rotation invalidates existing referral URLs.
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(referralKey), { name: 'HMAC', hash: 'SHA-256' },
    false, ['sign'],
  );
  const mac = await crypto.subtle.sign(
    'HMAC', key, encoder.encode('BEAGU_REFERRAL_V1|' + visitor + '|' + code),
  );
  return hex(new Uint8Array(mac));
}
Deno.serve(async (req) => {
  const origin = req.headers.get('Origin') || '';
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== 'POST') return json(origin, 405, { error: 'METHOD_NOT_ALLOWED' });
  if (origin && !allowedOrigins.has(origin)) return json(origin, 403, { error: 'ORIGIN_NOT_ALLOWED' });
  if ((Number(req.headers.get('Content-Length')) || 0) > 2048)
    return json(origin, 413, { error: 'TOO_LARGE' });
  try {
    const sessionToken = (req.headers.get('X-Beagu-Session') || '').trim();
    if (!/^[0-9a-f]{64}$/.test(sessionToken))
      return json(origin, 401, { error: 'AUTH_REQUIRED' });
    const { data: session, error: sessionError } = await db
      .from('beagu_level_sessions')
      .select('access_level,expires_at,identity_visitor_id,identity_campaign')
      .eq('token_sha256', await digest(sessionToken))
      .maybeSingle();
    if (sessionError) return json(origin, 503, { error: 'SESSION_UNAVAILABLE' });
    if (!session || Number(session.access_level) < 1 ||
        !Number.isFinite(Date.parse(session.expires_at)) ||
        Date.parse(session.expires_at) <= Date.now())
      return json(origin, 401, { error: 'AUTH_REQUIRED' });

    // Rollout gate: do not create device claims while Google Forms attribution is unverified.
    if (Deno.env.get('BEAGU_REFERRAL_LINK_ENABLED') !== 'true' || referralKey.length < 32)
      return json(origin, 503, { error: 'REFERRAL_NOT_READY' });

    const raw = await req.text();
    if (encoder.encode(raw).byteLength > 2048)
      return json(origin, 413, { error: 'TOO_LARGE' });
    let body: Record<string, unknown>;
    try { body = JSON.parse(raw); }
    catch { return json(origin, 400, { error: 'INVALID_JSON' }); }
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        body.action !== 'issue' || typeof body.visitor !== 'string' ||
        !uuidPattern.test(body.visitor) || typeof body.identityCode !== 'string' ||
        !codePattern.test(body.identityCode))
      return json(origin, 400, { error: 'INVALID_REQUEST' });
    const visitor = body.visitor.toLowerCase();
    const identityCode = body.identityCode;
    if (session.identity_visitor_id && session.identity_visitor_id !== visitor)
      return json(origin, 403, { error: 'VISITOR_MISMATCH' });

    // Read-only retrieval remains available if invitation sharing is closed.
    // If policy is unavailable, do not create new referral profiles or codes.
    let policy: Awaited<ReturnType<typeof referralPolicy>> | null = null;
    try { policy = await referralPolicy(); }
    catch (_) { /* fail closed for new issuance, not for earned records */ }
    const referralsOpen = policy?.open === true;

    // Personal Lv2 sessions are already authenticated to the participant.
    // Retrieve the existing link read-only; do not bind the new device or enroll again.
    if (session.identity_visitor_id) {
      if (session.identity_campaign !== '2026' || Number(session.access_level) !== 2)
        return json(origin, 403, { error: 'OWNERSHIP_VERIFICATION_FAILED' });
      const { data: owner, error: ownerError } = await db.rpc('beagu_earned_challenge_visitor', { p_code: identityCode });
      if (ownerError) return json(origin, 503, { error: 'SESSION_UNAVAILABLE' });
      if (owner !== session.identity_visitor_id)
        return json(origin, 403, { error: 'OWNERSHIP_VERIFICATION_FAILED' });
      const proofToken = await referralToken(visitor, identityCode);
      const { data: existing, error: proofError } = await db.rpc('beagu_referral_existing_link_v1', {
        p_visitor: visitor, p_identity_code: identityCode, p_referral_hash: await digest(proofToken),
      });
      if (proofError) return json(origin, 503, { error: 'REFERRAL_UNAVAILABLE' });
      const credit = verifiedReferralCredit(existing);
      if (!credit.earned || typeof existing?.shortCode !== 'string' || !/^[A-Za-z0-9_-]{8}$/.test(existing.shortCode))
        return json(origin, 403, { error: 'OWNERSHIP_VERIFICATION_FAILED' });
      return json(origin, 200, {
        shortLink: 'https://baeguindex.com/r/#' + existing.shortCode,
        link: 'https://baeguindex.com/survey.html?ref=' + proofToken,
        level: 2, validReferrals: credit.count, provisional: true, referralsOpen,
      });
    }

    // A verified challenge code + a local, per-device random secret is required.
    // Bound claims reject attempts from another device that knows the UUID alone.
    if (typeof body.deviceSecret !== 'string' || !/^[0-9a-f]{64}$/.test(body.deviceSecret))
      return json(origin, 400, { error: 'INVALID_REQUEST' });
    const token = await referralToken(visitor, identityCode);
    const args = {p_visitor: visitor, p_identity_code: identityCode, p_referral_hash: await digest(token)};
    const deviceHash = await digest(body.deviceSecret);
    // Existing-link recovery never creates a referral profile or short code.
    const readExisting = async () => await db.rpc('beagu_referral_existing_link_v1', args);
    const validExisting = (row: any) => typeof row?.shortCode === 'string' && /^[A-Za-z0-9_-]{8}$/.test(row.shortCode);
    const recovered = (row: any) => json(origin, 200, {
      shortLink: 'https://baeguindex.com/r/#' + row.shortCode,
      link: 'https://baeguindex.com/survey.html?ref=' + token,
      level: 1, validReferrals: verifiedReferralCredit(row).count,
      provisional: false, referralsOpen: false,
    });
    let enrollment;
    if (policy?.open) {
      // This is the only new-referral write path. Its SQL takes the policy
      // lock and rechecks the revision and trusted alias before any writes.
      const {data: issued,error: issueError}=await db.rpc('beagu_referral_issue_guarded_v1',{
        ...args,p_device_hash:deviceHash,p_expected_revision:policy.revision,
        p_expected_survey_url:policy.surveyUrl,
      });
      if (issueError) {
        if (issueError.code==='28000') {
          const {data: existing,error: proofError}=await readExisting();
          if (!proofError&&validExisting(existing)) return recovered(existing);
          return json(origin,403,{error:'OWNERSHIP_VERIFICATION_FAILED'});
        }
        if (issueError.code==='42501') return json(origin,503,{error:'REFERRAL_NOT_READY'});
        return json(origin,503,{error:'REFERRAL_UNAVAILABLE'});
      }
      // A changed policy (including a newly closed route) must be re-read on
      // a new request. No direct enrollment or short-code fallback.
      if (issued?.decision==='policy_changed'||issued?.decision==='inactive')
        return json(origin,503,{error:'LINK_POLICY_UNAVAILABLE'});
      if (issued?.decision!=='issued'||issued?.revision!==policy.revision||!validExisting(issued))
        return json(origin,503,{error:'REFERRAL_UNAVAILABLE'});
      enrollment=issued;
    } else {
      // Check that the link already exists BEFORE the old binding verifier.
      // The verifier may establish a legacy device claim for this existing
      // link; it cannot enroll or allocate a referral code in this branch.
      const {data: existing,error: proofError}=await readExisting();
      if (proofError) return json(origin,503,{error:'REFERRAL_UNAVAILABLE'});
      if (!validExisting(existing))
        return json(origin,policy?409:503,{error:policy?'REFERRAL_CAMPAIGN_INACTIVE':'LINK_POLICY_UNAVAILABLE'});
      const {data: bound,error: bindingError}=await db.rpc('beagu_issue_challenge_identity_bound',{
        p_visitor:visitor,p_device_hash:deviceHash,p_existing_code:identityCode,
      });
      if (bindingError?.code==='28000') return recovered(existing);
      if (bindingError||bound?.identity_code!==identityCode)
        return json(origin,403,{error:'OWNERSHIP_VERIFICATION_FAILED'});
      enrollment=existing;
    }
    const credit = verifiedReferralCredit(enrollment);
    if (credit.earned && (Number(session.access_level) < 2 || !session.identity_visitor_id)) {
      // Compare-and-set: an expired or concurrently rebound session must never
      // be upgraded using a stale ownership check.
      let upgrade = db.from('beagu_level_sessions')
        .update({ access_level: 2, identity_campaign: '2026', identity_visitor_id: visitor })
        .eq('token_sha256', await digest(sessionToken))
        .eq('access_level', session.access_level)
        .lte('access_level', 2)
        .gt('expires_at', new Date().toISOString());
      upgrade = session.identity_visitor_id
        ? upgrade.eq('identity_visitor_id', visitor)
        : upgrade.is('identity_visitor_id', null);
      const { data: updated, error: upgradeError } = await upgrade
        .select('access_level,identity_visitor_id').maybeSingle();
      if (upgradeError || !updated || Number(updated.access_level) !== 2 ||
          updated.identity_visitor_id !== visitor)
        return json(origin, 503, { error: 'SESSION_UPGRADE_UNAVAILABLE' });
    }
    const shortCode = enrollment?.shortCode;
    if (typeof shortCode !== 'string' || !/^[A-Za-z0-9_-]{8}$/.test(shortCode))
      return json(origin, 503, { error: 'REFERRAL_UNAVAILABLE' });
    return json(origin, 200, {
      shortLink: 'https://baeguindex.com/r/#' + shortCode,
      link: 'https://baeguindex.com/survey.html?ref=' + token,
      level: credit.earned ? 2 : 1,
      validReferrals: credit.count,
      provisional: credit.earned, referralsOpen,
    });
  } catch (err) {
    console.error('referral link unexpected error', err instanceof Error ? err.name : 'Unknown');
    return json(origin, 500, { error: 'INTERNAL_ERROR' });
  }
});
