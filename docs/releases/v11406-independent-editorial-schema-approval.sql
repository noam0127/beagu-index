-- Separate approval required. New object only; no legacy board/table changes.
begin;
create table public.beagu_editorial_publications_v1 (
 slug text not null check (slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
 audience text not null check (audience in ('human','agent')),
 category text not null check (category in ('report','qa','history','analysis2026','research','column')),
 title text not null check (char_length(btrim(title)) between 1 and 150),
 body text not null check (char_length(btrim(body)) between 1 and 30000),
 source text not null check (char_length(btrim(source)) between 1 and 2000),
 limitations text not null check (char_length(btrim(limitations)) between 1 and 2000),
 status text not null default 'draft' check (status in ('draft','published','deleted')),
 revision integer not null default 1 check (revision > 0),
 published_at timestamptz,
 updated_at timestamptz not null default now(),
 primary key(slug,audience),
 check(status <> 'published' or published_at is not null)
);
alter table public.beagu_editorial_publications_v1 enable row level security;
revoke all on public.beagu_editorial_publications_v1 from public, anon, authenticated;
grant select,insert,update on public.beagu_editorial_publications_v1 to service_role;
create index beagu_editorial_public_list_v1 on public.beagu_editorial_publications_v1(audience,category,published_at desc,slug) where status='published';
commit;
