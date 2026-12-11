-- DEV-0760 REVIEW/STAGING CANDIDATE ONLY. Do not execute in production before explicit approval.
-- Separate region-level engagement, no constituent-school totals or historical backfill.
begin;
create table beagu_private.region_engagement_settings_v1 (
 singleton boolean primary key default true check(singleton),
 salt uuid not null default gen_random_uuid()
);
insert into beagu_private.region_engagement_settings_v1(singleton) values(true);
create table beagu_private.region_engagement_totals_v1 (
 region_id text primary key, likes bigint not null default 0 check(likes>=0),
 views bigint not null default 0 check(views>=0)
);
create table beagu_private.region_engagement_likes_v1 (
 region_id text not null, actor_digest text not null check(actor_digest ~ '^[a-f0-9]{64}$'),
 primary key(region_id,actor_digest)
);
create table beagu_private.region_engagement_daily_v1 (
 region_id text not null, view_day date not null, visitor_digest text not null check(visitor_digest ~ '^[a-f0-9]{64}$'),
 primary key(region_id,view_day,visitor_digest)
);
create index region_engagement_daily_actor_v1 on beagu_private.region_engagement_daily_v1(view_day,visitor_digest);
alter table beagu_private.region_engagement_settings_v1 enable row level security;
alter table beagu_private.region_engagement_totals_v1 enable row level security;
alter table beagu_private.region_engagement_likes_v1 enable row level security;
alter table beagu_private.region_engagement_daily_v1 enable row level security;
revoke all on beagu_private.region_engagement_settings_v1,beagu_private.region_engagement_totals_v1,beagu_private.region_engagement_likes_v1,beagu_private.region_engagement_daily_v1 from public,anon,authenticated;
grant select on beagu_private.region_engagement_settings_v1 to service_role;
grant select,insert,update on beagu_private.region_engagement_totals_v1 to service_role;
grant select,insert on beagu_private.region_engagement_likes_v1,beagu_private.region_engagement_daily_v1 to service_role;

create function public.beagu_region_engagement_v1(p_action text,p_ids text[],p_digest text,p_visitor uuid)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare
 v_actor uuid; v_salt text; v_actor_hash text; v_view_hash text; v_id text; v_day date;
 v_added boolean; v_allowed constant text[]:=array['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
begin
 if p_action is null or p_action not in ('state','like','view') or p_ids is null or cardinality(p_ids) not between 1 and 6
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
 if p_action='like' then
  if v_actor_hash is null then return jsonb_build_object('error','LV2_INDIVIDUAL_CODE_REQUIRED');end if;
  insert into beagu_private.region_engagement_likes_v1(region_id,actor_digest) values(v_id,v_actor_hash)
  on conflict do nothing returning true into v_added;
  if coalesce(v_added,false) then
   insert into beagu_private.region_engagement_totals_v1(region_id,likes) values(v_id,1)
   on conflict(region_id) do update set likes=beagu_private.region_engagement_totals_v1.likes+1;
  end if;
 elsif p_action='view' then
  if p_visitor is null then return jsonb_build_object('error','INVALID_VISITOR');end if;
  v_day:=(now() at time zone 'Asia/Seoul')::date;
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
 return jsonb_build_object('canLike',v_actor_hash is not null,'regions',coalesce((
 select jsonb_agg(jsonb_build_object('region_id',q.x,'likes',coalesce(t.likes,0),'views',coalesce(t.views,0),
 'liked',v_actor_hash is not null and exists(select 1 from beagu_private.region_engagement_likes_v1 l where l.region_id=q.x and l.actor_digest=v_actor_hash)))
 from unnest(p_ids) as q(x) left join beagu_private.region_engagement_totals_v1 t on t.region_id=q.x
 ),'[]'::jsonb));
end;
$fn$;
revoke all on function public.beagu_region_engagement_v1(text,text[],text,uuid) from public,anon,authenticated;
grant execute on function public.beagu_region_engagement_v1(text,text[],text,uuid) to service_role;
commit;
