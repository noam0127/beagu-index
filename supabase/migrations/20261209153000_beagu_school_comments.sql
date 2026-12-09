-- Candidate only: deploy through the central release controller after isolation tests.
-- Reuse Post-it storage, request nonce, quota, and reactions without reviving the board.
alter table public.beagu_postit_posts
  add column if not exists school_comment_scope boolean not null default false;

-- Fail closed even if a cached/rolled-back legacy Edge release still queries
-- status='published'. Scope and visibility are changed together in one tx.
-- The existing status constraint name was checked against the operating schema.
alter table public.beagu_postit_posts
  drop constraint if exists beagu_postit_posts_status_check;
alter table public.beagu_postit_posts
  add constraint beagu_postit_posts_status_check check (
    (not school_comment_scope and status in ('published','hidden','removed'))
    or (school_comment_scope and subject_type='school'
        and status in ('school_published','school_hidden','school_removed'))
  );


create index if not exists beagu_school_comment_scope_idx
  on public.beagu_postit_posts(school_id, created_at desc, id)
  where school_comment_scope and status='school_published';

-- All operations perform the same server-side proof and scope checks.
-- Neither shared access codes, a client-supplied visitor ID nor the old account
-- are accepted as proof. No visitor identifier or author UID leaves this RPC.
create or replace function public.beagu_school_comments_v1(
  p_session_hash text, p_device_hash text, p_action text, p_school_id text,
  p_request_id uuid, p_target_id uuid, p_text text, p_liked boolean
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
  v_visitor uuid;
  v_actor uuid;
  v_result jsonb;
  v_id uuid;
  v_target public.beagu_postit_posts%rowtype;
  v_count bigint;
  v_likes bigint;
  v_reports bigint;
begin
  if p_session_hash is null or p_session_hash !~ '^[a-f0-9]{64}$'
     or p_device_hash is null or p_device_hash !~ '^[a-f0-9]{64}$'
  then return jsonb_build_object('error','LEVEL2_DEVICE_REQUIRED'); end if;

  -- Lock the proof rows through the operation, not just at the HTTP boundary.
  select s.identity_visitor_id into v_visitor
  from public.beagu_level_sessions s
  join beagu_private.challenge_device_claims d
    on d.campaign=s.identity_campaign and d.visitor_id=s.identity_visitor_id
  join beagu_private.challenge_referral_profiles r
    on r.campaign=d.campaign and r.visitor_id=d.visitor_id
  where s.token_sha256=p_session_hash and s.access_level=2
    and s.expires_at>clock_timestamp() and s.identity_campaign='2026'
    and d.device_secret_sha256=p_device_hash
    and r.access_level=2 and r.valid_referrals>=1
    and r.upgraded_at is not null and r.disabled=false
  for share of s,d,r;
  if not found or v_visitor is null
     or public.beagu_has_earned_challenge_visitor(v_visitor) is distinct from true
  then return jsonb_build_object('error','LEVEL2_DEVICE_REQUIRED'); end if;

  -- Domain-separated private pseudonym, NOT a credential. The input UUID is
  -- server-derived and high entropy; the author is never returned or logged.
  v_actor:=md5('beagu-school-comment-v1:'||v_visitor::text)::uuid;

  if p_school_id is null or p_school_id !~ '^[A-Z0-9]{7}$'
     or not exists(select 1 from public.schools where school_id=p_school_id)
  then return jsonb_build_object('error','INVALID_SCHOOL'); end if;
  if p_action='list' then
    -- Return an exact visible count and bounded newest rows in ONE statement.
    with visible as materialized (
      select p.id,p.body,p.created_at,p.author_uid
      from public.beagu_postit_posts p
      where p.school_comment_scope and p.subject_type='school'
        and p.school_id=p_school_id and p.status='school_published'
        and not exists(select 1 from public.beagu_postit_reactions r
          where r.target_type='post' and r.target_id=p.id
            and r.kind='report' and r.author_uid=v_actor)
    ), page as (
      select * from visible order by created_at desc,id desc limit 30
    ), safe_rows as (
      select p.id,p.body,p.created_at,(p.author_uid=v_actor) as mine,
        (select count(*) from public.beagu_postit_reactions r
          where r.target_type='post' and r.target_id=p.id and r.kind='like') as likes,
        exists(select 1 from public.beagu_postit_reactions r
          where r.target_type='post' and r.target_id=p.id
            and r.kind='like' and r.author_uid=v_actor) as liked
      from page p
    )
    select jsonb_build_object('school_id',p_school_id,
      'count',(select count(*) from visible),
      'comments',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc)
                           from safe_rows x),'[]'::jsonb)) into v_result;
    return v_result;
  elsif p_action='create' then
    if p_request_id is null or p_text is null
       or char_length(btrim(p_text)) not between 1 and 200
       or p_text ~* '(https?://|www[.]|[[:alnum:]_.+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,})'
       or p_text ~ '01[016789][- ]?[0-9]{3,4}[- ]?[0-9]{4}'
    then return jsonb_build_object('error','INVALID_COMMENT'); end if;
    v_result:=public.beagu_postit_create_post_v2(v_actor,p_request_id,
      'school',p_school_id,null,null,btrim(p_text));
    if v_result ? 'error' then return v_result; end if;
    v_id:=(v_result->>'id')::uuid;
    if coalesce((v_result->>'replayed')::boolean,false) then
      if not exists(select 1 from public.beagu_postit_posts p
        where p.id=v_id and p.author_uid=v_actor and p.school_comment_scope
          and p.school_id=p_school_id and p.body=btrim(p_text))
      then return jsonb_build_object('error','REQUEST_CONFLICT'); end if;
    else
      -- In the same transaction as the existing atomic insert; legacy board
      -- readers can never observe an unmarked new school comment.
      update public.beagu_postit_posts set school_comment_scope=true,status='school_published'
        where id=v_id and author_uid=v_actor and school_id=p_school_id;
      if not found then raise exception 'school comment insert scope failure'; end if;
    end if;
    return v_result;
  elsif p_action in ('set_like','report','remove') then
    if p_target_id is null then return jsonb_build_object('error','INVALID_TARGET'); end if;
    -- Serialize reactions and moderation per target. A target in another
    -- school, an old board post or a reply must not be accessible.
    select * into v_target from public.beagu_postit_posts p
      where p.id=p_target_id and p.school_comment_scope and p.subject_type='school'
        and p.school_id=p_school_id and p.status in ('school_published','school_hidden')
      for update;
    if not found then return jsonb_build_object('error','TARGET_UNAVAILABLE'); end if;
    if p_action='remove' then
      if v_target.author_uid<>v_actor then return jsonb_build_object('error','NOT_OWNER'); end if;
      update public.beagu_postit_posts set status='school_removed' where id=p_target_id;
      return jsonb_build_object('removed',true);
    end if;
    if v_target.status<>'school_published' then return jsonb_build_object('error','TARGET_UNAVAILABLE'); end if;
    if p_action='report' then
      if v_target.author_uid=v_actor then return jsonb_build_object('error','CANNOT_REPORT_OWN'); end if;
      insert into public.beagu_postit_reactions(author_uid,target_type,target_id,kind)
        values(v_actor,'post',p_target_id,'report') on conflict do nothing;
    else
      if p_liked is null then return jsonb_build_object('error','INVALID_LIKE_STATE'); end if;
      if exists(select 1 from public.beagu_postit_reactions
        where author_uid=v_actor and target_type='post' and target_id=p_target_id and kind='report')
      then return jsonb_build_object('error','TARGET_UNAVAILABLE'); end if;
      if p_liked then
        insert into public.beagu_postit_reactions(author_uid,target_type,target_id,kind)
          values(v_actor,'post',p_target_id,'like') on conflict do nothing;
      else
        delete from public.beagu_postit_reactions where author_uid=v_actor
          and target_type='post' and target_id=p_target_id and kind='like';
      end if;
    end if;
    select count(*) filter(where kind='like'),count(*) filter(where kind='report')
      into v_likes,v_reports from public.beagu_postit_reactions
      where target_type='post' and target_id=p_target_id;
    -- One report hides the item from that reporter immediately. Three distinct
    -- reports hide globally pending manual review, irrespective of likes.
    if v_reports>=3 then
      update public.beagu_postit_posts set status='school_hidden' where id=p_target_id;
    end if;
    return jsonb_build_object('likes',v_likes,'reported',p_action='report','hidden',v_reports>=3);
  end if;
  return jsonb_build_object('error','UNKNOWN_ACTION');
end;
$fn$;
revoke all on function public.beagu_school_comments_v1(text,text,text,text,uuid,uuid,text,boolean)
  from public,anon,authenticated;
grant execute on function public.beagu_school_comments_v1(text,text,text,text,uuid,uuid,text,boolean)
  to service_role;
comment on function public.beagu_school_comments_v1(text,text,text,text,uuid,uuid,text,boolean)
  is 'School-scoped anonymous comments. Server-only earned Lv2 and original-device proof per operation.';

-- Central deployment prerequisite: the new Edge route MUST exclude scope=true
-- from every legacy reader/target and be deployed before any new write is enabled.
