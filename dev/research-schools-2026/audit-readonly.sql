-- Read-only audit; reuse existing production tables. Never apply as a migration.
begin read only;
select count(*) as records, count(distinct school_id) as distinct_schools,
 count(*) filter (where match_status='HOLD') as unmatched,
 count(*) filter (where starts_on is not null and ends_on is not null) as exact_dates,
 count(*) filter (where publication_status='APPROVED') as approved
from public.beagu_research_school_designations_v1 where academic_year=2026;
select c.region,c.collection_status,c.expected_elementary_count,
 count(distinct d.school_id) filter(where d.match_status='EXACT') as matched_schools,
 count(distinct d.school_id) filter(where d.designation_status='PERMANENT') as permanent_schools
from public.beagu_research_school_coverage_v1 c
left join public.beagu_research_school_designations_v1 d using(academic_year,region)
where c.academic_year=2026 group by 1,2,3 order by 1;
-- No nationwide ratio until all denominators and permanent-school scope are comparable.
rollback;
