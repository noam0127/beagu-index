-- Disposable PostgreSQL only. The prior #785 fixture migration already
-- installs all four dispatch outcome columns. Add only the missing started_at.
\set ON_ERROR_STOP on
alter table public.beagu_site_release_jobs_v1 add column if not exists started_at timestamptz;
do $fixture$
begin
 if (select count(*) from information_schema.columns where table_schema='public'
     and table_name='beagu_site_release_jobs_v1' and
     ((column_name='started_at' and data_type='timestamp with time zone')
      or (column_name='dispatch_http_status' and data_type='integer')
      or (column_name='dispatch_outcome' and data_type='text')
      or (column_name='dispatch_workflow_run_id' and data_type='bigint')
      or (column_name='dispatch_result_at' and data_type='timestamp with time zone')))<>5
 then raise exception 'fixture dispatch column contract mismatch'; end if;
end $fixture$;
