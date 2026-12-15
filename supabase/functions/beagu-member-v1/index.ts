import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import { createMemberHandler } from '../_shared/member-stage1-handler.mjs';
const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  {auth:{persistSession:false,autoRefreshToken:false}});
Deno.serve(createMemberHandler({admin,
  enabled:Deno.env.get('BEAGU_MEMBER_CREATE_ENABLED')==='true',
  siteKey:Deno.env.get('BEAGU_MEMBER_TURNSTILE_SITE_KEY')||'',
  secretKey:Deno.env.get('BEAGU_MEMBER_TURNSTILE_SECRET_KEY')||'',
  origins:(Deno.env.get('BEAGU_MEMBER_ORIGINS')||'https://baeguindex.com,https://www.baeguindex.com').split(',').map(s=>s.trim())
}));
