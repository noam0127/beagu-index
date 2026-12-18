-- v2.00.42: valid_referrals is a cumulative count, not an upgrade flag.
-- First credited referral upgrades to Lv.2; later distinct credited referrals
-- keep accumulating for colleague medals. Backfill revalidates historical
-- already_upgraded events instead of trusting that legacy decision.
begin;

alter table beagu_private.challenge_referral_profiles drop constraint if exists challenge_referral_profiles_valid_referrals_check;
alter table beagu_private.challenge_referral_profiles add constraint challenge_referral_profiles_valid_referrals_check check (valid_referrals>=0);

create table if not exists beagu_private.challenge_referral_backfill_v20042_events_backup
  (like beagu_private.challenge_referral_events including defaults including constraints);
create table if not exists beagu_private.challenge_referral_backfill_v20042_profiles_backup
  (like beagu_private.challenge_referral_profiles including defaults including constraints);
alter table beagu_private.challenge_referral_backfill_v20042_events_backup enable row level security;
alter table beagu_private.challenge_referral_backfill_v20042_profiles_backup enable row level security;
revoke all on beagu_private.challenge_referral_backfill_v20042_events_backup from public,anon,authenticated;
revoke all on beagu_private.challenge_referral_backfill_v20042_profiles_backup from public,anon,authenticated;
grant select,insert on beagu_private.challenge_referral_backfill_v20042_events_backup to service_role;
grant select,insert on beagu_private.challenge_referral_backfill_v20042_profiles_backup to service_role;
insert into beagu_private.challenge_referral_backfill_v20042_events_backup
  select * from beagu_private.challenge_referral_events
  where not exists(select 1 from beagu_private.challenge_referral_backfill_v20042_events_backup);
insert into beagu_private.challenge_referral_backfill_v20042_profiles_backup
  select * from beagu_private.challenge_referral_profiles
  where not exists(select 1 from beagu_private.challenge_referral_backfill_v20042_profiles_backup);

create or replace function public.beagu_referral_credit(
 p_event_hash text,p_referral_hash text,p_respondent_hash text,p_respondent_uuid uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare p beagu_private.challenge_referral_profiles%rowtype;
 old_event beagu_private.challenge_referral_events%rowtype;
 outcome text;
begin
 if not exists(select 1 from beagu_private.challenge_referral_quality_reviews q
     where q.event_sha256=p_event_hash and q.quality_status in ('AUTO_PASS','MANUALLY_APPROVED'))
 then return jsonb_build_object('credited',false,'decision','quality_attestation_required'); end if;
 if coalesce((select enabled from beagu_private.challenge_referral_settings where name='ingest_enabled'),false)=false
 then raise exception 'ingest disabled' using errcode='42501'; end if;
 if p_event_hash !~ '^[0-9a-f]{64}$' or p_referral_hash !~ '^[0-9a-f]{64}$'
  or p_respondent_hash !~ '^[0-9a-f]{64}$' or p_respondent_uuid is null
 then raise exception 'invalid event' using errcode='22023'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event_hash),2602);
 select * into old_event from beagu_private.challenge_referral_events
 where event_sha256=p_event_hash;
 if found then return jsonb_build_object('credited',false,'decision','duplicate_event'); end if;
 select * into p from beagu_private.challenge_referral_profiles
 where referral_token_sha256=p_referral_hash and campaign='2026' for update;
 if not found or p.disabled then outcome:='invalid_link';
 elsif p.visitor_id=p_respondent_uuid then outcome:='same_device';
 else
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_respondent_hash),2603);
   if exists(select 1 from beagu_private.challenge_referral_events
      where campaign='2026' and respondent_sha256=p_respondent_hash and decision='credited')
   then outcome:='duplicate_respondent';
   else outcome:='credited'; end if;
 end if;
 insert into beagu_private.challenge_referral_events
 (event_sha256,campaign,referral_token_sha256,respondent_sha256,referrer_visitor_id,decision)
 values(p_event_hash,'2026',p_referral_hash,p_respondent_hash,
   case when p.visitor_id is null then null else p.visitor_id end,outcome);
 if outcome='credited' then
    update beagu_private.challenge_referral_profiles
       set access_level=greatest(access_level,2),
           valid_referrals=valid_referrals+1,
           upgraded_at=coalesce(upgraded_at,now())
    where campaign='2026' and visitor_id=p.visitor_id;
 end if;
 return jsonb_build_object('credited',outcome='credited','decision',outcome);
