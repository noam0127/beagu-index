-- REVIEW ONLY. Exact live function definition before proposed replacement; no grants or owner changes.
CREATE OR REPLACE FUNCTION public.beagu_2026_edited_read_v1(p_ids text[], p_level integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('active',exists(select 1 from public.beagu_edited_school_rows where survey_year=2026 and source_tab='2026 최종 편집본' and release_status='APPROVED'),
 'schools',coalesce((select jsonb_object_agg(r.school_id,r.display_values) from public.beagu_edited_school_rows r
 where r.survey_year=2026 and r.source_tab='2026 최종 편집본' and r.release_status='APPROVED' and p_level=2 and cardinality(p_ids) between 1 and 20 and r.school_id=any(p_ids)
 and not exists(select 1 from beagu_private.beagu_2026_civic_publication_hold h where h.school_id=r.school_id and h.active)
 and not exists(select 1 from beagu_private.beagu_2026_percentile_v13_decisions d where d.id=(select d2.id from beagu_private.beagu_2026_percentile_v13_decisions d2 where d2.school_id=r.school_id and d2.access_level=p_level order by d2.decided_at desc,d2.id desc limit 1) and d.decision='REVOKE')
 ),'{}'::jsonb));
$function$;
