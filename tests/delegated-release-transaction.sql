\set ON_ERROR_STOP on
-- Disposable local CI database only. All identities and release SHAs are synthetic.
DO $$ BEGIN
 IF current_database() <> 'beagu_delegation_ci' THEN RAISE EXCEPTION 'test database required'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $$;
\ir ../supabase/migrations/20261121_site_release_manager.sql
ALTER TABLE public.beagu_site_release_state_v1 ADD COLUMN public_data_blob_sha text;
ALTER TABLE public.beagu_site_release_jobs_v1 ADD COLUMN public_data_blob_sha text, ADD COLUMN dispatch_requested_at timestamptz;
CREATE TABLE public.beagu_admin_accounts(user_id uuid PRIMARY KEY,enabled boolean NOT NULL,role text NOT NULL);
CREATE TABLE public.beagu_admin_audit_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor_user_id uuid,event_type text,outcome text,details jsonb);
ALTER TABLE public.beagu_admin_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.beagu_admin_audit_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.beagu_admin_accounts,public.beagu_admin_audit_events FROM public,anon,authenticated;
-- Match existing production SELECT + row-lock UPDATE privileges in this disposable fixture only.
GRANT SELECT,UPDATE ON public.beagu_admin_accounts TO service_role;
GRANT SELECT,INSERT ON public.beagu_admin_audit_events TO service_role;
GRANT USAGE,SELECT ON SEQUENCE public.beagu_admin_audit_events_id_seq TO service_role;
INSERT INTO public.beagu_admin_accounts VALUES ('00000000-0000-0000-0000-000000000001',true,'owner');
CREATE FUNCTION public.beagu_admin_active_mfa_session(uid uuid,sid uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT uid='00000000-0000-0000-0000-000000000001'::uuid AND sid='00000000-0000-0000-0000-000000000002'::uuid $$;
REVOKE ALL ON FUNCTION public.beagu_admin_active_mfa_session(uuid,uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_admin_active_mfa_session(uuid,uuid) TO service_role;
\ir fixtures/delegated-release-transition-v2.sql
REVOKE ALL ON FUNCTION public.beagu_release_transition_v2(text,jsonb) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_release_transition_v2(text,jsonb) TO service_role;
\ir ../scripts/release-manager/delegation-transaction-v1.sql
DO $$ BEGIN
 IF has_function_privilege('anon','public.beagu_release_delegation_v1(text,jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','public.beagu_release_delegation_v1(text,jsonb)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.beagu_release_delegation_v1(text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'incorrect ACL'; END IF;
END $$;
UPDATE public.beagu_site_release_state_v1 SET production_sha=repeat('a',40),draft_sha=repeat('a',40),production_version='v0.0.0',draft_version='v0.0.0',draft_summary='synthetic' WHERE id=1;
-- Simulate an enqueue failure after register has updated draft. The original
-- transition catches unique_violation and the delegation RPC must roll back register.
CREATE FUNCTION public.ci_reject_synthetic_job() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.to_sha=repeat('c',40) THEN RAISE unique_violation USING MESSAGE='synthetic enqueue failure'; END IF; RETURN NEW; END $$;
CREATE TRIGGER ci_reject_synthetic_job BEFORE INSERT ON public.beagu_site_release_jobs_v1 FOR EACH ROW EXECUTE FUNCTION public.ci_reject_synthetic_job();
SET ROLE service_role;
DO $$
DECLARE g jsonb; r jsonb; p jsonb; x jsonb;
BEGIN
 p:=jsonb_build_object('owner_id','00000000-0000-0000-0000-000000000001','session_id','00000000-0000-0000-0000-000000000002','confirmed',true,'github_user_id',128855058,'github_app_id',1144995);
 r:=public.beagu_release_delegation_v1('read','{}');
 IF r->>'error' IS DISTINCT FROM 'delegation_inactive' THEN RAISE EXCEPTION 'initial state %',r; END IF;
 r:=public.beagu_release_delegation_v1('grant',p||jsonb_build_object('session_id','00000000-0000-0000-0000-000000000003'));
 IF r->>'error' IS DISTINCT FROM 'admin_mfa_required' THEN RAISE EXCEPTION 'MFA %',r; END IF;
 r:=public.beagu_release_delegation_v1('grant',p);
 IF r->>'active' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'grant %',r; END IF;
 g:=public.beagu_release_delegation_v1('read','{}');
 IF g->>'active' IS DISTINCT FROM 'true' OR g->>'id' IS NULL THEN RAISE EXCEPTION 'read %',g; END IF;
 PERFORM pg_sleep(0.01);
 x:=jsonb_build_object('grant_id',g->>'id','owner_id',g->>'ownerId','github_user_id',128855058,'github_app_id',1144995,'request_id','101','created_at',clock_timestamp(),'body_sha256',repeat('d',64),'run_id','202','base',repeat('a',40),'candidate',repeat('c',40),'version','v0.0.1','summary','synthetic test release');
 r:=public.beagu_release_delegation_v1('submit',x||jsonb_build_object('github_app_id',0));
 IF r->>'error' IS DISTINCT FROM 'delegation_identity_mismatch' THEN RAISE EXCEPTION 'identity %',r; END IF;
 r:=public.beagu_release_delegation_v1('submit',x);
 IF r->>'error' IS DISTINCT FROM 'delegation_transition_conflict' OR EXISTS(SELECT 1 FROM public.beagu_site_release_jobs_v1) OR (SELECT draft_sha FROM public.beagu_site_release_state_v1 WHERE id=1) IS DISTINCT FROM repeat('a',40) THEN RAISE EXCEPTION 'atomic rollback %',r; END IF;
 x:=x||jsonb_build_object('candidate',repeat('b',40));
 r:=public.beagu_release_delegation_v1('submit',x);
 IF r->>'id' IS NULL OR (SELECT count(*) FROM public.beagu_site_release_jobs_v1 WHERE status='queued')<>1 THEN RAISE EXCEPTION 'enqueue %',r; END IF;
 r:=public.beagu_release_delegation_v1('submit',x);
 IF r->>'error' IS DISTINCT FROM 'delegation_request_consumed' THEN RAISE EXCEPTION 'replay %',r; END IF;
 r:=public.beagu_release_delegation_v1('revoke',p);
 IF r->>'active' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'revoke %',r; END IF;
 r:=public.beagu_release_delegation_v1('submit',x||jsonb_build_object('request_id','102'));
 IF r->>'error' IS DISTINCT FROM 'delegation_inactive' THEN RAISE EXCEPTION 'revoked %',r; END IF;
 RAISE NOTICE 'delegated release transaction: ACL, MFA, grant/read, identity, atomic rollback, enqueue, replay, revoke passed';
END $$;
RESET ROLE;
