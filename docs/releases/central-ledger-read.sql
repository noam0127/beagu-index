-- Read-only MVCC snapshot. Never includes survey or account data.
select jsonb_build_object(
 'schema',1,'observedAt',statement_timestamp(),
 'production',(select jsonb_build_object('sha',production_sha,'version',production_version,'updatedAt',updated_at) from public.beagu_site_release_state_v1 where id=1),
 'activeCount',(select count(*) from public.beagu_site_release_jobs_v1 where status is distinct from 'deployed' and status is distinct from 'failed'),
 'jobs',coalesce((select jsonb_agg(jsonb_build_array(id,status,to_sha,version) order by id) from public.beagu_site_release_jobs_v1 where status is distinct from 'deployed' and status is distinct from 'failed'),'[]'::jsonb),
 'historyCount',(select count(*) from public.beagu_site_release_history_v1 where target='production'),
 'history',coalesce((select jsonb_agg(jsonb_build_array(to_sha,version,deployed_at) order by deployed_at desc,id desc) from (select id,to_sha,version,deployed_at from public.beagu_site_release_history_v1 where target='production' order by deployed_at desc,id desc limit 5000) h),'[]'::jsonb)
) as snapshot;
