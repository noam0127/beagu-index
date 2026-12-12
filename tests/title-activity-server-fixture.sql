-- Isolated PostgreSQL fixture only. Roles supplied by the existing disposable CI container.
create table public.schools(school_id text primary key,status text not null,sido_standard text,support_office text);
insert into public.schools values ('A123456','운영','부산','동래교육지원청'),('A123457','운영','부산','동래교육지원청'),('A123458','폐교','부산','동래교육지원청'),('A123459','운영','경남','창원교육지원청(마산센터)');
grant select on public.schools to service_role;
