-- DEV-0723 candidate; do not apply without central release approval.
begin;
CREATE OR REPLACE FUNCTION public.beagu_school_game_rank_snapshot_top100_v1()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
-- v1.23.04 review candidate; DO NOT apply to production without approval.
-- Canonical totals: existing ledger; maxima: retained scores and receipts.
-- Fastest: retained victory times only. No claim to deleted history.
with eligible as (
 select school_id,school_name from public.schools
 where status='운영' and school_kind='초등학교' and school_id ~ '^[A-Z0-9]{7}$'
), scores as (
 select game,school_id,score as value from public.arcade_game_scores
 where game in ('volleyball_25','teacher_run_retirement') and score>=0
 union all
 select s.game,r.school_id,r.points from public.beagu_school_game_point_receipts r
 join public.arcade_game_sessions s on s.id=r.session_id and s.school_id=r.school_id
 where s.game in ('volleyball_25','teacher_run_retirement') and r.points>=0
), times as (
 select school_id,win_time_tenths as value from public.arcade_game_scores
 where game='volleyball_25' and win_time_tenths>0
 union all
 select s.school_id,f.win_time_tenths from public.arcade_fastest25_records f
 join public.arcade_game_sessions s on s.id=f.session_id and s.game='volleyball_25'
 where f.win_time_tenths>0
), metrics as (
 select 'total' as category,school_id,points as value from public.beagu_school_game_point_totals where points>0
 union all select case when game='volleyball_25' then 'volleyScore' else 'runScore' end,school_id,max(value) from scores group by game,school_id
 union all select 'volleyFastest',school_id,min(value) from times group by school_id
), ranked as (
 select m.category,m.school_id,e.school_name,m.value,
 row_number() over(partition by m.category order by
 case when m.category='volleyFastest' then m.value end asc,
 case when m.category<>'volleyFastest' then m.value end desc,m.school_id asc) as rank
 from metrics m join eligible e using(school_id)
), limited as (select * from ranked where rank<=100)
select jsonb_build_object('scope','verified_complete','basis','retained_official_records','categories',
 jsonb_object_agg(k.key,coalesce((select jsonb_agg(jsonb_build_object('schoolId',l.school_id,'schoolName',l.school_name,'rank',l.rank,'value',l.value) order by l.rank) from limited l where l.category=k.key),'[]'::jsonb)))
 as snapshot from (values ('total'),('volleyFastest'),('volleyScore'),('runScore')) k(key);

$function$;
revoke all on function public.beagu_school_game_rank_snapshot_top100_v1() from public, anon, authenticated;
grant execute on function public.beagu_school_game_rank_snapshot_top100_v1() to service_role;
commit;
