-- APPROVAL REQUIRED. Review-only SQL, not an automatic migration.
-- No changes to any existing table, policy, survey or level function.
begin;
create table public.beagu_culture_reports_v1 (
 issue integer primary key check (issue between 1 and 999999),
 title text not null check (char_length(title) between 1 and 150),
 body text not null check (char_length(body) between 1 and 30000),
 source text not null check (char_length(source) between 1 and 2000),
 limitations text not null check (char_length(limitations) between 1 and 2000),
 status text not null default 'draft' check (status in ('draft','published','deleted')),
 revision integer not null default 1 check (revision > 0),
 published_at timestamptz,
 updated_at timestamptz not null default now(),
 check (status <> 'published' or published_at is not null)
);
create table public.beagu_culture_questions_v1 (
 id uuid primary key default gen_random_uuid(),
 raw_question text check (char_length(raw_question) between 10 and 1000),
 public_question text check (char_length(public_question) between 1 and 500),
 answer text check (char_length(answer) between 1 and 5000),
 status text not null default 'pending' check (status in ('pending','published','rejected')),
 revision integer not null default 1 check (revision > 0),
 created_at timestamptz not null default now(),
 published_at timestamptz,
 updated_at timestamptz not null default now(),
 check ((status='pending' and raw_question is not null and public_question is null and answer is null and published_at is null)
 or (status='published' and raw_question is null and public_question is not null and answer is not null and published_at is not null)
 or (status='rejected' and raw_question is null and public_question is null and answer is null and published_at is null))
);
alter table public.beagu_culture_reports_v1 enable row level security;
alter table public.beagu_culture_questions_v1 enable row level security;
revoke all on public.beagu_culture_reports_v1, public.beagu_culture_questions_v1 from public, anon, authenticated;
grant select,insert,update on public.beagu_culture_reports_v1, public.beagu_culture_questions_v1 to service_role;
create index beagu_culture_questions_created_v1 on public.beagu_culture_questions_v1(created_at);
create index beagu_culture_questions_status_v1 on public.beagu_culture_questions_v1(status,created_at);
-- Global atomic admission limit; no IP, device or account identifier is stored.
-- Use only service_role through the edge handler. No SECURITY DEFINER.
create function public.beagu_culture_submit_question_v1(p_question text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
 if p_question is null or char_length(btrim(p_question)) not between 10 and 1000 then return false; end if;
 perform pg_catalog.pg_advisory_xact_lock(11406001);
 if (select count(*) from public.beagu_culture_questions_v1 where created_at >= now()-interval '1 hour') >= 20
 or (select count(*) from public.beagu_culture_questions_v1 where status='pending') >= 200 then return false; end if;
 insert into public.beagu_culture_questions_v1(raw_question) values (btrim(p_question));
 return true;
end;
$$;
revoke all on function public.beagu_culture_submit_question_v1(text) from public, anon, authenticated;
grant execute on function public.beagu_culture_submit_question_v1(text) to service_role;
commit;
