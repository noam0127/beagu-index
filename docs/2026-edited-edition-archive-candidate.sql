-- UNAPPLIED candidate for v1.12.09. Execute only in isolated CI fixture.
-- No operational DDL, publish, restore, cutover, trigger or legacy update.
begin;
create table beagu_private.beagu_2026_edition_archive_v1 (
 edition_sha256 text primary key check (edition_sha256 ~ '^[a-f0-9]{64}$'),
 release_name text not null check (char_length(release_name) between 1 and 100),
 matrix jsonb not null check (jsonb_typeof(matrix)='array' and jsonb_array_length(matrix) between 2 and 10001),
 manifest jsonb not null check (jsonb_typeof(manifest)='object'),
 source_spreadsheet_id text not null check (source_spreadsheet_id ~ '^[A-Za-z0-9_-]{20,128}$'),
 created_by uuid not null,
 created_at timestamptz not null default clock_timestamp()
);
alter table beagu_private.beagu_2026_edition_archive_v1 enable row level security;
revoke all on beagu_private.beagu_2026_edition_archive_v1 from public,anon,authenticated,service_role;
grant usage on schema beagu_private to service_role;
grant select,insert on beagu_private.beagu_2026_edition_archive_v1 to service_role;

-- Service-only RPC. AAL2 + current owner session rechecked; no write privileges on old tables.
create function public.beagu_2026_edition_archive_stage_v1(
 p_actor uuid,p_session uuid,p_source_id text,p_release_name text,p_matrix jsonb,p_manifest jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_sha text; v_count integer; v_created boolean;
begin
 if not exists(select 1 from public.beagu_admin_accounts where user_id=p_actor and enabled and role='owner')
  or not coalesce(public.beagu_admin_active_mfa_session(p_actor,p_session),false) then
  raise exception 'owner MFA required';
 end if;
 if p_source_id is null or p_source_id !~ '^[A-Za-z0-9_-]{20,128}$'
  or p_release_name is null or char_length(btrim(p_release_name)) not between 1 and 100
  or p_release_name ~ '[[:cntrl:]]' then raise exception 'invalid manifest';end if;
 if jsonb_typeof(p_matrix) is distinct from 'array' or jsonb_array_length(p_matrix) not between 2 and 10001
  or octet_length(p_matrix::text)>32000000 then raise exception 'invalid matrix';end if;
 if jsonb_typeof(p_manifest) is distinct from 'object' or p_manifest->>'status' is distinct from 'STRUCTURAL_PASS_PRIVATE_ONLY'
  or p_manifest->'publicationAuthorized' is distinct from 'false'::jsonb
  or jsonb_typeof(p_manifest->'schools') is distinct from 'number'
  or (p_manifest->>'schools')::numeric <> jsonb_array_length(p_matrix)-1
  or (p_manifest-array['status','schools','matched','eligible','viObs','invalid','mbti','typeConflict','unknown_option_cells','duplicate_suspect_rows','mandatory_missing_rows','schools_needing_row_or_choice_review','publicationAuthorized']) <> '{}'::jsonb
  then raise exception 'invalid manifest';end if;
 if exists(select 1 from jsonb_array_elements(p_matrix) a where jsonb_typeof(a)<>'array' or jsonb_array_length(a)<>79)
  or p_matrix->0->>0 is distinct from 'school_id' or p_matrix->0->>57 is distinct from 'Q31'
  or exists(select 1 from jsonb_array_elements(p_matrix-0) a where a->>0 is null or a->>0 !~ '^[A-Z0-9]{7}$' or coalesce(a->>57,'')<>'')
  then raise exception 'invalid row';end if;
 v_count:=jsonb_array_length(p_matrix)-1;
 if (select count(distinct a->>0) from jsonb_array_elements(p_matrix-0) a)<>v_count then raise exception 'duplicate school';end if;
 -- Server-derived identity; editing Google Sheet never mutates this immutable stored copy.
 v_sha:=encode(sha256(convert_to(p_matrix::text,'UTF8')),'hex');
 insert into beagu_private.beagu_2026_edition_archive_v1(edition_sha256,release_name,matrix,manifest,source_spreadsheet_id,created_by)
 values(v_sha,btrim(p_release_name),p_matrix,p_manifest,p_source_id,p_actor)
 on conflict(edition_sha256) do nothing;
 v_created:=found;
 return jsonb_build_object('ok',true,'edition_sha256',v_sha,'schools',v_count,'created',v_created,'publicationAuthorized',false);
end $$;
revoke all on function public.beagu_2026_edition_archive_stage_v1(uuid,uuid,text,text,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.beagu_2026_edition_archive_stage_v1(uuid,uuid,text,text,jsonb,jsonb) to service_role;

create function public.beagu_2026_edition_archive_history_v1(p_actor uuid,p_session uuid,p_limit int default 20,p_offset int default 0)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.beagu_admin_accounts where user_id=p_actor and enabled and role='owner')
  or not coalesce(public.beagu_admin_active_mfa_session(p_actor,p_session),false) then raise exception 'owner MFA required';end if;
 if p_limit is null or p_limit not between 1 and 50 or p_offset is null or p_offset not between 0 and 10000 then raise exception 'invalid page';end if;
 return jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc,a.edition_sha256) from
 (select edition_sha256,release_name,created_at,manifest->'schools' schools,manifest->'matched' matched
 from beagu_private.beagu_2026_edition_archive_v1 order by created_at desc,edition_sha256 limit p_limit offset p_offset) a),'[]'::jsonb),'publicationAuthorized',false);
end $$;
revoke all on function public.beagu_2026_edition_archive_history_v1(uuid,uuid,int,int) from public,anon,authenticated,service_role;
grant execute on function public.beagu_2026_edition_archive_history_v1(uuid,uuid,int,int) to service_role;
commit;
