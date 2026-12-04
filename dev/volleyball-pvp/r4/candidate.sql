-- Candidate schema only. NOT a migration. No execution authorized.
begin;
create schema pvp_r4_private;
revoke all on schema pvp_r4_private from public,anon,authenticated;
grant usage on schema pvp_r4_private to service_role;
create table pvp_r4_private.sessions(digest text primary key check(digest ~ '^[0-9a-f]{64}$'),expires_at timestamptz not null);
create table pvp_r4_private.rooms(id text primary key check(id ~ '^[0-9a-f]{48}$'),invite_digest text unique check(invite_digest ~ '^[0-9a-f]{64}$'),mode text not null check(mode in ('friend','random')),status text not null check(status in ('waiting','paired','ready','cancelled','expired')),created_at timestamptz not null default now(),expires_at timestamptz not null,revision bigint not null default 1);
create table pvp_r4_private.members(room_id text not null references pvp_r4_private.rooms on delete cascade,actor text not null references pvp_r4_private.sessions,role text not null check(role in ('host','guest')),ready boolean not null default false,active boolean not null default true,primary key(room_id,role),unique(room_id,actor));
create unique index pvp_r4_active on pvp_r4_private.members(actor) where active;
create index pvp_r4_queue on pvp_r4_private.rooms(created_at,id) where mode='random' and status='waiting';
create table pvp_r4_private.rate(bucket text primary key,minute bigint not null,hits int not null check(hits>=0));
alter table pvp_r4_private.sessions enable row level security;
alter table pvp_r4_private.rooms enable row level security;
alter table pvp_r4_private.members enable row level security;
alter table pvp_r4_private.rate enable row level security;
revoke all on all tables in schema pvp_r4_private from public,anon,authenticated;
grant select,insert,update,delete on all tables in schema pvp_r4_private to service_role;
commit;
-- The RPC is not implemented here. Never enable client access.
