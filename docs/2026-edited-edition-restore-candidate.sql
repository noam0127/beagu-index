-- UNAPPLIED candidate; run only after archive candidate in disposable fixture.
-- Selected edition is private. No change to operational publication or legacy tables.
begin;
create table beagu_private.beagu_2026_edition_selection_v1(
 singleton boolean primary key default true check(singleton),
 edition_sha256 text not null references beagu_private.beagu_2026_edition_archive_v1(edition_sha256),
 revision bigint not null check(revision>0),
 selected_by uuid not null,
 selected_at timestamptz not null default clock_timestamp()
);
create table beagu_private.beagu_2026_edition_selection_log_v1(
 revision bigint primary key check(revision>0),
 previous_sha256 text references beagu_private.beagu_2026_edition_archive_v1(edition_sha256),
 edition_sha256 text not null references beagu_private.beagu_2026_edition_archive_v1(edition_sha256),
 actor uuid not null,
 changed_at timestamptz not null default clock_timestamp()
);
alter table beagu_private.beagu_2026_edition_selection_v1 enable row level security;
alter table beagu_private.beagu_2026_edition_selection_log_v1 enable row level security;
revoke all on beagu_private.beagu_2026_edition_selection_v1,beagu_private.beagu_2026_edition_selection_log_v1 from public,anon,authenticated,service_role;
grant select,insert,update on beagu_private.beagu_2026_edition_selection_v1 to service_role;
grant select,insert on beagu_private.beagu_2026_edition_selection_log_v1 to service_role;

create function public.beagu_2026_edition_select_private_v1(p_actor uuid,p_session uuid,p_edition text,p_expected_revision bigint)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare old_sha text; old_rev bigint; new_rev bigint;
begin
 if not exists(select 1 from public.beagu_admin_accounts where user_id=p_actor and enabled and role='owner')
 or not coalesce(public.beagu_admin_active_mfa_session(p_actor,p_session),false) then raise exception 'owner MFA required';end if;
 if p_edition is null or p_edition !~ '^[a-f0-9]{64}$' or p_expected_revision is null or p_expected_revision<0 then raise exception 'invalid selection';end if;
 perform pg_advisory_xact_lock(2026,1209);
 select edition_sha256,revision into old_sha,old_rev from beagu_private.beagu_2026_edition_selection_v1 where singleton;
 old_rev:=coalesce(old_rev,0);
 if old_rev<>p_expected_revision then raise exception 'stale selection';end if;
 if not exists(select 1 from beagu_private.beagu_2026_edition_archive_v1 where edition_sha256=p_edition and manifest->'publicationAuthorized'='false'::jsonb) then raise exception 'unknown edition';end if;
 if old_sha=p_edition then return jsonb_build_object('ok',true,'edition_sha256',old_sha,'revision',old_rev,'changed',false,'publicationAuthorized',false);end if;
 new_rev:=old_rev+1;
 insert into beagu_private.beagu_2026_edition_selection_v1(singleton,edition_sha256,revision,selected_by)
 values(true,p_edition,new_rev,p_actor)
 on conflict(singleton) do update set edition_sha256=excluded.edition_sha256,revision=excluded.revision,selected_by=excluded.selected_by,selected_at=clock_timestamp();
 insert into beagu_private.beagu_2026_edition_selection_log_v1(revision,previous_sha256,edition_sha256,actor)
 values(new_rev,old_sha,p_edition,p_actor);
 return jsonb_build_object('ok',true,'edition_sha256',p_edition,'revision',new_rev,'changed',true,'publicationAuthorized',false);
end $$;
revoke all on function public.beagu_2026_edition_select_private_v1(uuid,uuid,text,bigint) from public,anon,authenticated,service_role;
grant execute on function public.beagu_2026_edition_select_private_v1(uuid,uuid,text,bigint) to service_role;

create function public.beagu_2026_edition_selection_status_v1(p_actor uuid,p_session uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.beagu_admin_accounts where user_id=p_actor and enabled and role='owner')
 or not coalesce(public.beagu_admin_active_mfa_session(p_actor,p_session),false) then raise exception 'owner MFA required';end if;
 return jsonb_build_object('edition_sha256',(select edition_sha256 from beagu_private.beagu_2026_edition_selection_v1 where singleton),
 'revision',coalesce((select revision from beagu_private.beagu_2026_edition_selection_v1 where singleton),0),'publicationAuthorized',false);
end $$;
revoke all on function public.beagu_2026_edition_selection_status_v1(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.beagu_2026_edition_selection_status_v1(uuid,uuid) to service_role;
commit;
