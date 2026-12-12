-- Review-only candidate. NEVER install on production before privacy review and explicit approval.
-- Personal exploration is self-reported, not proof for rewards, levels or rankings.
begin;
create schema beagu_title_private;
revoke all on schema beagu_title_private from public,anon,authenticated;
grant usage on schema beagu_title_private to service_role;
create table beagu_title_private.consent_v1(
 subject text primary key check(subject ~ '^[a-f0-9]{64}$'),
 epoch uuid not null default gen_random_uuid(),
 active boolean not null,
 policy_version text not null check(policy_version='title-sync-v1')
);
create table beagu_title_private.discovery_v1(
 subject text not null references beagu_title_private.consent_v1(subject) on delete cascade,
 season integer not null check(season between 2023 and 9999),
 kind text not null check(kind in ('school','office','province','national')),
 target text not null check(length(target) between 1 and 160),
 primary key(subject,season,kind,target)
);
create table beagu_title_private.visit_day_v1(
 subject text not null references beagu_title_private.consent_v1(subject) on delete cascade,
 visit_day date not null,
 primary key(subject,visit_day)
);
alter table beagu_title_private.consent_v1 enable row level security;
alter table beagu_title_private.discovery_v1 enable row level security;
alter table beagu_title_private.visit_day_v1 enable row level security;
revoke all on all tables in schema beagu_title_private from public,anon,authenticated,service_role;
grant select,insert,update on beagu_title_private.consent_v1 to service_role;
grant select,insert,delete on beagu_title_private.discovery_v1,beagu_title_private.visit_day_v1 to service_role;

