-- REVIEW ONLY. Not an installed migration. Do not enable or apply on production.
-- Source gate must be invalidated before every existing release/withdrawal, and
-- renewed only after independently checking all cited source evidence.
begin;
create table public.beagu_ai_one_line_reviews_v1 (
 school_id text primary key check (school_id ~ '^[A-Z0-9]{7}$'),
 text text not null check (char_length(text) between 12 and 80 and text !~ E'[\\r\\n<>]'),
 input_hash text not null check (input_hash ~ '^[0-9a-f]{64}$'),
 status text not null default 'draft' check (status in ('draft','approved','withdrawn')),
 evidence jsonb not null check (jsonb_typeof(evidence)='array'),
 prompt_version text not null,
 approved_at timestamptz,
 updated_at timestamptz not null default now(),
 check (status <> 'approved' or approved_at is not null)
);
create table public.beagu_ai_one_line_source_gate_v1 (
 school_id text primary key check (school_id ~ '^[A-Z0-9]{7}$'),
 current_input_hash text not null check (current_input_hash ~ '^[0-9a-f]{64}$'),
 verified_at timestamptz not null,
 valid_until timestamptz not null check (valid_until > verified_at and valid_until <= verified_at + interval '24 hours')
);
alter table public.beagu_ai_one_line_reviews_v1 enable row level security;
alter table public.beagu_ai_one_line_source_gate_v1 enable row level security;
revoke all on public.beagu_ai_one_line_reviews_v1,public.beagu_ai_one_line_source_gate_v1 from public,anon,authenticated;
grant select,insert,update,delete on public.beagu_ai_one_line_reviews_v1,public.beagu_ai_one_line_source_gate_v1 to service_role;
create view public.beagu_ai_one_line_released_v1 with (security_invoker=true) as
select r.school_id,r.text,r.status,g.valid_until
from public.beagu_ai_one_line_reviews_v1 r
join public.beagu_ai_one_line_source_gate_v1 g on g.school_id=r.school_id and g.current_input_hash=r.input_hash
join public.schools s on s.school_id=r.school_id and s.status='운영'
where r.status='approved' and r.approved_at is not null and g.verified_at<=now() and g.valid_until>now();
revoke all on public.beagu_ai_one_line_released_v1 from public,anon,authenticated;
grant select on public.beagu_ai_one_line_released_v1 to service_role;
commit;
-- Deployment gate remains OFF unless invalidation pipeline and actual access tests are verified.
