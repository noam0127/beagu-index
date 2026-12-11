-- Disposable CI database; synthetic dependencies only.
create schema beagu_private;
create schema extensions;
create extension pgcrypto with schema extensions;
grant usage on schema beagu_private,extensions to service_role;
create table public.beagu_lv1_office_directory(sido_standard text,support_office text);
insert into public.beagu_lv1_office_directory values ('부산','부산광역시동래교육지원청'),('경남','창원교육지원청(마산센터)'),('경남','창원교육지원청(진해센터)');
insert into public.beagu_lv1_office_directory select '강원','가상'||i::text||'교육지원청' from generate_series(1,41) as t(i);
grant select on public.beagu_lv1_office_directory to service_role;
create function public.beagu_school_like_actor_v1(text) returns uuid language sql stable
as $$ select case $1 when 'fixture-a' then '10000000-0000-4000-8000-000000000001'::uuid when 'fixture-b' then '10000000-0000-4000-8000-000000000002'::uuid else null end $$;
revoke all on function public.beagu_school_like_actor_v1(text) from public,anon,authenticated;
grant execute on function public.beagu_school_like_actor_v1(text) to service_role;
