import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
// Server-to-server endpoint: ONLY a Google Apps Script installable form-submit
// trigger may send validated form-response metadata to this function.
// No raw school answers, names, email addresses, free text, or IPs are accepted.
const url=Deno.env.get('SUPABASE_URL')!;
const dbKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const hmacKey=Deno.env.get('BEAGU_REFERRAL_HMAC_KEY')||'';
const ingestKey=Deno.env.get('BEAGU_REFERRAL_INGEST_SECRET')||'';
const db=createClient(url,dbKey,{auth:{persistSession:false,autoRefreshToken:false}});
const enc=new TextEncoder();
const hex=(bytes:Uint8Array)=>[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const proofPattern=/^BR1\.([a-f0-9]{64})\.([a-f0-9-]{36})\.(\d{10})\.([a-f0-9]{64})$/;
const eventPattern=/^[A-Za-z0-9_-]{8,180}$/;
const response=(status:number,data:unknown)=>new Response(JSON.stringify(data),{
  status,headers:{'Content-Type':'application/json; charset=utf-8',
  'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
});
// The policy ledger was introduced after the 2026 survey began. Earlier
// authenticated submissions must remain recoverable. A read failure is not
// interpreted as an open campaign. Only an explicit survey-closed revision
// blocks credit at the trusted Form submission timestamp; home mode redirects
// web traffic but does not itself close the external Form.
async function surveyClosedAt(submittedAt:number):Promise<boolean> {
  const {data,error}=await db.from('beagu_link_policy_revisions_v1')
    .select('revision,config').lte('changed_at',new Date(submittedAt).toISOString())
    .order('revision',{ascending:false}).limit(1).maybeSingle();
  if(error)throw Error('LINK_POLICY_UNAVAILABLE');
  if(!data){
    const first=await db.from('beagu_link_policy_revisions_v1').select('revision,changed_at')
      .order('revision',{ascending:true}).limit(1).maybeSingle();
    if(first.error||!first.data||first.data.revision!==1||
       !Number.isFinite(Date.parse(first.data.changed_at))||submittedAt>=Date.parse(first.data.changed_at))
      throw Error('LINK_POLICY_UNAVAILABLE');
    return false;
  }
  if(data.config?.schema!==1||!['survey-open','survey-closed','home','individual'].includes(data.config.mode))
    throw Error('LINK_POLICY_UNAVAILABLE');
  return data.config.mode==='survey-closed';
}
async function sha(s:string){return new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s)));}
async function hmac(s:string) {
  const key=await crypto.subtle.importKey('raw',enc.encode(hmacKey),
    {name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(s))));
}
async function matches(a:string,b:string) {
  // Check a fixed 32-byte digest without secret-dependent early exits.
  const [left,right]=await Promise.all([sha(a),sha(b)]);
  let mismatch=0;
  for(let i=0;i<32;i++)mismatch|=left[i]^right[i];
  return mismatch===0;
}
Deno.serve(async req=>{
  if(req.method!=='POST')return response(405,{error:'METHOD_NOT_ALLOWED'});
  // Credentials can be checked with a read-only preflight even while live credit
  // remains disabled. This lets the Form owner verify the shared secret safely.
  if(hmacKey.length<32 || ingestKey.length<32)
    return response(503,{error:'REFERRAL_SECRETS_UNAVAILABLE'});
  if((Number(req.headers.get('content-length'))||0)>2048)
    return response(413,{error:'TOO_LARGE'});
  const provided=req.headers.get('X-Beagu-Referral-Ingest-Token')||'';
  if(provided.length<32 || provided.length>256 || !await matches(provided,ingestKey)){
    // Private operational diagnostics. Never log the secret itself, its digest,
    // any request payload, headers, personally identifying data, or school answers.
    console.warn('beagu_referral_ingest_auth_diagnostic',JSON.stringify({
      headerPresent:provided.length>0,
      providedLength:provided.length,
      serverLength:ingestKey.length,
      providedHex64:/^[0-9a-f]{64}$/i.test(provided),
      serverHex64:/^[0-9a-f]{64}$/i.test(ingestKey),
      providedNoOuterWhitespace:provided===provided.trim(),
      serverNoOuterWhitespace:ingestKey===ingestKey.trim(),
    }));
    return response(401,{error:'AUTH_REQUIRED'});
  }
  let body:Record<string,unknown>;
  try{
    const raw=await req.text();
    if(enc.encode(raw).byteLength>2048)return response(413,{error:'TOO_LARGE'});
    body=JSON.parse(raw);
  }catch{return response(400,{error:'INVALID_JSON'});}
  // Strictly authenticated and side-effect free. Preflight never touches
  // beagu_referral_credit or accepts teacher answers.
  if(body && !Array.isArray(body) && typeof body==='object' &&
     body.action==='preflight' && Object.keys(body).length===1)
    return response(200,{
      ok:true,checks:'secrets_match_and_signature_key_present',
      enabled:Deno.env.get('BEAGU_REFERRAL_INGEST_ENABLED')==='true',
    });
  if(Deno.env.get('BEAGU_REFERRAL_INGEST_ENABLED')!=='true')
    return response(503,{error:'REFERRAL_INGEST_NOT_READY'});
  if(!body || typeof body!=='object' || Array.isArray(body) ||
     body.sourceSpreadsheetId!=='1T_rEz1LqX97pC9gOv33SRmspK2IizTU3wFtxA8P1pC4' ||
     typeof body.formResponseId!=='string' || !eventPattern.test(body.formResponseId) ||
     typeof body.submittedAt!=='string' || typeof body.proof!=='string' ||
     body.proof.length>300)
    return response(400,{error:'INVALID_SUBMISSION'});
  // Old trigger installations cannot attest quality. They are admitted into
  // the private review queue but must NOT produce automatic referral rewards.
  const signals=body.qualitySignals===undefined?[]:body.qualitySignals;
  if(!Array.isArray(signals)||signals.length>4||
     signals.some(x=>typeof x!=='string'||![
       'MISSING_REQUIRED_CORE','STRAIGHTLINE_LIKERT','UNREADABLE_ITEM_RESPONSE'
     ].includes(x))||
     (body.qualityVerified!==undefined&&typeof body.qualityVerified!=='boolean'))
    return response(400,{error:'INVALID_QUALITY_SIGNAL'});
  const attested=body.qualityVerified===true&&Array.isArray(body.qualitySignals);
    const m=proofPattern.exec(body.proof);
  if(!m||!uuid.test(m[2]))return response(422,{error:'INVALID_PROOF'});
  const [ ,ref,respondent,expiresString,signature]=m;
  const exp=Number(expiresString);
  const submittedAt=Date.parse(body.submittedAt);
  const now=Date.now();
  const officialStart=Date.parse('2026-11-01T00:00:00+09:00');
  if(!Number.isSafeInteger(exp) || !Number.isFinite(submittedAt) ||
     submittedAt<officialStart || submittedAt>now+5*60*1000 ||
     submittedAt<((exp-24*60*60)*1000-5*60*1000) || submittedAt>exp*1000)
    return response(422,{error:'PROOF_OUT_OF_WINDOW'});
  const unsigned='BR1.'+ref+'.'+respondent+'.'+expiresString;
  try{
    const signed=await hmac('BEAGU_REFERRAL_CHECKIN_V1|'+unsigned);
    if(!await matches(signature,signed))
      return response(422,{error:'INVALID_PROOF'});
    // A terminal, successful no-credit outcome lets the trusted recovery
    // script advance its checkpoint without dropping earlier valid submissions.
    // No response is deleted and no existing credit is revoked.
    if(await surveyClosedAt(submittedAt))
      return response(200,{ok:true,credited:false,decision:'survey_closed_at_submission'});
    // HMAC hashes are domain-separated and private. Never persist raw
    // response IDs, raw referral URLs, or respondent identifiers.
    const [eventHash,respondentHash]=await Promise.all([
      hmac('BEAGU_REFERRAL_EVENT_V1|'+body.formResponseId),
      hmac('BEAGU_REFERRAL_RESPONDENT_V1|'+respondent.toLowerCase()),
    ]);
    const refHash=hex(await sha(ref));
    const {data,error}=await db.rpc('beagu_referral_credit_quality_gate',{
      p_event_hash:eventHash,p_referral_hash:refHash,
      p_respondent_hash:respondentHash,p_respondent_uuid:respondent.toLowerCase(),
      p_quality_attested:attested,p_quality_signals:signals,
    });
    if(error){
      console.error('referral credit unavailable',error.code||'UNKNOWN');
      return response(503,{error:'CREDIT_UNAVAILABLE'});
    }
    // A pending-quality referral stays at Lv1 until reviewed. No raw answers are stored.
    // Results are never a publish approval, and do not automatically grant
    // a write-capable Auth user account.
    return response(200,{ok:true,credited:data?.credited===true,
      decision:typeof data?.decision==='string'?data.decision:'unknown'});
  }catch(e){
    if(e instanceof Error&&e.message==='LINK_POLICY_UNAVAILABLE')
      return response(503,{error:'LINK_POLICY_UNAVAILABLE'});
    console.error('referral ingest failure',e instanceof Error?e.name:'Unknown');
    return response(500,{error:'INTERNAL_ERROR'});
  }
});
