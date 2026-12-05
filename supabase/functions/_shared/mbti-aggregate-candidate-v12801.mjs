/* R5 candidate only. Not imported into the production route. No approval bypass. */
export async function readAggregateCandidate({body,session,tokenHash,rpc,now=Date.now()}={}){
 const blocked=()=>({status:403,body:{error:'AGGREGATE_NOT_AVAILABLE'}});
 if(!body||typeof body!=='object'||Array.isArray(body)||body.action!=='aggregate'||Object.keys(body).length!==1)return {status:400,body:{error:'INVALID_SCOPE'}};
 if(!session||Number(session.access_level)!==2||!session.identity_visitor_id||!Number.isFinite(Date.parse(session.expires_at))||Date.parse(session.expires_at)<=now||typeof tokenHash!=='string'||!/^[a-f0-9]{64}$/.test(tokenHash)||typeof rpc!=='function')return blocked();
 // Reserved aggregate selector, not a school ID. The existing deployed reader
 // rejects empty arrays; the proposed reader returns only a locked response.
 // Until an authoritative publication decision is implemented and reviewed,
 // never forward even a seemingly ready response to a browser.
 try{await rpc('beagu_2026_edited_mbti_read_r6e',{p_token_sha256:tokenHash,p_ids:[]});}
 catch(_){}
 return blocked();
}