end $fn$;
revoke all on function public.beagu_referral_credit(text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.beagu_referral_credit(text,text,text,uuid) to service_role;

-- Quality gate: identical intake rules, but a credited event later held for
-- review decrements the cumulative count and demotes only when none remain.
create or replace function public.beagu_referral_credit_quality_gate(
 p_event_hash text,p_referral_hash text,p_respondent_hash text,
 p_respondent_uuid uuid,p_quality_attested boolean,p_quality_signals text[])
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare p beagu_private.challenge_referral_profiles%rowtype;
 old beagu_private.challenge_referral_events%rowtype;
 previous beagu_private.challenge_referral_quality_reviews%rowtype;
 issues text[]:='{}'; status text; result jsonb;
begin
 if coalesce((select enabled from beagu_private.challenge_referral_settings where name='ingest_enabled'),false)=false
 then raise exception 'ingest disabled'; end if;
 if p_event_hash !~ '^[a-f0-9]{64}$' or p_referral_hash !~ '^[a-f0-9]{64}$'
   or p_respondent_hash !~ '^[a-f0-9]{64}$' or p_respondent_uuid is null
   or p_quality_attested is null or p_quality_signals is null
   or cardinality(p_quality_signals)>4
   or exists(select 1 from unnest(p_quality_signals) s
      where s is null or s not in ('MISSING_REQUIRED_CORE','STRAIGHTLINE_LIKERT',
      'UNREADABLE_ITEM_RESPONSE','REUSED_RESPONDENT_IDENTITY'))
 then raise exception 'invalid quality attestation'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_event_hash),2602);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_respondent_hash),2603);
 select * into old from beagu_private.challenge_referral_events where event_sha256=p_event_hash for update;
 select * into previous from beagu_private.challenge_referral_quality_reviews where event_sha256=p_event_hash for update;
 if previous.quality_status in ('MANUALLY_APPROVED','REJECTED') then
   return jsonb_build_object('credited',false,'decision',
     case when previous.quality_status='MANUALLY_APPROVED' then 'already_reviewed' else 'rejected_quality' end);
 end if;
 issues:=coalesce(p_quality_signals,'{}');
 if exists(select 1 from beagu_private.challenge_referral_events e
     where e.campaign='2026' and e.respondent_sha256=p_respondent_hash
       and e.event_sha256<>p_event_hash)
 then issues:=array_append(issues,'REUSED_RESPONDENT_IDENTITY'); end if;
 if previous.quality_status='REVIEW_REQUIRED'
   and previous.signals && array['MISSING_REQUIRED_CORE','STRAIGHTLINE_LIKERT',
     'UNREADABLE_ITEM_RESPONSE','REUSED_RESPONDENT_IDENTITY']::text[]
 then issues:=array_cat(issues,previous.signals); end if;
 select * into p from beagu_private.challenge_referral_profiles
   where campaign='2026' and referral_token_sha256=p_referral_hash for update;
 status:=case when cardinality(issues)=0 then 'AUTO_PASS' else 'REVIEW_REQUIRED' end;
 insert into beagu_private.challenge_referral_quality_reviews(
   event_sha256,respondent_visitor_id,quality_status,signals,form_quality_attested,checked_at)
 values(p_event_hash,p_respondent_uuid,status,
   array(select distinct x from unnest(issues) x),p_quality_attested,now())
 on conflict(event_sha256) do update set quality_status=excluded.quality_status,
   signals=excluded.signals,form_quality_attested=excluded.form_quality_attested,checked_at=now();
 if status='REVIEW_REQUIRED' then
   if old.event_sha256 is null then
     insert into beagu_private.challenge_referral_events(
       event_sha256,campaign,referral_token_sha256,respondent_sha256,
       referrer_visitor_id,decision)
     values(p_event_hash,'2026',p_referral_hash,p_respondent_hash,p.visitor_id,
       'pending_quality_review');
   elsif old.decision='credited' then
     update beagu_private.challenge_referral_events set decision='pending_quality_review'
       where event_sha256=p_event_hash;
     if old.referrer_visitor_id is not null then
       update beagu_private.challenge_referral_profiles
         set valid_referrals=greatest(valid_referrals-1,0),
             access_level=case when exists(
                select 1 from beagu_private.challenge_referral_events e
                 where e.campaign='2026' and e.referrer_visitor_id=old.referrer_visitor_id
                   and e.decision='credited') then access_level else 1 end,
             upgraded_at=case when exists(
                select 1 from beagu_private.challenge_referral_events e
                 where e.campaign='2026' and e.referrer_visitor_id=old.referrer_visitor_id
                   and e.decision='credited') then upgraded_at else null end
         where campaign='2026' and visitor_id=old.referrer_visitor_id;
     end if;
   end if;
   if previous.event_sha256 is null or previous.quality_status='AUTO_PASS' then
     insert into beagu_private.challenge_referral_quality_audit(event_sha256,action,reason_codes)
     values(p_event_hash,'QUALITY_FLAGGED',array(select distinct x from unnest(issues) x));
   end if;
   return jsonb_build_object('credited',false,'decision','pending_quality_review');
 end if;
 if old.event_sha256 is not null then
   if old.decision='pending_quality_review'
       and previous.signals <@ array['QUALITY_ATTESTATION_MISSING']::text[] then
      delete from beagu_private.challenge_referral_events where event_sha256=p_event_hash;
      insert into beagu_private.challenge_referral_quality_audit(event_sha256,action,reason_codes)
       values(p_event_hash,'QUALITY_RECOVERED','{}');
   else
      return jsonb_build_object('credited',false,'decision','duplicate_event');
   end if;
 end if;
 result:=public.beagu_referral_credit(
   p_event_hash,p_referral_hash,p_respondent_hash,p_respondent_uuid);
 return result;
