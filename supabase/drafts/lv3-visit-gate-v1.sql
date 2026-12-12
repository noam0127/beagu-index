-- DEV-0757: candidate SQL, NOT a migration or deployment instruction.
-- Apply only to isolated staging after review, then central #501 approval.
-- Existing Lv0~2 permissions, anonymous telemetry, and account code remain untouched.
begin;
create schema beagu_lv3_private;
revoke all on schema beagu_lv3_private from public, anon, authenticated;
grant usage on schema beagu_lv3_private to service_role;

create table beagu_lv3_private.visit_gate_v1 (
  visitor_id uuid primary key,
  visit_count smallint not null check (visit_count in (1,2)),
  last_activity_at timestamptz,
  constraint lv3_visit_minimal_state check (
    (visit_count=1 and last_activity_at is not null) or
    (visit_count=2 and last_activity_at is null)
  )
);
alter table beagu_lv3_private.visit_gate_v1 enable row level security;
revoke all on table beagu_lv3_private.visit_gate_v1 from public, anon, authenticated;
grant select, insert, update, delete on table beagu_lv3_private.visit_gate_v1 to service_role;

-- Caller supplies ONLY the digest of the existing X-Beagu-Session token.
-- No browser visitor UUID, timestamps, level, visit counts or account data accepted.
-- The result is a visit eligibility observation, NOT an entitlement.
create function public.beagu_lv3_visit_gate_v1(p_session_hash text, p_action text)
returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $fn$
declare
  v_actor uuid;
  v_expires timestamptz;
  v_count smallint;
  v_last timestamptz;
  v_now timestamptz;
  v_next smallint;
begin
  if p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$'
     or p_action is null or p_action not in ('observe','status') then
    return jsonb_build_object('error','INVALID_REQUEST');
  end if;

  -- A live earned individual session is mandatory; shared/provisional codes fail.
  -- Lock the session until transaction completion so concurrent logout cannot
  -- delete or rebind it midway through this operation.
  select s.identity_visitor_id, s.expires_at
    into v_actor, v_expires
    from public.beagu_level_sessions s
   where s.token_sha256=p_session_hash and s.access_level=2
     and s.identity_campaign='2026' and s.identity_visitor_id is not null
   for share;
  if v_actor is null or v_expires is null or v_expires <= clock_timestamp()
     or public.beagu_has_earned_challenge_visitor(v_actor) is distinct from true then
    return jsonb_build_object('error','LV2_REQUIRED');
  end if;

  if p_action='status' then
    select g.visit_count into v_count from beagu_lv3_private.visit_gate_v1 g
     where g.visitor_id=v_actor;
    if v_expires <= clock_timestamp() or
       public.beagu_has_earned_challenge_visitor(v_actor) is distinct from true then
      return jsonb_build_object('error','LV2_REQUIRED');
    end if;
    v_count:=coalesce(v_count,0);
    return jsonb_build_object('visit_count',v_count,'eligible',v_count=2);
  end if;

  -- Unique visitor key + row lock serialize observations across tabs/devices.
  -- Every authenticated visible activity (not just challenge page) must use
  -- this method until eligibility; anonymous historical visits cannot qualify.
  insert into beagu_lv3_private.visit_gate_v1(visitor_id,visit_count,last_activity_at)
    values(v_actor,1,clock_timestamp()) on conflict(visitor_id) do nothing;
  select g.visit_count,g.last_activity_at into strict v_count,v_last
    from beagu_lv3_private.visit_gate_v1 g where g.visitor_id=v_actor for update;
  v_now:=clock_timestamp();
  if v_expires <= v_now or
     public.beagu_has_earned_challenge_visitor(v_actor) is distinct from true then
    -- Roll back initial insert/update if authorization changed while waiting.
    raise exception using errcode='42501',message='LV2_REQUIRED';
  end if;
  if v_count=1 and v_last>v_now then
    raise exception using errcode='22000',message='VISIT_CLOCK_UNAVAILABLE';
  end if;
  -- 30 minutes inactivity is an explicit development proposal, not a final policy.
  v_next:=case when v_count=2 then 2
               when v_now-v_last>=interval '30 minutes' then 2
               else 1 end;
  if v_count=1 then
    update beagu_lv3_private.visit_gate_v1
       set visit_count=v_next,
           last_activity_at=case when v_next=2 then null else v_now end
     where visitor_id=v_actor;
  end if;
  if v_expires <= clock_timestamp() or
     public.beagu_has_earned_challenge_visitor(v_actor) is distinct from true then
    raise exception using errcode='42501',message='LV2_REQUIRED';
  end if;
  return jsonb_build_object('visit_count',v_next,'eligible',v_next=2);
end;
$fn$;
revoke all on function public.beagu_lv3_visit_gate_v1(text,text) from public, anon, authenticated;
grant execute on function public.beagu_lv3_visit_gate_v1(text,text) to service_role;
commit;
