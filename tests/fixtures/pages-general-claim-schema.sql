-- Disposable PostgreSQL only; extend the older fixture to the current production column contract.
alter table public.beagu_site_release_jobs_v1 add column started_at timestamptz, add column dispatch_http_status integer, add column dispatch_outcome text, add column dispatch_workflow_run_id bigint, add column dispatch_result_at timestamptz;
