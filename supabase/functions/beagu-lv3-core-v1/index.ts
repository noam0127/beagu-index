// DEV-0757 dedicated core endpoint candidate, NOT installed.
// Does not change legacy beagu-level-api, access_level, or account paths.
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import {createLv3HttpHandler} from '../_shared/lv3-http-boundary-v1.mjs';
const url=Deno.env.get('SUPABASE_URL')||'';
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const admin=url&&key?createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}):null;
// Candidate approval controls, not browser input or proof of approval.
const enabled=()=>admin!==null&&Deno.env.get('BEAGU_LV3_CORE_ENABLED')==='true'&&Deno.env.get('BEAGU_LV3_CORE_POLICY_APPROVED')==='2026-12-12-v1';
// Independent, explicitly approved erasure-only operation after collection pauses.
// Keep this enabled while retained profiles exist; never use it to read or collect.
const erasureEnabled=()=>admin!==null&&Deno.env.get('BEAGU_LV3_ERASURE_ENABLED')==='true'&&Deno.env.get('BEAGU_LV3_ERASURE_POLICY_APPROVED')==='2026-12-12-v1';
const handle=createLv3HttpHandler({
 enabled,erasureEnabled,
 rpc:async(name:string,args:Record<string,unknown>)=>{
  if(!admin||!['beagu_lv3_visit_gate_v1','beagu_lv3_profile_v1'].includes(name))return {data:null,error:true};
  const ownErasure=name==='beagu_lv3_profile_v1'&&args.p_action==='withdraw'&&args.p_revision===null&&args.p_input===null&&args.p_offer===null&&Object.keys(args).length===5&&typeof args.p_session_hash==='string'&&/^[0-9a-f]{64}$/.test(args.p_session_hash);
  if(!enabled()&&!(erasureEnabled()&&ownErasure))return {data:null,error:true};
  return await admin.rpc(name,args);
 }
 // No resolveOffer: confirmed_prediction fails closed pending verified server offer.
});
Deno.serve(handle);
