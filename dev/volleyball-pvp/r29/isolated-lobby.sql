-- Dedicated isolated PvP state, no RPC and no modifications to survey or record tables.
create table public.beagu_volleyball_lobby_v1 (
 id integer primary key check (id=1),
 revision bigint not null default 0 check (revision>=0),
 state jsonb not null check (jsonb_typeof(state)='object' and octet_length(state::text)<=2500000)
);
alter table public.beagu_volleyball_lobby_v1 enable row level security;
revoke all on table public.beagu_volleyball_lobby_v1 from public,anon,authenticated;
grant select,update on table public.beagu_volleyball_lobby_v1 to service_role;
insert into public.beagu_volleyball_lobby_v1 (id,revision,state) values (1,0,'{"version":1,"order":0,"issued":{"minute":-1,"n":0},"sessions":[],"rooms":[],"links":[],"nonces":[]}'::jsonb);