create function public.beagu_title_activity_state_v1(p_subject text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c beagu_title_private.consent_v1%rowtype; d date:=timezone('Asia/Seoul',statement_timestamp())::date;
 y integer:=extract(year from d)::integer-case when extract(month from d)<10 then 1 else 0 end;
 lifetime jsonb; current_season jsonb; visits integer; streak integer;
begin
 if p_subject is null or p_subject !~ '^[a-f0-9]{64}$' then return jsonb_build_object('error','INVALID_SUBJECT'); end if;
 select * into c from beagu_title_private.consent_v1 where subject=p_subject for share;
 if not found then return jsonb_build_object('active',false,'epoch',null,'policy','title-sync-v1'); end if;
 if not c.active then return jsonb_build_object('active',false,'epoch',c.epoch,'policy',c.policy_version); end if;
 select jsonb_object_agg(k,n),jsonb_object_agg(k,s) into lifetime,current_season from (
   select k,count(distinct target)::integer as n,count(distinct target) filter(where a.season=y)::integer as s
   from unnest(array['school','office','province','national']) as kinds(k)
   left join beagu_title_private.discovery_v1 a on a.subject=p_subject and a.kind=k group by k
 ) q;
 select count(*)::integer into visits from beagu_title_private.visit_day_v1 where subject=p_subject;
 select count(*)::integer into streak from (
   select visit_day,row_number() over(order by visit_day desc) as rn,
   max(visit_day) over() as latest from beagu_title_private.visit_day_v1 where subject=p_subject
 ) q where latest in (d,d-1) and visit_day=latest-(rn-1)::integer;
 return jsonb_build_object('active',true,'epoch',c.epoch,'policy',c.policy_version,'season',y,'lifetime',lifetime,'current',current_season,'visitDays',visits,'streak',streak);
end $$;

create function public.beagu_title_activity_consent_v1(p_subject text,p_expected_epoch uuid,p_active boolean,p_policy text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c beagu_title_private.consent_v1%rowtype; fresh uuid;
begin
 if p_subject is null or p_subject !~ '^[a-f0-9]{64}$' or p_active is null or p_policy is distinct from 'title-sync-v1' then
  return jsonb_build_object('error','INVALID_CONSENT');
 end if;
 select * into c from beagu_title_private.consent_v1 where subject=p_subject for update;
 if not found then
  if p_expected_epoch is not null then return jsonb_build_object('error','STALE_CONSENT'); end if;
  if not p_active then return public.beagu_title_activity_state_v1(p_subject); end if;
  insert into beagu_title_private.consent_v1(subject,active,policy_version) values(p_subject,true,p_policy)
    on conflict(subject) do nothing returning epoch into fresh;
  if not found then return jsonb_build_object('error','STALE_CONSENT'); end if;
 elsif p_expected_epoch is distinct from c.epoch then
  return jsonb_build_object('error','STALE_CONSENT');
 elsif c.active is distinct from p_active then
  if not p_active then
   delete from beagu_title_private.discovery_v1 where subject=p_subject;
   delete from beagu_title_private.visit_day_v1 where subject=p_subject;
  end if;
  update beagu_title_private.consent_v1 set active=p_active,epoch=gen_random_uuid() where subject=p_subject;
 end if;
 return public.beagu_title_activity_state_v1(p_subject);
end $$;

create function public.beagu_title_activity_sync_v1(p_subject text,p_epoch uuid,p_targets jsonb,p_visit boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c beagu_title_private.consent_v1%rowtype; e jsonb; k text; t text; r text; o text; valid boolean;
 d date:=timezone('Asia/Seoul',statement_timestamp())::date;
 y integer:=extract(year from d)::integer-case when extract(month from d)<10 then 1 else 0 end;
begin
 if p_subject is null or p_subject !~ '^[a-f0-9]{64}$' or p_epoch is null or p_visit is null
   or jsonb_typeof(p_targets) is distinct from 'array' then return jsonb_build_object('error','INVALID_REQUEST'); end if;
 if jsonb_array_length(p_targets)>64 then return jsonb_build_object('error','INVALID_REQUEST'); end if;
 select * into c from beagu_title_private.consent_v1 where subject=p_subject for update;
 if not found or not c.active then return jsonb_build_object('error','CONSENT_REQUIRED'); end if;
 if c.epoch is distinct from p_epoch then return jsonb_build_object('error','STALE_CONSENT'); end if;
 -- Validate every target before doing any writes. No client-provided day, season, actor, score, like or survey.
 for e in select value from jsonb_array_elements(p_targets) loop
  if jsonb_typeof(e) is distinct from 'object' or jsonb_typeof(e->'kind') is distinct from 'string'
     or jsonb_typeof(e->'target') is distinct from 'string' or e-'kind'-'target' <> '{}'::jsonb then
   return jsonb_build_object('error','INVALID_TARGET'); end if;
  k:=e->>'kind';t:=e->>'target';valid:=false;
  if length(t) between 1 and 160 then
   if k='school' and t ~ '^[A-Z0-9]{7}$' then
    select exists(select 1 from public.schools s where s.school_id=t and s.status='운영') into valid;
   elsif k='national' then valid:=t='national';
   elsif k in ('province','office') and length(t)-length(replace(t,chr(31),''))=1 then
    r:=split_part(t,chr(31),1);o:=split_part(t,chr(31),2);
    if r in ('서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주','재외한국학교') then
     if k='province' and o='' then
      select exists(select 1 from public.schools s where s.sido_standard=r and s.status='운영') into valid;
     elsif k='office' and length(o) between 1 and 120 and o !~ '[[:cntrl:]]' and right(o,5)='교육지원청' then
      select exists(select 1 from public.schools s where s.sido_standard=r and s.status='운영'
       and (case when s.support_office in ('창원교육지원청(마산센터)','창원교육지원청(진해센터)') then '창원교육지원청' else s.support_office end)=o) into valid;
     end if;
    end if;
   end if;
  end if;
  if not valid then return jsonb_build_object('error','INVALID_TARGET'); end if;
 end loop;
 insert into beagu_title_private.discovery_v1(subject,season,kind,target)
  select p_subject,y,item.value->>'kind',item.value->>'target' from jsonb_array_elements(p_targets) as item(value)
  on conflict do nothing;
 if p_visit then insert into beagu_title_private.visit_day_v1(subject,visit_day) values(p_subject,d) on conflict do nothing; end if;
 return public.beagu_title_activity_state_v1(p_subject);
end $$;

revoke all on function public.beagu_title_activity_state_v1(text),public.beagu_title_activity_consent_v1(text,uuid,boolean,text),public.beagu_title_activity_sync_v1(text,uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.beagu_title_activity_state_v1(text),public.beagu_title_activity_consent_v1(text,uuid,boolean,text),public.beagu_title_activity_sync_v1(text,uuid,jsonb,boolean) to service_role;
commit;
