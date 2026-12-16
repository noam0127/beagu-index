-- Private school subscriptions. Requires the existing #855 participation verifier.
begin;
create table beagu_private.school_subscriptions_v1 (
 member_id uuid not null,
 school_id text not null references public.schools(school_id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key (member_id,school_id)
);
alter table beagu_private.school_subscriptions_v1 enable row level security;
revoke all on beagu_private.school_subscriptions_v1 from public,anon,authenticated,service_role;

create function public.beagu_school_subscription_v1(p_action text,p_token_hash text,p_school_id text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare identity jsonb; owner uuid;
begin
 if p_action is null or p_action not in ('list','add','remove') or (p_action='list' and p_school_id is not null)
    or (p_action<>'list' and (p_school_id is null or p_school_id !~ '^[A-Z0-9]{7}$')) then
  return jsonb_build_object('error','INVALID_REQUEST');
 end if;
 identity:=public.beagu_participation_auth_v2('verify',p_token_hash,null,null,false);
 if identity->>'error' is not null then return jsonb_build_object('error','AUTH_REQUIRED'); end if;
 if identity->>'authKind' is distinct from 'personal' or identity->>'level' not in ('1','2')
    or identity->>'level' is null or identity->>'memberId' is null then
  return jsonb_build_object('error','PERSONAL_LEVEL_REQUIRED');
 end if;
 owner:=(identity->>'memberId')::uuid;
 if p_action<>'list' then
  perform pg_advisory_xact_lock(hashtextextended('school-subscription-v1:'||owner::text,0));
  if p_action='remove' then
   delete from beagu_private.school_subscriptions_v1 where member_id=owner and school_id=p_school_id;
  else
   if not exists(select 1 from public.schools where school_id=p_school_id) then
    return jsonb_build_object('error','SCHOOL_NOT_FOUND');
   end if;
   if not exists(select 1 from beagu_private.school_subscriptions_v1 where member_id=owner and school_id=p_school_id) then
    if (select count(*) from beagu_private.school_subscriptions_v1 where member_id=owner)>=100 then
     return jsonb_build_object('error','SUBSCRIPTION_LIMIT');
    end if;
    insert into beagu_private.school_subscriptions_v1(member_id,school_id) values(owner,p_school_id) on conflict do nothing;
   end if;
  end if;
 end if;
 return jsonb_build_object('schools',coalesce((
   select jsonb_agg(jsonb_build_object('id',s.school_id,'name',s.school_name) order by n.created_at desc,s.school_id)
   from beagu_private.school_subscriptions_v1 n join public.schools s using(school_id)
   where n.member_id=owner
 ),'[]'::jsonb));
end $$;
revoke all on function public.beagu_school_subscription_v1(text,text,text) from public,anon,authenticated;
grant execute on function public.beagu_school_subscription_v1(text,text,text) to service_role;
commit;
