-- ChatGPT CMS: dynamic engagement. Initial deployment only; no per-report server change.
-- Existing r001-r030, external studies, counts, claims, and v1 RPC remain untouched.
begin;
alter table public.beagu_culture_article_counts_v1
 drop constraint beagu_culture_article_counts_v1_article_key_check,
 add constraint beagu_culture_article_counts_v1_article_key_check
 check(article_key ~ '^(r[0-9]{3}|r[1-9][0-9]{3,5}|ext-[a-z0-9-]{3,50})$');
create or replace function public.beagu_culture_cms_engage_v1(
 p_issue integer,
 p_reader_hash text,
 p_action text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
 p_key text;
 affected integer := 0;
 current_views bigint := 0;
 current_hearts bigint := 0;
 is_liked boolean := false;
begin
 if p_issue is null or p_issue not between 31 and 999999
   or p_reader_hash is null or p_reader_hash !~ '^[0-9a-f]{64}$'
   or p_action is null or p_action not in ('view','heart','unheart') then
   raise exception 'invalid_engagement_request' using errcode='22023';
 end if;
 -- The published registry, not an ID range, grants eligibility. Lock the row
 -- until the action commits, so unpublish and engagement cannot race.
 perform 1 from public.beagu_culture_reports_v1
 where issue=p_issue and status='published' and published_at is not null
 for share;
 if not found then raise exception 'report_not_public' using errcode='22023'; end if;
 p_key:='r'||case when p_issue<1000 then pg_catalog.lpad(p_issue::text,3,'0') else p_issue::text end;
 insert into public.beagu_culture_article_counts_v1 (article_key) values (p_key)
 on conflict (article_key) do nothing;

 if p_action='view' then
  insert into public.beagu_culture_article_claims_v1(article_key,reader_hash,action,last_at)
  values(p_key,p_reader_hash,'view',now())
  on conflict(article_key,reader_hash,action)
  do update set last_at=excluded.last_at
   where public.beagu_culture_article_claims_v1.last_at < now()-interval '24 hours';
  get diagnostics affected = row_count;
  if affected>0 then
   update public.beagu_culture_article_counts_v1 set views=views+1,updated_at=now() where article_key=p_key;
  end if;
 elsif p_action='heart' then
  insert into public.beagu_culture_article_claims_v1(article_key,reader_hash,action,last_at)
  values(p_key,p_reader_hash,'heart',now())
  on conflict(article_key,reader_hash,action) do nothing;
  get diagnostics affected = row_count;
  if affected>0 then
   update public.beagu_culture_article_counts_v1 set hearts=hearts+1,updated_at=now() where article_key=p_key;
  end if;
 else
  delete from public.beagu_culture_article_claims_v1
   where article_key=p_key and reader_hash=p_reader_hash and action='heart';
  get diagnostics affected = row_count;
  if affected>0 then
   update public.beagu_culture_article_counts_v1 set hearts=greatest(0,hearts-1),updated_at=now()
   where article_key=p_key;
  end if;
 end if;

 select views,hearts into current_views,current_hearts
  from public.beagu_culture_article_counts_v1 where article_key=p_key;
 select exists (
  select 1 from public.beagu_culture_article_claims_v1
  where article_key=p_key and reader_hash=p_reader_hash and action='heart'
 ) into is_liked;
 return jsonb_build_object('views',current_views,'hearts',current_hearts,'liked',is_liked);
end;
$function$;

revoke all on function public.beagu_culture_cms_engage_v1(integer,text,text) from public,anon,authenticated;
grant execute on function public.beagu_culture_cms_engage_v1(integer,text,text) to service_role;

-- Single snapshot: published registry + counts + optional reader's heart.
create or replace function public.beagu_culture_cms_counts_v1(p_issues integer[],p_reader_hash text default null)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare result jsonb; found_count integer;
begin
 if p_issues is null or coalesce(cardinality(p_issues),0) not between 1 and 30
   or exists(select 1 from unnest(p_issues) i where i is null or i not between 31 and 999999)
   or (p_reader_hash is not null and p_reader_hash !~ '^[0-9a-f]{64}$')
 then raise exception 'invalid_engagement_request' using errcode='22023'; end if;
 select coalesce(jsonb_object_agg(x.key,jsonb_build_object('views',coalesce(c.views,0),'hearts',coalesce(c.hearts,0),'liked',
   case when p_reader_hash is null then false else exists(select 1 from public.beagu_culture_article_claims_v1 l
    where l.article_key=x.key and l.reader_hash=p_reader_hash and l.action='heart') end)),'{}'::jsonb),count(*)
 into result,found_count
 from (select distinct i, 'r'||case when i<1000 then pg_catalog.lpad(i::text,3,'0') else i::text end as key from unnest(p_issues) i) x
 join public.beagu_culture_reports_v1 r on r.issue=x.i and r.status='published' and r.published_at is not null
 left join public.beagu_culture_article_counts_v1 c on c.article_key=x.key;
 if found_count<>(select count(distinct i) from unnest(p_issues) i) then
   raise exception 'report_not_public' using errcode='22023'; end if;
 return result;
end;
$fn$;
revoke all on function public.beagu_culture_cms_counts_v1(integer[],text) from public,anon,authenticated;
grant execute on function public.beagu_culture_cms_counts_v1(integer[],text) to service_role;
commit;
