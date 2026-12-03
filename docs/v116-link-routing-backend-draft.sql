-- PROPOSAL ONLY. DO NOT APPLY TO PRODUCTION WITHOUT SEPARATE APPROVAL.
-- Append-only revision history. No direct access for browser roles.
begin;
create table public.beagu_link_policy_revisions_v1 (
 revision bigint primary key check (revision > 0),
 config jsonb not null check (jsonb_typeof(config)='object'),
 changed_at timestamptz not null default now(),
 actor_user_id uuid,
 restored_from bigint references public.beagu_link_policy_revisions_v1(revision)
);
alter table public.beagu_link_policy_revisions_v1 enable row level security;
revoke all on public.beagu_link_policy_revisions_v1 from public, anon, authenticated, service_role;
grant select,insert on public.beagu_link_policy_revisions_v1 to service_role;
insert into public.beagu_link_policy_revisions_v1(revision,config) values
 (1,'{"schema":1,"mode":"survey-open","surveyUrl":"https://forms.gle/TPyCakK6Sj2zchRy7","routes":{"home":"home","survey":"survey","game":"game","game-end":"survey","archive":"home","legacy":"home"}}');
create function public.beagu_link_policy_append_v1(p_expected bigint,p_config jsonb,p_actor uuid,p_restore bigint default null)
returns bigint language plpgsql security invoker set search_path=pg_catalog,public as $$
declare latest bigint; next_config jsonb; k text;
begin
 perform pg_advisory_xact_lock(11600001);
 select max(revision) into latest from public.beagu_link_policy_revisions_v1;
 if latest is distinct from p_expected then return null; end if;
 if p_actor is null then raise exception 'actor required'; end if;
 if p_restore is not null then
  if p_restore>=latest then raise exception 'invalid restore'; end if;
  select config into next_config from public.beagu_link_policy_revisions_v1 where revision=p_restore;
 else next_config:=p_config; end if;
 if next_config is null or jsonb_typeof(next_config) is distinct from 'object' or next_config->'schema' is distinct from '1'::jsonb
  or coalesce(next_config->>'mode','') not in ('individual','survey-open','home','survey-closed')
  or length(coalesce(next_config->>'surveyUrl',''))>256
  or coalesce(next_config->>'surveyUrl','') ~ '[[:space:]]'
  or coalesce(next_config->>'surveyUrl','') !~ '^https://(forms[.]gle/[A-Za-z0-9_-]+|docs[.]google[.]com/forms/d/e/[A-Za-z0-9_-]+/viewform)$'
  or jsonb_typeof(next_config->'routes') is distinct from 'object'
  or (select count(*) from jsonb_object_keys(next_config))<>4
  then raise exception 'invalid policy'; end if;
 if (select count(*) from jsonb_object_keys(next_config->'routes'))<>6 then raise exception 'invalid routes'; end if;
 foreach k in array array['home','survey','game','game-end','archive','legacy'] loop
  if coalesce(next_config->'routes'->>k,'') not in ('home','survey','game') then raise exception 'invalid route'; end if;
 end loop;
 if next_config->'routes'->>'home' is distinct from 'home' or next_config->'routes'->>'game' is distinct from 'game' then raise exception 'fixed route'; end if;
 insert into public.beagu_link_policy_revisions_v1(revision,config,actor_user_id,restored_from)
 values(latest+1,next_config,p_actor,p_restore);
 return latest+1;
end; $$;
revoke all on function public.beagu_link_policy_append_v1(bigint,jsonb,uuid,bigint) from public, anon, authenticated, service_role;
grant execute on function public.beagu_link_policy_append_v1(bigint,jsonb,uuid,bigint) to service_role;
commit;
