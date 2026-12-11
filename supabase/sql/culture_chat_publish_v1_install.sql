-- ChatGPT CMS v1. Install only after central review and explicit production server approval.
-- Reuse the existing private board. No service keys, public write API, or school-data access.
-- Management connector runs as postgres. These functions are invoker-only, not SECURITY DEFINER.
begin;
create table if not exists public.beagu_culture_chat_receipts_v1 (
 issue integer primary key references public.beagu_culture_reports_v1(issue) on delete restrict
   check (issue between 31 and 999999),
 review_ref text not null check (review_ref ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$'),
 digest text not null check (digest ~ '^[0-9a-f]{64}$'),
 staged_revision integer not null check (staged_revision > 0),
 staged_at timestamptz not null default now(),
 published_revision integer,
 published_at timestamptz,
 check ((published_revision is null) = (published_at is null))
);
alter table public.beagu_culture_chat_receipts_v1 enable row level security;
revoke all on public.beagu_culture_chat_receipts_v1 from public, anon, authenticated, service_role;
grant select, insert, update on public.beagu_culture_chat_receipts_v1 to postgres;

create or replace function public.beagu_culture_chat_stage_v1(
 p_issue integer,p_title text,p_body text,p_source text,p_limitations text,p_review_ref text
) returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare
 d text; r public.beagu_culture_reports_v1%rowtype;
 receipt public.beagu_culture_chat_receipts_v1%rowtype;
begin
 if p_issue is null or p_issue not between 31 and 999999
 or coalesce(pg_catalog.char_length(pg_catalog.btrim(p_title)),0) not between 1 and 150
 or coalesce(pg_catalog.char_length(pg_catalog.btrim(p_body)),0) not between 1 and 30000
 or coalesce(pg_catalog.char_length(pg_catalog.btrim(p_source)),0) not between 1 and 2000
 or coalesce(pg_catalog.char_length(pg_catalog.btrim(p_limitations)),0) not between 1 and 2000
 or p_review_ref is null or p_review_ref !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$'
 then raise exception 'invalid_reviewed_content' using errcode='22023'; end if;
 -- Mechanical checks cannot replace review for identifying data, quotations and publication rights.
 d:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
   pg_catalog.jsonb_build_array(p_issue,p_title,p_body,p_source,p_limitations)::text,'UTF8')),'hex');
 perform pg_catalog.pg_advisory_xact_lock(271911,p_issue);
 select * into r from public.beagu_culture_reports_v1 where issue=p_issue for update;
 if found then
   select * into receipt from public.beagu_culture_chat_receipts_v1 where issue=p_issue;
   if not found or receipt.digest<>d or receipt.review_ref<>p_review_ref
     or r.title<>p_title or r.body<>p_body or r.source<>p_source or r.limitations<>p_limitations
     or not coalesce(((r.status='draft' and r.revision=receipt.staged_revision and receipt.published_revision is null)
       or (r.status='published' and r.revision=receipt.published_revision)),false)
   then raise exception 'report_conflict' using errcode='23505'; end if;
   return pg_catalog.jsonb_build_object('issue',p_issue,'status',r.status,'revision',r.revision,'digest',d,'reused',true);
 end if;
 insert into public.beagu_culture_reports_v1(issue,title,body,source,limitations,status,revision,published_at,updated_at)
 values(p_issue,p_title,p_body,p_source,p_limitations,'draft',1,null,now());
 insert into public.beagu_culture_chat_receipts_v1(issue,review_ref,digest,staged_revision)
 values(p_issue,p_review_ref,d,1);
 return pg_catalog.jsonb_build_object('issue',p_issue,'status','draft','revision',1,'digest',d,'reused',false);
end;
$fn$;
revoke all on function public.beagu_culture_chat_stage_v1(integer,text,text,text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.beagu_culture_chat_stage_v1(integer,text,text,text,text,text) to postgres;

create or replace function public.beagu_culture_chat_publish_v1(
 p_issue integer,p_expected_revision integer,p_expected_digest text,p_review_ref text
) returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare
 r public.beagu_culture_reports_v1%rowtype;
 receipt public.beagu_culture_chat_receipts_v1%rowtype;
 d text; stamp timestamptz;
begin
 if p_issue is null or p_issue not between 31 and 999999
 or p_expected_revision is null or p_expected_revision<1
 or p_expected_digest is null or p_expected_digest !~ '^[0-9a-f]{64}$'
 or p_review_ref is null
 then raise exception 'invalid_publish_request' using errcode='22023'; end if;
 perform pg_catalog.pg_advisory_xact_lock(271911,p_issue);
 select * into r from public.beagu_culture_reports_v1 where issue=p_issue for update;
 if not found then raise exception 'report_not_staged' using errcode='22023'; end if;
 select * into receipt from public.beagu_culture_chat_receipts_v1 where issue=p_issue for update;
 if not found then raise exception 'review_receipt_missing' using errcode='22023'; end if;
 d:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
   pg_catalog.jsonb_build_array(r.issue,r.title,r.body,r.source,r.limitations)::text,'UTF8')),'hex');
 if receipt.digest<>p_expected_digest or d<>p_expected_digest or receipt.review_ref<>p_review_ref
   or receipt.staged_revision<>p_expected_revision
 then raise exception 'review_conflict' using errcode='23505'; end if;
 if r.status='published' and r.revision=receipt.published_revision and receipt.published_at is not null then
   return pg_catalog.jsonb_build_object('issue',p_issue,'status','published','revision',r.revision,'digest',d,'published_at',r.published_at,'reused',true);
 end if;
 if r.status<>'draft' or r.revision<>p_expected_revision or receipt.published_revision is not null
 then raise exception 'report_conflict' using errcode='23505'; end if;
 stamp:=pg_catalog.clock_timestamp();
 update public.beagu_culture_reports_v1 set status='published',revision=revision+1,published_at=stamp,updated_at=stamp where issue=p_issue;
 update public.beagu_culture_chat_receipts_v1 set published_revision=r.revision+1,published_at=stamp where issue=p_issue;
 return pg_catalog.jsonb_build_object('issue',p_issue,'status','published','revision',r.revision+1,'digest',d,'published_at',stamp,'reused',false);
end;
$fn$;
revoke all on function public.beagu_culture_chat_publish_v1(integer,integer,text,text) from public, anon, authenticated, service_role;
grant execute on function public.beagu_culture_chat_publish_v1(integer,integer,text,text) to postgres;
commit;
