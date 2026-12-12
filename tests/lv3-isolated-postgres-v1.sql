\set ON_ERROR_STOP on
-- Only an empty, disposable PostgreSQL instance with this exact database name.
-- Never point this script at Supabase or any existing database.
do $guard$ begin
 if current_database() <> 'lv3_core_ci_disposable' or
    exists(select 1 from pg_namespace where nspname in ('beagu_private','beagu_lv3_private')) or
    to_regclass('public.beagu_level_sessions') is not null
 then raise exception 'REFUSE_NON_DISPOSABLE_DATABASE'; end if;
end $guard$;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema beagu_private;
create table beagu_private.challenge_referral_profiles(
 campaign text not null, visitor_id uuid not null, access_level integer not null,
 valid_referrals integer not null, upgraded_at timestamptz, disabled boolean not null,
 primary key(campaign,visitor_id)
);
create table public.beagu_level_sessions(
 token_sha256 text primary key, identity_visitor_id uuid,
 expires_at timestamptz not null, access_level integer not null,
 identity_campaign text
);
grant select,update on public.beagu_level_sessions to service_role;
-- Exact existing earned-check contract; deliberately no private table access for service_role.
create function public.beagu_has_earned_challenge_visitor(p_visitor uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
 select p_visitor is not null and exists(
   select 1 from beagu_private.challenge_referral_profiles p
   where p.campaign='2026' and p.visitor_id=p_visitor
     and p.access_level>=2 and p.valid_referrals>=1
     and p.upgraded_at is not null and p.disabled=false
 )
$$;
revoke all on function public.beagu_has_earned_challenge_visitor(uuid) from public,anon,authenticated;
grant execute on function public.beagu_has_earned_challenge_visitor(uuid) to service_role;
insert into beagu_private.challenge_referral_profiles values
 ('2026','00000000-0000-4000-8000-000000000001',2,1,clock_timestamp(),false),
 ('2026','00000000-0000-4000-8000-000000000002',2,1,clock_timestamp(),false),
 ('2026','00000000-0000-4000-8000-000000000003',2,0,null,false);
insert into public.beagu_level_sessions values
 (repeat('a',64),'00000000-0000-4000-8000-000000000001',clock_timestamp()+interval '1 hour',2,'2026'),
 (repeat('b',64),'00000000-0000-4000-8000-000000000001',clock_timestamp()+interval '1 hour',2,'2026'),
 (repeat('c',64),'00000000-0000-4000-8000-000000000002',clock_timestamp()+interval '1 hour',2,'2026'),
 (repeat('d',64),'00000000-0000-4000-8000-000000000003',clock_timestamp()+interval '1 hour',2,'2026'),
 (repeat('e',64),'00000000-0000-4000-8000-000000000001',clock_timestamp()-interval '1 minute',2,'2026'),
 (repeat('f',64),null,clock_timestamp()+interval '1 hour',2,'2026'),
 (repeat('1',64),'00000000-0000-4000-8000-000000000001',clock_timestamp()+interval '1 hour',1,'2026');
\ir ../supabase/drafts/lv3-visit-gate-v1.sql
\ir ../supabase/drafts/lv3-profile-store-v1.sql
create function public.lv3_ci_assert(ok boolean, label text) returns void language plpgsql
as $$ begin if ok is distinct from true then raise exception 'FAIL: %',label; end if; raise notice 'PASS: %',label; end $$;
select public.lv3_ci_assert(not has_schema_privilege('anon','beagu_lv3_private','USAGE'),'anon private schema');
select public.lv3_ci_assert(not has_schema_privilege('authenticated','beagu_lv3_private','USAGE'),'authenticated private schema');
select public.lv3_ci_assert(not has_schema_privilege('service_role','beagu_private','USAGE'),'no old private grant');
select public.lv3_ci_assert(not has_function_privilege('anon','public.beagu_lv3_visit_gate_v1(text,text)','EXECUTE'),'anon gate RPC');
select public.lv3_ci_assert(not has_function_privilege('authenticated','public.beagu_lv3_profile_v1(text,text,uuid,jsonb,jsonb)','EXECUTE'),'authenticated profile RPC');
select public.lv3_ci_assert(not has_table_privilege('anon','beagu_lv3_private.interest_profile_v1','SELECT'),'anon profile');
select public.lv3_ci_assert(not has_table_privilege('authenticated','beagu_lv3_private.visit_gate_v1','SELECT'),'authenticated visits');
select public.lv3_ci_assert((select count(*)=3 and bool_and(relrowsecurity) from pg_class where relnamespace='beagu_lv3_private'::regnamespace and relkind='r'),'all 3 tables RLS');
set role service_role;
select public.lv3_ci_assert(public.beagu_lv3_visit_gate_v1(repeat('d',64),'observe')->>'error'='LV2_REQUIRED','unearned denied');
select public.lv3_ci_assert(public.beagu_lv3_visit_gate_v1(repeat('e',64),'observe')->>'error'='LV2_REQUIRED','expired denied');
select public.lv3_ci_assert(public.beagu_lv3_visit_gate_v1(repeat('f',64),'observe')->>'error'='LV2_REQUIRED','unbound denied');
select public.lv3_ci_assert(public.beagu_lv3_visit_gate_v1(repeat('1',64),'observe')->>'error'='LV2_REQUIRED','Lv1 denied');
select public.lv3_ci_assert(public.beagu_lv3_visit_gate_v1(repeat('a',64),'status')->>'visit_count'='0','status no write');
select public.lv3_ci_assert(public.beagu_lv3_visit_gate_v1(repeat('a',64),'observe')->>'visit_count'='1','first visit');
select public.lv3_ci_assert(public.beagu_lv3_visit_gate_v1(repeat('b',64),'observe')->>'visit_count'='1','second device immediate duplicate');
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('a',64),'status')->>'eligible'='false','previsit no profile');
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('a',64),'catalog')->>'error'='REVISIT_REQUIRED','catalog before qualification');
reset role;
update beagu_lv3_private.visit_gate_v1 set last_activity_at=clock_timestamp()-interval '31 minutes';
set role service_role;
select public.lv3_ci_assert(public.beagu_lv3_visit_gate_v1(repeat('b',64),'observe')->>'eligible'='true','second visit same subject');
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('a',64),'status')->>'error'='CATALOG_UNAVAILABLE','no active catalog');
reset role;
select public.lv3_ci_assert((select last_activity_at is null from beagu_lv3_private.visit_gate_v1),'qualified timestamp erased');
insert into beagu_lv3_private.profile_catalog_v1(singleton,catalog_version,consent_version,catalog)
values(true,'ci-v1','ci-consent-v1','{"version":"ci-v1","values":{"region":["부산","강원"],"school_size":[],"school_mbti":["ENFJ"],"school_type64":[],"beagu_grade":[]},"officesByRegion":{"부산":["동래"],"강원":["강릉"]}}');
set role service_role;
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('a',64),'catalog')->>'catalog_version'='ci-v1','catalog authorized');
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('c',64),'status')->>'eligible'='false','other subject isolated');
select (public.beagu_lv3_profile_v1(repeat('a',64),'status')->>'revision') as rev \gset
\set payload '{"schema_version":1,"catalog_version":"ci-v1","consent_version":"ci-consent-v1","consent":true,"selection_method":"manual","profile":{"region":"부산","support_office":"동래","school_size":null,"school_mbti":"ENFJ","school_type64":null,"beagu_grade":null}}'
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('a',64),'save',:'rev'::uuid,jsonb_set(:'payload'::jsonb,'{consent}','false'))->>'error'='CONSENT_REQUIRED','explicit consent');
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('a',64),'save',:'rev'::uuid,jsonb_set(:'payload'::jsonb,'{profile,support_office}','"강릉"'))->>'error'='REGION_OFFICE_MISMATCH','cross-region office');
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('a',64),'save',:'rev'::uuid,jsonb_set(:'payload'::jsonb,'{profile,school_type64}','"fake"'))->>'error'='UNSUPPORTED_VALUE','unknown type denied');
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('a',64),'save',:'rev'::uuid,jsonb_set(:'payload'::jsonb,'{selection_method}','"confirmed_prediction"'))->>'error'='PREDICTION_CHANGED','unverified prediction');
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('a',64),'save',:'rev'::uuid,:'payload'::jsonb)->>'lv3'='true','manual promotion');
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('b',64),'status')->'profile'->>'region'='부산','cross-device profile');
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('a',64),'save',:'rev'::uuid,:'payload'::jsonb)->>'error'='STALE_REVISION','CAS stale write');
select (public.beagu_lv3_profile_v1(repeat('a',64),'status')->>'revision') as rev2 \gset
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('b',64),'save',:'rev2'::uuid,jsonb_set(:'payload'::jsonb,'{profile,school_mbti}','null'))->'profile'->'school_mbti'='null'::jsonb,'edit current value');
reset role;
select public.lv3_ci_assert((select count(*)=1 from beagu_lv3_private.interest_profile_v1),'one current profile no history');
select public.lv3_ci_assert((select bool_and(access_level=2) from public.beagu_level_sessions where token_sha256 in (repeat('a',64),repeat('b',64))),'legacy tier unchanged');
update beagu_lv3_private.profile_catalog_v1 set consent_version='ci-consent-v2';
set role service_role;
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('a',64),'status')->>'needs_review'='true','changed consent needs review');
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('a',64),'status')->'profile'='null'::jsonb,'obsolete profile not returned');
reset role;
update beagu_private.challenge_referral_profiles set disabled=true where visitor_id='00000000-0000-4000-8000-000000000001';
set role service_role;
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('a',64),'status')->>'error'='LV2_REQUIRED','revoked entitlement denied');
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('e',64),'withdraw')->>'error'='LV2_REQUIRED','expired erasure denied pending verified recovery');
select public.lv3_ci_assert(public.beagu_lv3_profile_v1(repeat('a',64),'withdraw')->>'withdrawn'='true','own deletion despite earned revocation');
reset role;
select public.lv3_ci_assert((select count(*)=0 from beagu_lv3_private.interest_profile_v1),'cascade profile deletion');
select public.lv3_ci_assert((select count(*)=0 from beagu_lv3_private.visit_gate_v1),'gate deletion');
select 'LV3_ISOLATED_POSTGRES_CHECKS_COMPLETED' as result;
