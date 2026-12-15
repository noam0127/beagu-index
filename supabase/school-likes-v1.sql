-- Code-only candidate. Apply only through separately approved operational release.
begin;
create table if not exists public.beagu_school_likes_v1 (
 school_id text not null references public.schools(school_id) on delete restrict,
 visitor_id uuid not null,
 created_at timestamptz not null default now(),
 primary key(school_id,visitor_id)
);
-- Preserve each existing row on the KST day of its original creation.
-- The sort and national-rank readers keep counting the same table.
alter table public.beagu_school_likes_v1 add column if not exists like_day date
 generated always as ((created_at at time zone 'Asia/Seoul')::date) stored;
do $key$
begin
 if exists (select 1 from pg_constraint where conrelid='public.beagu_school_likes_v1'::regclass
    and conname='beagu_school_likes_v1_pkey' and cardinality(conkey)=2) then
  alter table public.beagu_school_likes_v1 drop constraint beagu_school_likes_v1_pkey,
   add primary key(school_id,visitor_id,like_day);
 end if;
end $key$;
alter table public.beagu_level_sessions add column if not exists like_actor_id uuid;
alter table public.beagu_school_likes_v1 enable row level security;
revoke all on public.beagu_school_likes_v1 from public,anon,authenticated;
grant select,insert,delete on public.beagu_school_likes_v1 to service_role;

-- Login-only lookup. Reuse the existing issuance check and the same opaque
-- visitor as earned Lv2/Lv3. Never populate the privileged session identity.
create or replace function public.beagu_school_like_issued_actor_v1(p_code text)
returns uuid language plpgsql stable security definer set search_path='' as $fn$
begin
 if public.beagu_issued_challenge_code_level_v1(p_code) is distinct from 1 then return null; end if;
 return (select c.visitor_id from beagu_private.challenge_identity_codes c
         where c.identity_code=p_code and c.campaign='2026' limit 1);
end $fn$;
revoke execute on function public.beagu_school_like_issued_actor_v1(text) from public,anon,authenticated;
grant execute on function public.beagu_school_like_issued_actor_v1(text) to service_role;

create or replace function public.beagu_school_like_actor_v1(p_digest text)
returns uuid language sql stable security invoker set search_path='' as $$
 select case
  when s.identity_visitor_id is null then s.like_actor_id
  when s.identity_campaign='2026' and s.access_level=1 then s.identity_visitor_id
  when s.identity_campaign='2026' and s.access_level in (2,3)
   and public.beagu_has_earned_challenge_visitor(s.identity_visitor_id) is true then s.identity_visitor_id
 end
 from public.beagu_level_sessions s
 where p_digest ~ '^[a-f0-9]{64}$' and s.token_sha256=p_digest and s.expires_at>now()
 and s.access_level in (1,2,3) limit 1;
$$;
create or replace function public.beagu_school_like_state_v1(p_school_ids text[],p_digest text)
returns jsonb language sql stable security invoker set search_path='' as $$
 with actor as (select public.beagu_school_like_actor_v1(p_digest) as id),
 totals as (
 select s.school_id,count(l.visitor_id) as likes,coalesce(bool_or(l.visitor_id=a.id and l.like_day=(now() at time zone 'Asia/Seoul')::date),false) as liked
 from public.schools s cross join actor a left join public.beagu_school_likes_v1 l on l.school_id=s.school_id
 where s.status='운영' and s.school_id=any(p_school_ids) and cardinality(p_school_ids) between 1 and 20
 group by s.school_id
 )
 select jsonb_build_object('day',(now() at time zone 'Asia/Seoul')::date,'canLike',(select id is not null from actor),'schools',coalesce((select jsonb_agg(to_jsonb(t)) from totals t),'[]'::jsonb));
