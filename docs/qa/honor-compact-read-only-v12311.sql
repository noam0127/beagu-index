-- Review-only SELECT. No migration, function creation, grants, or DML.
-- $1: trusted existing public schoolIdsByYear object (2023–2025), never client input.
-- $2: validated school_id or NULL. Call ONLY after verified nonprovisional Lv2 + read shield.
-- Ranking candidate population: operating elementary schools, same scope as official game RPC.
-- The editionId is a content fingerprint of this projection, NOT an archived edition certificate.
WITH history AS MATERIALIZED (
 SELECT key::int AS yr, jsonb_array_elements_text(value) AS id FROM jsonb_each($1::jsonb)
), universe AS MATERIALIZED (
 SELECT school_id, btrim(school_name) AS name FROM public.schools
 WHERE status='운영' AND school_kind='초등학교' AND school_id ~ '^[A-Z0-9]{7}$'
), approved AS MATERIALIZED (
 SELECT school_id,source_row FROM public.beagu_edited_school_rows
 WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED'
), allowed AS MATERIALIZED (
 SELECT a.school_id FROM approved a
 WHERE NOT EXISTS (SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold h WHERE h.school_id=a.school_id AND h.active)
 AND NOT EXISTS (SELECT 1 FROM beagu_private.beagu_2026_percentile_v13_decisions d WHERE d.id=(
 SELECT d2.id FROM beagu_private.beagu_2026_percentile_v13_decisions d2 WHERE d2.school_id=a.school_id AND d2.access_level=2 ORDER BY d2.decided_at DESC,d2.id DESC LIMIT 1) AND d.decision='REVOKE')
), game AS MATERIALIZED (
 SELECT public.beagu_school_game_rank_snapshot_v12304() AS snapshot
), categories AS (
 SELECT unnest(ARRAY['total','volleyFastest','volleyScore','runScore']) AS key
), awards AS MATERIALIZED (
 SELECT c.key,r."schoolId" AS school_id,r.rank,r.value FROM game g CROSS JOIN categories c
 CROSS JOIN LATERAL jsonb_to_recordset(g.snapshot->'categories'->c.key) AS r("schoolId" text,rank integer,value bigint)
), game_points AS (
 SELECT school_id,jsonb_agg(jsonb_build_object('key',key,'rank',rank) ORDER BY key) AS awards,
 sum(CASE rank WHEN 1 THEN 9 WHEN 2 THEN 8 WHEN 3 THEN 7 ELSE 3 END)::numeric/4 AS points
 FROM awards GROUP BY school_id
), history_all AS (
 SELECT yr,id FROM history UNION ALL SELECT 2026,school_id FROM allowed
), participation AS (
 SELECT id,array_agg(DISTINCT yr ORDER BY yr) AS years FROM history_all GROUP BY id
), scores AS (
 SELECT u.school_id,u.name,coalesce(p.years,ARRAY[]::int[]) AS years,coalesce(g.awards,'[]'::jsonb) AS awards,
 (ARRAY[0,10,30,60,100])[coalesce(cardinality(p.years),0)+1] AS pp,coalesce(g.points,0) AS gp
 FROM universe u LEFT JOIN participation p ON p.id=u.school_id LEFT JOIN game_points g USING(school_id)
), ranked AS (
 SELECT *,pp+gp AS score,CASE WHEN pp+gp>0 THEN rank() OVER(ORDER BY pp+gp DESC) END AS rank FROM scores
), projected AS (
 SELECT school_id,score,rank,jsonb_build_object('schoolId',school_id,'name',name,'years',years,'awards',awards,'participationPoints',pp,'gamePoints',gp,'score',score,'rank',rank) AS row FROM ranked
), top_rows AS (
 SELECT * FROM projected WHERE rank<=10 ORDER BY score DESC,school_id LIMIT 100
), valid AS (
 SELECT
 (SELECT count(*) BETWEEN 1 AND 10000 AND count(*)=count(DISTINCT school_id) AND bool_and(name IS NOT NULL AND length(name) BETWEEN 1 AND 100) FROM universe)
 AND (SELECT count(*)>0 AND count(*)=count(DISTINCT school_id) AND max(source_row)-min(source_row)+1=count(*) FROM approved)
 AND NOT EXISTS(SELECT 1 FROM approved a WHERE NOT EXISTS(SELECT 1 FROM universe u WHERE u.school_id=a.school_id))
 AND (SELECT count(DISTINCT yr)=3 AND bool_and(yr IN (2023,2024,2025) AND id ~ '^[A-Z0-9]{7}$') AND count(*)=count(DISTINCT (yr,id)) FROM history)
 AND (SELECT snapshot->>'scope'='verified_complete' AND snapshot->>'basis'='retained_official_records' AND jsonb_typeof(snapshot->'categories')='object' AND (SELECT count(*) FROM jsonb_object_keys(snapshot->'categories'))=4 FROM game)
 AND NOT EXISTS(SELECT 1 FROM game g CROSS JOIN categories c WHERE jsonb_typeof(g.snapshot->'categories'->c.key) IS DISTINCT FROM 'array')
 AND NOT EXISTS(SELECT 1 FROM awards a WHERE a.rank NOT BETWEEN 1 AND 10 OR a.rank IS NULL OR a.value IS NULL OR a.value<CASE WHEN a.key='volleyFastest' THEN 1 ELSE 0 END OR NOT EXISTS(SELECT 1 FROM universe u WHERE u.school_id=a.school_id))
 AND NOT EXISTS(SELECT 1 FROM awards GROUP BY key HAVING count(*)<>count(DISTINCT school_id) OR count(*)<>count(DISTINCT rank) OR min(rank)<>1 OR max(rank)<>count(*))
 AND ($2::text IS NULL OR $2::text ~ '^[A-Z0-9]{7}$') AS ok
), fingerprint AS (
 SELECT encode(sha256(convert_to(jsonb_build_object(
 'registered',(SELECT jsonb_agg(jsonb_build_array(school_id,source_row) ORDER BY school_id) FROM approved),
 'allowed',(SELECT coalesce(jsonb_agg(school_id ORDER BY school_id),'[]'::jsonb) FROM allowed),
 'history',$1::jsonb,'game',(SELECT snapshot FROM game))::text,'UTF8')),'hex') AS id
)
SELECT CASE WHEN valid.ok IS TRUE THEN jsonb_build_object(
 'scope','verified_honor_compact_v1','level',2,'editionId',fingerprint.id,
 'top',(SELECT coalesce(jsonb_agg(row ORDER BY score DESC,school_id),'[]'::jsonb) FROM top_rows),
 'omittedTies', (SELECT count(*) FROM projected WHERE rank<=10)-(SELECT count(*) FROM top_rows),
 'selected',(SELECT row FROM projected WHERE school_id=$2::text)
) END AS snapshot FROM valid CROSS JOIN fingerprint;