end $fn$;
revoke all on function public.beagu_referral_credit_quality_gate(text,text,text,uuid,boolean,text[]) from public,anon,authenticated;
grant execute on function public.beagu_referral_credit_quality_gate(text,text,text,uuid,boolean,text[]) to service_role;

-- Manual approval accumulates too; already-upgraded referrers remain eligible.
create or replace function public.beagu_referral_quality_resolve(
 p_event_hash text,p_actor uuid,p_session uuid,p_decision text,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare q beagu_private.challenge_referral_quality_reviews%rowtype;
 e beagu_private.challenge_referral_events%rowtype;
 p beagu_private.challenge_referral_profiles%rowtype;
begin
 if p_event_hash !~ '^[a-f0-9]{64}$'
   or p_decision not in ('APPROVE','REJECT')
   or length(trim(coalesce(p_reason,''))) not between 12 and 500
   or p_reason ~ '[<>]'
 then raise exception 'invalid review decision'; end if;
 if not exists(select 1 from public.beagu_admin_accounts a
     where a.user_id=p_actor and a.enabled and a.role='owner')
   or not public.beagu_admin_active_mfa_session(p_actor,p_session)
 then raise exception 'owner MFA required'; end if;
 select * into strict q from beagu_private.challenge_referral_quality_reviews
   where event_sha256=p_event_hash for update;
 select * into strict e from beagu_private.challenge_referral_events
   where event_sha256=p_event_hash for update;
 if q.quality_status<>'REVIEW_REQUIRED' or e.decision<>'pending_quality_review'
 then raise exception 'not pending review'; end if;
 if p_decision='APPROVE' then
   select * into strict p from beagu_private.challenge_referral_profiles
     where campaign='2026' and referral_token_sha256=e.referral_token_sha256 for update;
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(e.respondent_sha256),2603);
   if p.disabled or p.access_level<1 or p.visitor_id=q.respondent_visitor_id
      or exists(select 1 from beagu_private.challenge_referral_events z
       where z.campaign='2026' and z.respondent_sha256=e.respondent_sha256
         and z.event_sha256<>p_event_hash and z.decision='credited')
   then raise exception 'cannot approve duplicate, self or disabled referral'; end if;
   update beagu_private.challenge_referral_events set decision='credited'
     where event_sha256=p_event_hash;
   update beagu_private.challenge_referral_profiles
     set access_level=greatest(access_level,2),
         valid_referrals=valid_referrals+1,
         upgraded_at=coalesce(upgraded_at,now())
     where campaign='2026' and visitor_id=p.visitor_id;
 else
   update beagu_private.challenge_referral_events set decision='rejected_quality'
     where event_sha256=p_event_hash;
 end if;
 update beagu_private.challenge_referral_quality_reviews
   set quality_status=case when p_decision='APPROVE' then 'MANUALLY_APPROVED' else 'REJECTED' end,
     reviewer_user_id=p_actor,reviewed_at=now(),notes=trim(p_reason),checked_at=now()
   where event_sha256=p_event_hash;
 insert into beagu_private.challenge_referral_quality_audit(
   event_sha256,action,actor_user_id,reason_codes)
 values(p_event_hash,case when p_decision='APPROVE' then 'OWNER_APPROVED' else 'OWNER_REJECTED' end,
 p_actor,q.signals);
 return jsonb_build_object('ok',true,'decision',p_decision);