$$;
-- Desired state is idempotent. The caller cannot select a past day or
-- supply an actor. A late retry from before midnight must reconfirm first.
create or replace function public.beagu_school_like_set_v1(p_school_id text,p_digest text,p_liked boolean,p_day text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare actor uuid; today date:=(now() at time zone 'Asia/Seoul')::date;
begin
 actor:=public.beagu_school_like_actor_v1(p_digest);
 if actor is null then return jsonb_build_object('error','LV1_REQUIRED'); end if;
 if p_liked is null or p_day is distinct from to_char(today,'YYYY-MM-DD') then return jsonb_build_object('error','REFRESH_DAY'); end if;
 if p_school_id is null or p_school_id !~ '^[A-Z0-9]{7}$' or not exists(select 1 from public.schools s where s.school_id=p_school_id and s.status='운영') then return jsonb_build_object('error','INVALID_SCHOOL'); end if;
 perform pg_advisory_xact_lock(hashtextextended(p_school_id||actor::text,0));
 if p_liked then
  insert into public.beagu_school_likes_v1(school_id,visitor_id) values(p_school_id,actor)
   on conflict(school_id,visitor_id,like_day) do nothing;
 else
  delete from public.beagu_school_likes_v1 where school_id=p_school_id and visitor_id=actor and like_day=today;
 end if;
 return public.beagu_school_like_state_v1(array[p_school_id],p_digest);
end;
$$;
revoke execute on function public.beagu_school_like_set_v1(text,text,boolean,text) from public,anon,authenticated;
grant execute on function public.beagu_school_like_set_v1(text,text,boolean,text) to service_role;
-- Previously cached clients may request add. They never toggle an existing vote.
create or replace function public.beagu_school_like_add_v1(p_school_id text,p_digest text)
returns jsonb language sql security invoker set search_path='' as $$
 select public.beagu_school_like_set_v1(p_school_id,p_digest,true,to_char(now() at time zone 'Asia/Seoul','YYYY-MM-DD'));
$$;
create or replace function public.beagu_school_like_search_v1(p_keyword text,p_region text,p_office text,p_direction text,p_page integer)
returns jsonb language sql stable security invoker set search_path='' as $$
 with matched as materialized (
 select s.school_id,s.school_name,s.sido,s.sido_standard,s.support_office,s.address,s.establishment,s.status
 from public.schools s
 where s.status='운영' and (p_keyword<>'' or p_region<>'') and (p_keyword='' or strpos(lower(s.school_name),lower(p_keyword))>0)
 and (p_region='' or s.sido_standard=p_region) and (p_office='' or s.support_office=p_office)
 and p_direction in ('asc','desc') and p_page between 0 and 500
 ), ranked as (
 select m.*,count(l.visitor_id) as like_count from matched m
 left join public.beagu_school_likes_v1 l on l.school_id=m.school_id
 group by m.school_id,m.school_name,m.sido,m.sido_standard,m.support_office,m.address,m.establishment,m.status
 ), page as (
 select r.* from ranked r order by case when p_direction='desc' then -r.like_count else r.like_count end,r.school_name,r.school_id
 limit 20 offset (greatest(0,least(500,p_page))*20)
 )
 select jsonb_build_object('schools',coalesce((select jsonb_agg(to_jsonb(p) order by case when p_direction='desc' then -p.like_count else p.like_count end,p.school_name,p.school_id) from page p),'[]'::jsonb),'total',(select count(*) from matched));
$$;
revoke execute on function public.beagu_school_like_actor_v1(text),public.beagu_school_like_state_v1(text[],text),public.beagu_school_like_add_v1(text,text),public.beagu_school_like_search_v1(text,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.beagu_school_like_actor_v1(text),public.beagu_school_like_state_v1(text[],text),public.beagu_school_like_add_v1(text,text),public.beagu_school_like_search_v1(text,text,text,text,integer) to service_role;
-- Region cards keep independent totals. Legacy region rows have no date.
-- Preserve them as historical, outside the cancellable daily partition.
do $regions$
declare source_hash text;
begin
 if to_regclass('beagu_private.region_engagement_likes_v1') is null then return;end if;
 select md5(prosrc) into source_hash from pg_proc where oid='public.beagu_region_engagement_v1(text,text[],text,uuid)'::regprocedure;
 if source_hash not in ('a23ada5257bd1cbf20af20e62c420417','42d1332b3cd188f1058acb628d130b23') then
  raise exception 'Region engagement baseline changed';
 end if;
 if not exists(select 1 from pg_attribute where attrelid='beagu_private.region_engagement_likes_v1'::regclass and attname='like_day' and not attisdropped) then
  alter table beagu_private.region_engagement_likes_v1 add column like_day date not null default '-infinity'::date;
  alter table beagu_private.region_engagement_likes_v1 drop constraint region_engagement_likes_v1_pkey,
   add primary key(region_id,actor_digest,like_day),alter column like_day drop default;
 end if;
 grant delete on beagu_private.region_engagement_likes_v1 to service_role;
 execute $sql$
 create or replace function public.beagu_region_engagement_v1(p_action text,p_ids text[],p_digest text,p_visitor uuid)
 returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare
 v_actor uuid; v_salt text; v_actor_hash text; v_view_hash text; v_id text; v_day date;
 v_added boolean; v_allowed constant text[]:=array['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
begin
 if p_action is null or p_action not in ('state','like','unlike','view') or p_ids is null or cardinality(p_ids) not between 1 and 6
 or (p_action<>'state' and cardinality(p_ids)<>1)
 or (select count(distinct x) from unnest(p_ids) as q(x))<>cardinality(p_ids) then
  return jsonb_build_object('error','INVALID_REGIONS');
 end if;
 -- Exact match against existing public office directory and fixed province codes.
 if exists(select 1 from unnest(p_ids) as q(x) where length(x)>150 or not (
  x='national' or x=any(array(select p||chr(31) from unnest(v_allowed) as t(p))) or
  exists(select 1 from public.beagu_lv1_office_directory d where d.sido_standard=any(v_allowed)
   and (case when d.support_office in ('창원교육지원청(마산센터)','창원교육지원청(진해센터)') then '창원교육지원청' else d.support_office end) like '%교육지원청'
   and x=d.sido_standard||chr(31)||(case when d.support_office in ('창원교육지원청(마산센터)','창원교육지원청(진해센터)') then '창원교육지원청' else d.support_office end))
 )) then return jsonb_build_object('error','INVALID_REGIONS');end if;
 select salt::text into strict v_salt from beagu_private.region_engagement_settings_v1 where singleton;
 v_actor:=public.beagu_school_like_actor_v1(p_digest);
 if v_actor is not null then
  v_actor_hash:=encode(extensions.digest(v_actor::text||':'||v_salt||':region-like-v1','sha256'),'hex');
 end if;
 v_id:=p_ids[1];
 v_day:=(now() at time zone 'Asia/Seoul')::date;
 if p_action in ('like','unlike') then
  if v_actor_hash is null then return jsonb_build_object('error','LV1_REQUIRED');end if;
  perform pg_advisory_xact_lock(hashtextextended(v_id||v_actor_hash,1));
  if p_action='like' then
   insert into beagu_private.region_engagement_likes_v1(region_id,actor_digest,like_day)
    values(v_id,v_actor_hash,v_day) on conflict do nothing;
   if found then
    insert into beagu_private.region_engagement_totals_v1(region_id,likes) values(v_id,1)
     on conflict(region_id) do update set likes=beagu_private.region_engagement_totals_v1.likes+1;
   end if;
  else
   delete from beagu_private.region_engagement_likes_v1 where region_id=v_id and actor_digest=v_actor_hash and like_day=v_day;
   if found then
    update beagu_private.region_engagement_totals_v1 set likes=likes-1 where region_id=v_id;
   end if;
  end if;
 elsif p_action='view' then
  if p_visitor is null then return jsonb_build_object('error','INVALID_VISITOR');end if;
  v_view_hash:=encode(extensions.digest(p_visitor::text||':'||v_salt||':'||v_day::text||':region-view-v1','sha256'),'hex');
  -- Serialize one daily visitor's writes. Each target counts once, max 40 targets/day.
  perform pg_advisory_xact_lock(hashtextextended(v_view_hash,0));
  if (select count(*) from beagu_private.region_engagement_daily_v1 where view_day=v_day and visitor_digest=v_view_hash)<40 then
   insert into beagu_private.region_engagement_daily_v1(region_id,view_day,visitor_digest) values(v_id,v_day,v_view_hash)
   on conflict do nothing returning true into v_added;
   if coalesce(v_added,false) then
    insert into beagu_private.region_engagement_totals_v1(region_id,views) values(v_id,1)
    on conflict(region_id) do update set views=beagu_private.region_engagement_totals_v1.views+1;
   end if;
  end if;
 end if;
 return jsonb_build_object('day',v_day,'canLike',v_actor_hash is not null,'regions',coalesce((
 select jsonb_agg(jsonb_build_object('region_id',q.x,'likes',coalesce(t.likes,0),'views',coalesce(t.views,0),
 'liked',v_actor_hash is not null and exists(select 1 from beagu_private.region_engagement_likes_v1 l where l.region_id=q.x and l.actor_digest=v_actor_hash and l.like_day=v_day)))
 from unnest(p_ids) as q(x) left join beagu_private.region_engagement_totals_v1 t on t.region_id=q.x
 ),'[]'::jsonb));
end;
$fn$;
 $sql$;
end $regions$;
create or replace function public.beagu_region_heart_set_v1(p_id text,p_digest text,p_liked boolean,p_day text)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
begin
 if p_liked is null or p_day is distinct from to_char(now() at time zone 'Asia/Seoul','YYYY-MM-DD') then
  return jsonb_build_object('error','REFRESH_DAY');
 end if;
 return public.beagu_region_engagement_v1(case when p_liked then 'like' else 'unlike' end,array[p_id],p_digest,null);
end $fn$;
revoke execute on function public.beagu_region_heart_set_v1(text,text,boolean,text) from public,anon,authenticated;
grant execute on function public.beagu_region_heart_set_v1(text,text,boolean,text) to service_role;
commit;
