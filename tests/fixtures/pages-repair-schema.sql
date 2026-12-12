-- Isolated ephemeral PostgreSQL fixture; never run against production.
\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create role service_role;
create table public.beagu_site_release_state_v1(
 id integer primary key,production_sha text,production_version text,draft_sha text,draft_version text,draft_summary text,public_data_blob_sha text,updated_at timestamptz default now()
);
create table public.beagu_site_release_jobs_v1(
 id uuid primary key default gen_random_uuid(),action text not null check(action in ('bootstrap','stage_apply','stage_rollback','prod_apply','prod_rollback','data_refresh')),
 target text not null,from_sha text,to_sha text,version text,summary text,created_by uuid,status text not null default 'queued',public_data_blob_sha text,dispatch_requested_at timestamptz,finished_at timestamptz,deployed_url text
);
create unique index only_one_active on public.beagu_site_release_jobs_v1((1)) where status in ('queued','running');
create table public.beagu_site_release_history_v1(
 id bigint generated always as identity primary key,job_id uuid unique,target text,action text,version text,summary text,from_sha text,to_sha text,deployed_url text,deployed_at timestamptz default now()
);
create table public.beagu_admin_audit_events(actor_user_id uuid,event_type text,outcome text,details jsonb);
grant usage on schema public to service_role;
grant select,insert,update on public.beagu_site_release_state_v1,public.beagu_site_release_jobs_v1,public.beagu_site_release_history_v1,public.beagu_admin_audit_events to service_role;
grant usage,select on all sequences in schema public to service_role;
insert into public.beagu_site_release_state_v1(id,production_sha,production_version,draft_sha,draft_version,public_data_blob_sha) values(1,'b73cf32f0a9845dd62524a76e209c73d6e271578','v2.00.14','b73cf32f0a9845dd62524a76e209c73d6e271578','v2.00.14','d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3');
insert into public.beagu_site_release_jobs_v1(id,action,target,from_sha,to_sha,version,status,created_by,public_data_blob_sha) values('f654f04b-cd88-4d48-b9b8-eb0a9b56a169','prod_apply','production','118d4b49475e0a6f56b5d462e39ebeddb3ef6c1d','b73cf32f0a9845dd62524a76e209c73d6e271578','v2.00.14','deployed','00000000-0000-4000-8000-000000000001','d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3');
insert into public.beagu_site_release_history_v1(job_id,target,action,version,from_sha,to_sha) select id,target,action,version,from_sha,to_sha from public.beagu_site_release_jobs_v1;