end $fn$;
revoke all on function public.beagu_referral_quality_resolve(text,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.beagu_referral_quality_resolve(text,uuid,uuid,text,text) to service_role;

-- Idempotent historical backfill. Only quality-passed, non-self, enabled,
-- first-per-respondent already_upgraded events become credited.
create or replace function public.beagu_referral_backfill_v20042()
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare promoted integer; profiles_updated integer;
begin
 perform pg_catalog.pg_advisory_xact_lock(20261218,42);
 with ranked as (
   select e.event_sha256,
     row_number() over(partition by e.respondent_sha256 order by e.created_at,e.event_sha256) rn
   from beagu_private.challenge_referral_events e
   join beagu_private.challenge_referral_quality_reviews q using(event_sha256)
   join beagu_private.challenge_referral_profiles p
     on p.campaign=e.campaign and p.visitor_id=e.referrer_visitor_id
   where e.campaign='2026' and e.decision='already_upgraded'
     and q.quality_status in ('AUTO_PASS','MANUALLY_APPROVED')
     and q.respondent_visitor_id is distinct from e.referrer_visitor_id
     and not p.disabled
     and not exists(select 1 from beagu_private.challenge_referral_events z
       where z.campaign='2026' and z.respondent_sha256=e.respondent_sha256
         and z.event_sha256<>e.event_sha256 and z.decision='credited')
 ), eligible as (select event_sha256 from ranked where rn=1)
 update beagu_private.challenge_referral_events e set decision='credited'
 from eligible where e.event_sha256=eligible.event_sha256;
 get diagnostics promoted=row_count;
 with counts as (
   select p.campaign,p.visitor_id,count(e.event_sha256)::integer n
   from beagu_private.challenge_referral_profiles p
   left join beagu_private.challenge_referral_events e
     on e.campaign=p.campaign and e.referrer_visitor_id=p.visitor_id and e.decision='credited'
   where p.campaign='2026' group by p.campaign,p.visitor_id
 )
 update beagu_private.challenge_referral_profiles p
 set valid_referrals=c.n,
     access_level=case when c.n>0 then greatest(p.access_level,2) else p.access_level end,
     upgraded_at=case when c.n>0 then coalesce(p.upgraded_at,now()) else p.upgraded_at end
 from counts c where p.campaign=c.campaign and p.visitor_id=c.visitor_id
   and p.valid_referrals is distinct from c.n;
 get diagnostics profiles_updated=row_count;
 return jsonb_build_object('promoted_events',promoted,'profiles_updated',profiles_updated);
end $fn$;
revoke all on function public.beagu_referral_backfill_v20042() from public,anon,authenticated;
grant execute on function public.beagu_referral_backfill_v20042() to service_role;

select public.beagu_referral_backfill_v20042();
commit;

do $test$
declare
 a uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 b uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 c uuid:='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 d uuid:='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
 r jsonb;
begin
 if has_function_privilege('anon','public.beagu_referral_credit_quality_gate(text,text,text,uuid,boolean,text[])','execute')
 or has_function_privilege('authenticated','public.beagu_referral_credit_quality_gate(text,text,text,uuid,boolean,text[])','execute')
 or not has_function_privilege('service_role','public.beagu_referral_credit_quality_gate(text,text,text,uuid,boolean,text[])','execute') then
 raise exception 'incorrect credit RPC privileges'; end if;
 insert into beagu_private.challenge_referral_profiles(campaign,visitor_id,referral_token_sha256)
 values('2026',a,repeat('a',64)),('2026',b,repeat('b',64));
 r:=public.beagu_referral_credit_quality_gate(repeat('1',64),repeat('a',64),repeat('a',64),a,true,'{}');
 if r->>'decision' is distinct from 'same_device' then raise exception 'self referral: %',r; end if;
 r:=public.beagu_referral_credit_quality_gate(repeat('2',64),repeat('a',64),repeat('c',64),c,true,array['STRAIGHTLINE_LIKERT']);
 if r->>'decision' is distinct from 'pending_quality_review' then raise exception 'quality hold: %',r; end if;
 if (select access_level from beagu_private.challenge_referral_profiles where visitor_id=a)<>1 then raise exception 'quality hold improperly promoted'; end if;
 r:=public.beagu_referral_credit_quality_gate(repeat('3',64),repeat('a',64),repeat('d',64),d,true,'{}');
 if r->>'credited' is distinct from 'true' then raise exception 'valid credit: %',r; end if;
 if not public.beagu_has_earned_challenge_visitor(a) then raise exception 'missing earned entitlement'; end if;
 r:=public.beagu_referral_credit_quality_gate(repeat('3',64),repeat('a',64),repeat('d',64),d,true,'{}');
 if r->>'credited' is distinct from 'false' then raise exception 'duplicate event credited: %',r; end if;
 r:=public.beagu_referral_credit_quality_gate(repeat('4',64),repeat('b',64),repeat('d',64),d,true,'{}');
 if r->>'credited' is distinct from 'false' or public.beagu_has_earned_challenge_visitor(b) then raise exception 'duplicate respondent promoted: %',r; end if;
 r:=public.beagu_referral_credit_quality_gate(repeat('5',64),repeat('a',64),repeat('e',64),'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',true,'{}');
 if r->>'credited' is distinct from 'true' then raise exception 'second distinct referral not credited: %',r; end if;
 if (select valid_referrals from beagu_private.challenge_referral_profiles where visitor_id=a)<>2 then raise exception 'valid referrals did not accumulate to 2'; end if;
 insert into beagu_private.challenge_referral_quality_reviews(event_sha256,respondent_visitor_id,quality_status,signals,form_quality_attested)
 values(repeat('6',64),'ffffffff-ffff-4fff-8fff-ffffffffffff','AUTO_PASS','{}',true),
       (repeat('7',64),'ffffffff-ffff-4fff-8fff-ffffffffffff','REVIEW_REQUIRED',array['REUSED_RESPONDENT_IDENTITY'],true);
 insert into beagu_private.challenge_referral_events(event_sha256,campaign,referral_token_sha256,respondent_sha256,referrer_visitor_id,decision)
 values(repeat('6',64),'2026',repeat('a',64),repeat('f',64),a,'already_upgraded'),
       (repeat('7',64),'2026',repeat('a',64),repeat('9',64),a,'already_upgraded');
 r:=public.beagu_referral_backfill_v20042();
 if (r->>'promoted_events')::integer<>1 then raise exception 'backfill promoted wrong count: %',r; end if;
 if (select valid_referrals from beagu_private.challenge_referral_profiles where visitor_id=a)<>3 then raise exception 'backfill did not accumulate to 3'; end if;
 r:=public.beagu_referral_backfill_v20042();
 if (r->>'promoted_events')::integer<>0 then raise exception 'backfill not idempotent: %',r; end if;
 raise notice 'PASS: actual repository SQL quality gate, self referral, pending quality, verified credit, duplicate event/respondent and earned entitlement';
end $test$;
