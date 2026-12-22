alter table public.beagu_metric_catalog alter column survey_year type smallint, alter column access_level type smallint;
alter table public.beagu_metric_catalog add constraint beagu_metric_catalog_check2 CHECK ((access_level =
CASE
    WHEN ((survey_year = 2026) AND ((question_id = 'percentile'::text) OR (question_id ~ '^Q(0[1-9]|1[0-3])$'::text))) THEN 1
    ELSE 2
END));
alter table public.beagu_release_metrics_v2 alter column survey_year type smallint, alter column access_level type smallint;
alter table public.beagu_release_metrics_v2 add constraint beagu_release_metrics_level_policy CHECK ((access_level =
CASE
    WHEN ((survey_year = 2026) AND ((question_id = 'percentile'::text) OR (question_id ~ '^Q(0[1-9]|1[0-3])$'::text))) THEN 1
    ELSE 2
END));
alter table public.beagu_metric_catalog add column verification_evidence text;
alter table public.beagu_release_metrics_v2 add column approved_by text, add column approval_evidence text;
create table mock_identity(tier int,kind text,active boolean);
insert into mock_identity values(1,'personal',true);
create function public.beagu_participation_auth_v2(text,text,text,text,bool) returns jsonb language sql as $$
select jsonb_build_object('level',tier,'authKind',kind,'memberId','fixture','provisional',false)
 from public.mock_identity where active and $1='verify' and $2=repeat('a',64) $$;
create function public.beagu_2026_edited_read_v1(text[],int) returns jsonb language sql as $$
select jsonb_build_object('active',true,'schools',jsonb_build_object($1[1],jsonb_build_object('percentile',30))) $$;
