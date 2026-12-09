-- Disposable LOCAL PostgreSQL only; never use a Supabase connection.
-- createdb beagu_school_comments_fixture
-- psql -X -d beagu_school_comments_fixture -f tests/school-comments-postgres-fixture.sql
-- Actual candidate migration is included, not a reimplementation.
-- Minimal synthetic dependencies use the production catalog/atomic RPC contract
-- read on 2026-12-09. Not a full production schema or a concurrency test.
\set ON_ERROR_STOP on
BEGIN;
DO $guard$
BEGIN
 IF current_database() <> 'beagu_school_comments_fixture'
    OR to_regnamespace('beagu_private') IS NOT NULL
    OR to_regclass('public.schools') IS NOT NULL
    OR to_regclass('public.beagu_postit_posts') IS NOT NULL
    OR to_regclass('public.beagu_level_sessions') IS NOT NULL
 THEN RAISE EXCEPTION 'Refusing non-empty/non-fixture database'; END IF;
END
$guard$;
DO $roles$
BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END
$roles$;
CREATE SCHEMA beagu_private;
CREATE TABLE public.schools (school_id text PRIMARY KEY);
CREATE TABLE public.beagu_level_sessions (
 token_sha256 text PRIMARY KEY, access_level integer NOT NULL CHECK (access_level IN (1,2)),
 identity_visitor_id uuid, identity_campaign text, expires_at timestamptz NOT NULL
);
CREATE TABLE beagu_private.challenge_device_claims (
 campaign text NOT NULL, visitor_id uuid NOT NULL, device_secret_sha256 text NOT NULL,
 PRIMARY KEY(campaign,visitor_id)
);
CREATE TABLE beagu_private.challenge_referral_profiles (
 campaign text NOT NULL, visitor_id uuid NOT NULL, access_level integer NOT NULL CHECK(access_level IN (1,2)),
 valid_referrals integer NOT NULL CHECK(valid_referrals BETWEEN 0 AND 1), upgraded_at timestamptz,
 disabled boolean NOT NULL DEFAULT false, PRIMARY KEY(campaign,visitor_id)
);
CREATE TABLE public.beagu_postit_posts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), author_uid uuid NOT NULL, client_request_id uuid NOT NULL,
 subject_type text NOT NULL, school_id text REFERENCES public.schools(school_id),
 game_slug text, comparison_selection text, body text NOT NULL CHECK(char_length(btrim(body)) BETWEEN 1 AND 200),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 status text NOT NULL DEFAULT 'published' CONSTRAINT beagu_postit_posts_status_check CHECK(status IN ('published','hidden','removed')),
 UNIQUE(author_uid,client_request_id)
);
CREATE TABLE public.beagu_postit_reactions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), author_uid uuid NOT NULL,
 target_type text NOT NULL CHECK(target_type IN ('post','comment')), target_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('like','report')), UNIQUE(author_uid,target_type,target_id,kind)
);
CREATE TABLE public.beagu_postit_settings(id integer PRIMARY KEY,max_daily_posts integer NOT NULL);
ALTER TABLE public.beagu_postit_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.beagu_postit_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.beagu_level_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE beagu_private.challenge_device_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE beagu_private.challenge_referral_profiles ENABLE ROW LEVEL SECURITY;
INSERT INTO public.beagu_postit_settings VALUES(1,5);
-- Existing earned predicate, catalog source verified 2026-12-09.
CREATE FUNCTION public.beagu_has_earned_challenge_visitor(p_visitor uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
 select p_visitor is not null and exists(
   select 1 from beagu_private.challenge_referral_profiles p
   where p.campaign='2026' and p.visitor_id=p_visitor
     and p.access_level>=2 and p.valid_referrals>=1
     and p.upgraded_at is not null and p.disabled=false
 )
$fn$;
-- Existing atomic writer: preserve advisory locking, nonce and quota semantics.
CREATE FUNCTION public.beagu_postit_create_post_v2(p_actor uuid,p_request_id uuid,p_subject_type text,p_school_id text,p_game_slug text,p_comparison_selection text,p_body text) RETURNS jsonb
LANGUAGE plpgsql SET search_path TO '' AS $fn$
declare
  v_id uuid;
  v_count bigint;
  v_latest timestamptz;
  v_limit integer;
begin
  if p_actor is null or p_request_id is null or p_body is null
     or pg_catalog.char_length(pg_catalog.btrim(p_body)) not between 1 and 200
     or p_subject_type is null or p_subject_type not in ('school','game','comparison') then
    return pg_catalog.jsonb_build_object('error','INVALID_POST');
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_actor::text), 20261121);
  select id into v_id from public.beagu_postit_posts
  where author_uid=p_actor and client_request_id=p_request_id;
  if found then return pg_catalog.jsonb_build_object('id',v_id,'replayed',true); end if;
  select max_daily_posts into v_limit from public.beagu_postit_settings where id=1;
  if v_limit is null then return pg_catalog.jsonb_build_object('error','POST_RATE_LIMIT'); end if;
  select count(*) filter(where created_at >= pg_catalog.date_trunc('day',pg_catalog.now(),'Asia/Seoul')),max(created_at)
  into v_count,v_latest from public.beagu_postit_posts where author_uid=p_actor;
  if v_count >= v_limit or
     (v_latest is not null and v_latest > pg_catalog.clock_timestamp()-interval '90 seconds') then
    return pg_catalog.jsonb_build_object('error','POST_RATE_LIMIT');
  end if;
  insert into public.beagu_postit_posts(author_uid,client_request_id,subject_type,school_id,game_slug,comparison_selection,body)
  values(p_actor,p_request_id,p_subject_type,p_school_id,p_game_slug,p_comparison_selection,p_body) returning id into v_id;
  return pg_catalog.jsonb_build_object('id',v_id,'replayed',false);
