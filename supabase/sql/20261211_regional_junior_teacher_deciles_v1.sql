-- #742: service-role-only regional distribution of approved official facts.
-- Install through the existing release gate; no client-side enumeration.
create or replace view public.beagu_regional_junior_teacher_deciles_v1
with (security_invoker = true) as
with valid as (
  select distinct on (s.school_id)
    s.school_id, s.sido_standard as region, f.fact_value as ratio,
    f.source_year
  from public.schools s
  join public.beagu_school_report_official_facts f using (school_id)
  where s.school_kind = '초등학교' and s.status = '운영'
    and s.sido_standard in ('서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주')
    and f.fact_key = 'junior_teacher_ratio'
    and f.review_status = 'APPROVED'
    and f.survey_year = 2025 and f.source_year = 2024
    and f.unit = '%' and f.fact_value between 0 and 100
  order by s.school_id, f.updated_at desc nulls last, f.fact_value asc
), ranked as (
  select *, count(*) over(partition by region) as n,
    rank() over(partition by region order by ratio desc) as high_rank,
    rank() over(partition by region order by ratio asc) as low_rank
  from valid
), boundaries as (
  select *,
    min(ratio) filter(where high_rank <= ceil(n/10.0)) over(partition by region) as high_min,
    max(ratio) filter(where low_rank <= ceil(n/10.0)) over(partition by region) as low_max
  from ranked
)
select school_id, region, ratio, source_year,
  case when high_rank <= ceil(n/10.0) then 'upper'
       when low_rank <= ceil(n/10.0) then 'lower' end as band
from boundaries
where n >= 10 and high_min > low_max
  and (high_rank <= ceil(n/10.0) or low_rank <= ceil(n/10.0));
revoke all on public.beagu_regional_junior_teacher_deciles_v1 from public, anon, authenticated;
grant select on public.beagu_regional_junior_teacher_deciles_v1 to service_role;
