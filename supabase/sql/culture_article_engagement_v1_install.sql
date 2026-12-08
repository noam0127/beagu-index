-- DEV-0604: 교직문화 리포트 조회·공감 집계.
-- 설치는 중앙 릴리스 컨트롤러의 승인된 데이터 변경 절차에서만 수행한다.
-- 공개 API에 테이블을 직접 노출하지 않고 별도 Edge Function의 service_role에서만 호출한다.
create table if not exists public.beagu_culture_article_counts_v1 (
 article_key text primary key check (article_key ~ '^(r[0-9]{3}|ext-[a-z0-9-]{3,50})$'),
 views bigint not null default 0 check (views >= 0),
 hearts bigint not null default 0 check (hearts >= 0),
 updated_at timestamptz not null default now()
);
create table if not exists public.beagu_culture_article_claims_v1 (
 article_key text not null references public.beagu_culture_article_counts_v1(article_key) on delete cascade,
 reader_hash text not null check (reader_hash ~ '^[0-9a-f]{64}$'),
 action text not null check (action in ('view','heart')),
 last_at timestamptz not null default now(),
 primary key (article_key,reader_hash,action)
);
create index if not exists beagu_culture_article_claims_reader_v1
 on public.beagu_culture_article_claims_v1 (reader_hash,action);
alter table public.beagu_culture_article_counts_v1 enable row level security;
alter table public.beagu_culture_article_claims_v1 enable row level security;
revoke all on public.beagu_culture_article_counts_v1 from public, anon, authenticated;
revoke all on public.beagu_culture_article_claims_v1 from public, anon, authenticated;
grant select, insert, update, delete on public.beagu_culture_article_counts_v1 to service_role;
grant select, insert, update, delete on public.beagu_culture_article_claims_v1 to service_role;

create or replace function public.beagu_culture_article_engage_v1(
 p_key text,
 p_reader_hash text,
 p_action text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
 affected integer := 0;
 current_views bigint := 0;
 current_hearts bigint := 0;
 is_liked boolean := false;
begin
 if p_key is null or not (p_key ~ '^r0(0[1-9]|[12][0-9]|30)
   or p_reader_hash is null or p_reader_hash !~ '^[0-9a-f]{64}$'
   or p_action is null or p_action not in ('view','heart','unheart') then
  raise exception 'invalid_engagement_request' using errcode='22023';
 end if;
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
revoke all on function public.beagu_culture_article_engage_v1(text,text,text) from public, anon, authenticated;
grant execute on function public.beagu_culture_article_engage_v1(text,text,text) to service_role;
 or p_key in (
   'ext-kedi-ai-2026','ext-oecd-talis','ext-oecd-policy-korea',
   'ext-kci-culture-2022','ext-kci-leadership-2022','ext-kci-generation-2024',
   'ext-teacher-retention-meta','ext-intention-actual-turnover','ext-school-climate-2026'
 ))
   or p_reader_hash is null or p_reader_hash !~ '^[0-9a-f]{64}$'
   or p_action is null or p_action not in ('view','heart','unheart') then
  raise exception 'invalid_engagement_request' using errcode='22023';
 end if;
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
revoke all on function public.beagu_culture_article_engage_v1(text,text,text) from public, anon, authenticated;
grant execute on function public.beagu_culture_article_engage_v1(text,text,text) to service_role;