end;
$fn$;
REVOKE ALL ON FUNCTION public.beagu_has_earned_challenge_visitor(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.beagu_postit_create_post_v2(uuid,uuid,text,text,text,text,text) FROM PUBLIC,anon,authenticated;
INSERT INTO public.schools VALUES ('A000001'),('B000002');
-- Existing ordinary post must remain visible to a legacy published-only reader.
INSERT INTO public.beagu_postit_posts(id,author_uid,client_request_id,subject_type,school_id,body)
VALUES ('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000099','00000000-0000-4000-8000-000000000099','school','A000001','legacy fixture');
\ir ../supabase/migrations/20261209153000_beagu_school_comments.sql
-- A second application should be safe.
\ir ../supabase/migrations/20261209153000_beagu_school_comments.sql
INSERT INTO beagu_private.challenge_referral_profiles
SELECT '2026',('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,2,1,clock_timestamp(),false
FROM generate_series(1,4) i;
INSERT INTO beagu_private.challenge_device_claims
SELECT '2026',visitor_id,repeat((row_number() over(order by visitor_id))::text,64)
FROM beagu_private.challenge_referral_profiles;
INSERT INTO public.beagu_level_sessions
SELECT repeat(substr('abcd',row_number() over(order by visitor_id)::int,1),64),2,visitor_id,'2026',clock_timestamp()+interval '1 day'
FROM beagu_private.challenge_referral_profiles;
INSERT INTO public.beagu_level_sessions VALUES
(repeat('e',64),1,'00000000-0000-4000-8000-000000000001','2026',clock_timestamp()+interval '1 day'),
(repeat('f',64),2,NULL,NULL,clock_timestamp()+interval '1 day'),
(repeat('0',64),2,'00000000-0000-4000-8000-000000000001','2026',clock_timestamp()-interval '1 second');
CREATE FUNCTION pg_temp.assert_true(ok boolean,label text) RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL %', label; END IF; RAISE NOTICE 'PASS %',label; END $fn$;
CREATE FUNCTION pg_temp.call_comment(s text,d text,op text,school text DEFAULT 'A000001',req uuid DEFAULT NULL,target uuid DEFAULT NULL,body text DEFAULT NULL,liked boolean DEFAULT NULL)
RETURNS jsonb LANGUAGE sql AS $fn$
SELECT public.beagu_school_comments_v1(repeat(s,64),repeat(d,64),op,school,req,target,body,liked)
$fn$;
DO $test$
DECLARE
  r jsonb; target uuid; other uuid; nonce uuid:='00000000-0000-4000-8000-000000000020';
BEGIN
 PERFORM pg_temp.assert_true(NOT has_function_privilege('anon','public.beagu_school_comments_v1(text,text,text,text,uuid,uuid,text,boolean)','EXECUTE'),'anon no RPC execute');
 PERFORM pg_temp.assert_true(NOT has_function_privilege('authenticated','public.beagu_school_comments_v1(text,text,text,text,uuid,uuid,text,boolean)','EXECUTE'),'authenticated no RPC execute');
 PERFORM pg_temp.assert_true(has_function_privilege('service_role','public.beagu_school_comments_v1(text,text,text,text,uuid,uuid,text,boolean)','EXECUTE'),'service role execute');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('e','1','list')->>'error'='LEVEL2_DEVICE_REQUIRED','Lv1 denied');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('f','1','list')->>'error'='LEVEL2_DEVICE_REQUIRED','shared Lv2 code denied');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('a','2','list')->>'error'='LEVEL2_DEVICE_REQUIRED','wrong device denied');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('0','1','list')->>'error'='LEVEL2_DEVICE_REQUIRED','expired denied');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('a','1','list','ZZZZZZZ')->>'error'='INVALID_SCHOOL','invalid school');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('a','1','list')->>'count'='0','legacy post excluded');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('a','1','create','A000001',nonce,NULL,'test@example.com')->>'error'='INVALID_COMMENT','email blocked');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('a','1','create','A000001',nonce,NULL,repeat('a',201))->>'error'='INVALID_COMMENT','length blocked');
 r:=pg_temp.call_comment('a','1','create','A000001',nonce,NULL,'synthetic fixture');
 target:=(r->>'id')::uuid;
 PERFORM pg_temp.assert_true(target IS NOT NULL AND r->>'replayed'='false','create');
 PERFORM pg_temp.assert_true((SELECT count(*)=1 FROM public.beagu_postit_posts WHERE status='published'),'old published reader cannot see new comment');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('a','1','create','A000001',nonce,NULL,'synthetic fixture')->>'replayed'='true','same nonce replay');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('a','1','create','B000002',nonce,NULL,'synthetic fixture')->>'error'='REQUEST_CONFLICT','nonce cross-school conflict');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('a','1','create','A000001',nonce,NULL,'changed fixture')->>'error'='REQUEST_CONFLICT','nonce changed payload conflict');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('a','1','create','A000001',gen_random_uuid(),NULL,'rate limited')->>'error'='POST_RATE_LIMIT','90s rate limit');
 r:=pg_temp.call_comment('a','1','list');
 PERFORM pg_temp.assert_true(r->>'count'='1' AND r->'comments'->0->>'mine'='true' AND NOT (r->'comments'->0 ? 'author_uid'),'owner flag and no uid');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('b','2','list','B000002')->>'count'='0','school isolation list');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('b','2','remove','A000001',NULL,target)->>'error'='NOT_OWNER','other author delete denied');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('a','1','remove','B000002',NULL,target)->>'error'='TARGET_UNAVAILABLE','cross-school target denied');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('a','1','report','A000001',NULL,target)->>'error'='CANNOT_REPORT_OWN','own report denied');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('b','2','set_like','A000001',NULL,target,NULL,true)->>'likes'='1','like');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('b','2','set_like','A000001',NULL,target,NULL,true)->>'likes'='1','idempotent like');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('b','2','set_like','A000001',NULL,target,NULL,false)->>'likes'='0','unlike');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('b','2','report','A000001',NULL,target)->>'hidden'='false','first report');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('b','2','list')->>'count'='0','reporter immediately hidden');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('a','1','list')->>'count'='1','other viewers still see');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('b','2','report','A000001',NULL,target)->>'hidden'='false','duplicate report not counted');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('c','3','report','A000001',NULL,target)->>'hidden'='false','second independent report');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('d','4','report','A000001',NULL,target)->>'hidden'='true','third independent report hides');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('a','1','list')->>'count'='0','global hide');
 PERFORM pg_temp.assert_true(pg_temp.call_comment('a','1','remove','A000001',NULL,target)->>'removed'='true','owner can remove hidden item');
 PERFORM pg_temp.assert_true((SELECT status='school_removed' FROM public.beagu_postit_posts WHERE id=target),'soft delete status');
 UPDATE beagu_private.challenge_referral_profiles SET disabled=true WHERE visitor_id='00000000-0000-4000-8000-000000000001';
 PERFORM pg_temp.assert_true(pg_temp.call_comment('a','1','list')->>'error'='LEVEL2_DEVICE_REQUIRED','revoked immediately denied');
 UPDATE beagu_private.challenge_referral_profiles SET disabled=false,valid_referrals=0 WHERE visitor_id='00000000-0000-4000-8000-000000000001';
 PERFORM pg_temp.assert_true(pg_temp.call_comment('a','1','list')->>'error'='LEVEL2_DEVICE_REQUIRED','lost earned referral denied');
END
$test$;
ROLLBACK;
\echo 'school-comments PostgreSQL sequential fixture passed (not concurrency or production integration)'
