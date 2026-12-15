-- Candidate only, apply in staging and verify grants before release.
-- Existing issued-Lv1 logins store the verified challenge visitor as like_actor_id.
-- Legacy/shared accounts instead store a level_codes.id. Never export those codes.
begin;
create or replace function public.beagu_lv1_personal_member_code_v1(p_digest text, p_visitor uuid default null, p_device_hash text default null)
returns text language sql stable security definer set search_path='' as $$
  with owned as (
    select c.identity_code
      from public.beagu_level_sessions s
      join beagu_private.challenge_identity_codes c
        on c.campaign='2026'
     where p_digest ~ '^[a-f0-9]{64}$'
       and s.token_sha256=p_digest and s.expires_at>now()
       and s.access_level=1 and s.identity_visitor_id is null
       and (
         -- Personal-code login: the verified login actor owns this identity.
         (c.visitor_id=s.like_actor_id
          and not exists(select 1 from public.beagu_level_codes a where a.id=s.like_actor_id))
         or
         -- Legacy/common authentication is not enough. Allow only an already
         -- registered device proof; never create or rebind a claim in this RPC.
         ((s.like_actor_id is null or exists(select 1 from public.beagu_level_codes a where a.id=s.like_actor_id))
          and c.visitor_id=p_visitor and p_device_hash ~ '^[a-f0-9]{64}$'
          and exists(select 1 from beagu_private.challenge_device_claims d
                      where d.campaign=c.campaign and d.visitor_id=c.visitor_id
                        and d.device_secret_sha256=p_device_hash))
       )
       and public.beagu_issued_challenge_code_level_v1(c.identity_code)=1
  )
  select case when count(*)=1 then min(identity_code) else null end from owned;
$$;
revoke all on function public.beagu_lv1_personal_member_code_v1(text,uuid,text) from public,anon,authenticated;
grant execute on function public.beagu_lv1_personal_member_code_v1(text,uuid,text) to service_role;
comment on function public.beagu_lv1_personal_member_code_v1(text,uuid,text) is
'Service-only: resolve a current verified issued Lv1 session by digest or an already bound device secret; no UUID-only recovery, no shared code, no new issuance.';
commit;
