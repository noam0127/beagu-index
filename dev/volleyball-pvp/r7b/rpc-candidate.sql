-- R6 review candidate: apply ONLY to a disposable database after r4/candidate.sql.
-- Not a migration, not authorized for operation.
begin;
-- R7B candidate replaces R6 RPC candidate; run only after R4 schema in a disposable DB.
alter table pvp_r4_private.rooms drop constraint rooms_status_check;
alter table pvp_r4_private.rooms add constraint rooms_status_check check(status in ('waiting','queued','paired','ready','cancelled','expired','finished'));
alter table pvp_r4_private.rooms add column queued_at timestamptz;
create index pvp_r7b_queue on pvp_r4_private.rooms(queued_at,id) where status='queued';
alter table pvp_r4_private.sessions add column school_id text, add column school_name text;
alter table pvp_r4_private.members add column school_name text;
create table pvp_r4_private.links(
 digest text primary key check(digest ~ '^[0-9a-f]{64}$'),
 room_id text not null references pvp_r4_private.rooms on delete cascade,
 kind text not null check(kind in ('friend','random')),
 expires_at timestamptz not null);
create table pvp_r4_private.signals(
 room_id text not null references pvp_r4_private.rooms on delete cascade,
 recipient text not null check(recipient in ('host','guest')),
 seq bigint not null check(seq>0), payload jsonb not null,
 primary key(room_id,recipient,seq));
alter table pvp_r4_private.links enable row level security;
alter table pvp_r4_private.signals enable row level security;
revoke all on pvp_r4_private.links,pvp_r4_private.signals from public,anon,authenticated;
grant select,insert,update,delete on pvp_r4_private.links,pvp_r4_private.signals to service_role;
create function public.pvp_r6_candidate(a text, d text, j jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog as $$
declare t timestamptz; m bigint; h integer; k text; r pvp_r4_private.rooms%rowtype;
 s pvp_r4_private.sessions%rowtype; l pvp_r4_private.links%rowtype;
 own pvp_r4_private.members%rowtype; rid text; mode text; dest text; seqno bigint; afterseq bigint; payload jsonb; items jsonb; other_name text;
begin
 if a is null or a not in ('session','school','random','friend','join','resume','recruit','cancel','finish','signal_send','signal_poll') or d is null or d !~ '^[0-9a-f]{64}$' or jsonb_typeof(j) is distinct from 'object' then return jsonb_build_object('ok',false,'code','bad_request');end if;
 -- Coarse serialization for correctness in this candidate; benchmark before release.
 perform pg_advisory_xact_lock(192604,6);
 t:=clock_timestamp();m:=floor(extract(epoch from t)/60)::bigint;
 if a<>'session' then
  select * into s from pvp_r4_private.sessions where digest=d and expires_at>t;
  if not found then return jsonb_build_object('ok',false,'code','invalid_session');end if;
 end if;
 k:=case when a='session' then 'issue' else d end;
 insert into pvp_r4_private.rate as q values(k,m,1) on conflict(bucket) do update set minute=excluded.minute,hits=case when q.minute=excluded.minute then least(q.hits+1,61) else 1 end returning hits into h;
 if h>60 then return jsonb_build_object('ok',false,'code','rate_limited');end if;
 if a='session' then insert into pvp_r4_private.sessions(digest,expires_at) values(d,t+interval '30 minutes');return jsonb_build_object('ok',true);end if;
 update pvp_r4_private.rooms z set status='expired',revision=revision+1 where z.status in ('waiting','queued','paired','ready') and (z.expires_at<=t or exists(select 1 from pvp_r4_private.members mm join pvp_r4_private.sessions ss on ss.digest=mm.actor where mm.room_id=z.id and ss.expires_at<=t));
 update pvp_r4_private.members mm set active=false from pvp_r4_private.rooms z where mm.room_id=z.id and mm.active and z.status in ('expired','cancelled','finished');
 delete from pvp_r4_private.links ll using pvp_r4_private.rooms z where ll.room_id=z.id and (ll.expires_at<=t or (z.status in ('cancelled','expired') and (ll.kind='friend' or not exists(select 1 from pvp_r4_private.members mm where mm.room_id=z.id and mm.role='guest'))));
 update pvp_r4_private.rooms z set status='paired',revision=z.revision+1,expires_at=least(t+interval '25 minutes',(select min(ss.expires_at) from pvp_r4_private.members mm join pvp_r4_private.sessions ss on ss.digest=mm.actor where mm.room_id=z.id))
 where z.id in (select q.id from pvp_r4_private.rooms q where q.status='queued' and q.expires_at>t order by q.queued_at,q.id limit greatest(0,10-(select count(*) from pvp_r4_private.rooms rr where rr.status in ('paired','ready'))));
 select * into own from pvp_r4_private.members where actor=d and active;
 if a='school' then
  if own.room_id is not null then return jsonb_build_object('ok',false,'code','school_locked');end if;
  -- school data MUST come from server-side canonical eligibility resolver.
  if coalesce(length(j->>'schoolId'),0) not between 1 and 128 or coalesce(length(j->>'schoolName'),0) not between 1 and 120 then return jsonb_build_object('ok',false,'code','school_unavailable');end if;
  update pvp_r4_private.sessions set school_id=j->>'schoolId',school_name=j->>'schoolName' where digest=d;
  return jsonb_build_object('ok',true,'schoolName',j->>'schoolName');
 end if;
 if a='resume' and own.room_id is null then return jsonb_build_object('ok',true,'room',null,'schoolName',s.school_name);end if;
 if s.school_name is null then return jsonb_build_object('ok',false,'code','school_required');end if;
 if a in ('random','friend','join') then
  mode:=case when a='friend' then 'friend' else 'random' end;
  if a='join' then
   select * into l from pvp_r4_private.links where digest=j->>'inviteDigest' and expires_at>t;
   if not found then return jsonb_build_object('ok',false,'code','invite_unavailable');end if;
   mode:=l.kind;
  end if;
  if own.room_id is not null then
   select * into r from pvp_r4_private.rooms where id=own.room_id;
   if mode<>'random' or r.mode<>'random' then return jsonb_build_object('ok',false,'code','already_in_room');end if;
   rid:=r.id;
  else
   if mode='random' then select * into r from pvp_r4_private.rooms z where z.mode='random' and z.status='waiting' order by z.created_at,z.id limit 1;
   elsif a='join' then select * into r from pvp_r4_private.rooms where id=l.room_id and status='waiting';
    if not found then return jsonb_build_object('ok',false,'code','invite_unavailable');end if;
   end if;
   if r.id is not null then
    rid:=r.id;
    insert into pvp_r4_private.members(room_id,actor,role,school_name) values(rid,d,'guest',s.school_name);
    update pvp_r4_private.rooms set status='queued',queued_at=t,revision=revision+1,expires_at=least(expires_at,s.expires_at) where id=rid;
 update pvp_r4_private.rooms z set status='paired',revision=z.revision+1,expires_at=least(t+interval '25 minutes',(select min(ss.expires_at) from pvp_r4_private.members mm join pvp_r4_private.sessions ss on ss.digest=mm.actor where mm.room_id=z.id))
 where z.id in (select q.id from pvp_r4_private.rooms q where q.status='queued' and q.expires_at>t order by q.queued_at,q.id limit greatest(0,10-(select count(*) from pvp_r4_private.rooms rr where rr.status in ('paired','ready'))));

    delete from pvp_r4_private.links where room_id=rid and kind='friend';
   else
    if (select count(*) from pvp_r4_private.rooms where status in ('waiting','queued'))>=40 then return jsonb_build_object('ok',false,'code','capacity');end if;
    rid:=j->>'newRoom';
    if rid is null or rid !~ '^[0-9a-f]{48}$' or (mode='friend' and (j->>'newInviteDigest' is null or j->>'newInviteDigest' !~ '^[0-9a-f]{64}$')) then return jsonb_build_object('ok',false,'code','bad_request');end if;
    insert into pvp_r4_private.rooms(id,mode,status,expires_at) values(rid,mode,'waiting',least(t+interval '10 minutes',s.expires_at));
    insert into pvp_r4_private.members(room_id,actor,role,school_name) values(rid,d,'host',s.school_name);
    if mode='friend' then insert into pvp_r4_private.links values(j->>'newInviteDigest',rid,mode,least(t+interval '10 minutes',s.expires_at));end if;
   end if;
  end if;
 else
  rid:=own.room_id;
  if rid is null or (a<>'resume' and j->>'roomId' is distinct from rid) then return jsonb_build_object('ok',false,'code','room_unavailable');end if;
  select * into r from pvp_r4_private.rooms where id=rid;
  if a='recruit' then
   if r.mode<>'random' or own.role<>'host' or r.status<>'waiting' or t-r.created_at<interval '15 seconds' or j->>'newInviteDigest' is null or j->>'newInviteDigest' !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok',false,'code','invalid_transition');end if;
   delete from pvp_r4_private.links where room_id=rid;
   insert into pvp_r4_private.links values(j->>'newInviteDigest',rid,'random',r.expires_at);
  elsif a in ('cancel','finish') then
   if a='finish' and r.status<>'paired' then return jsonb_build_object('ok',false,'code','invalid_transition');end if;
   update pvp_r4_private.rooms set status=case when a='finish' then 'finished' else 'cancelled' end,revision=revision+1 where id=rid;
   update pvp_r4_private.members set active=false where room_id=rid;
   delete from pvp_r4_private.signals where room_id=rid;
   delete from pvp_r4_private.links where room_id=rid and (kind='friend' or r.status='waiting');
 update pvp_r4_private.rooms z set status='paired',revision=z.revision+1,expires_at=least(t+interval '25 minutes',(select min(ss.expires_at) from pvp_r4_private.members mm join pvp_r4_private.sessions ss on ss.digest=mm.actor where mm.room_id=z.id))
 where z.id in (select q.id from pvp_r4_private.rooms q where q.status='queued' and q.expires_at>t order by q.queued_at,q.id limit greatest(0,10-(select count(*) from pvp_r4_private.rooms rr where rr.status in ('paired','ready'))));

  elsif a in ('signal_send','signal_poll') then
   if r.status<>'paired' then return jsonb_build_object('ok',false,'code','invalid_transition');end if;
   if a='signal_send' then
    payload:=j->'message';
    if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>70000 or not coalesce((payload->>'kind'='ice' and jsonb_typeof(payload->'candidate'->'candidate')='string' and length(payload->'candidate'->>'candidate')<=4096) or (payload->>'kind'=case when own.role='host' then 'offer' else 'answer' end and payload->'description'->>'type'=payload->>'kind' and jsonb_typeof(payload->'description'->'sdp')='string' and length(payload->'description'->>'sdp')<=65536),false) then return jsonb_build_object('ok',false,'code','bad_request');end if;
    dest:=case when own.role='host' then 'guest' else 'host' end;
    select coalesce(max(seq),0)+1 into seqno from pvp_r4_private.signals where room_id=rid and recipient=dest;
    if seqno>64 then return jsonb_build_object('ok',false,'code','queue_full');end if;
    insert into pvp_r4_private.signals values(rid,dest,seqno,payload);
    return jsonb_build_object('ok',true,'id',seqno);
   else
    if coalesce(j->>'after','0') !~ '^[0-9]{1,3}$' then return jsonb_build_object('ok',false,'code','bad_request');end if;
    afterseq:=coalesce((j->>'after')::bigint,0);
    select coalesce(jsonb_agg(jsonb_build_object('id',seq,'message',payload) order by seq),'[]'::jsonb) into items from pvp_r4_private.signals where room_id=rid and recipient=own.role and seq>afterseq;
    return jsonb_build_object('ok',true,'messages',items);
   end if;
  end if;
 end if;
 select * into r from pvp_r4_private.rooms where id=rid;
 select * into own from pvp_r4_private.members where room_id=rid and actor=d;
 select school_name into other_name from pvp_r4_private.members where room_id=rid and actor<>d;
 return jsonb_build_object('ok',true,'roomId',rid,'role',own.role,'status',r.status,'mode',r.mode,'revision',r.revision,'target',25,'queuePosition',case when r.status='queued' then (select count(*) from pvp_r4_private.rooms q where q.status='queued' and (q.queued_at,q.id)<=(r.queued_at,r.id)) else null end,'mySchool',own.school_name,'opponentSchool',other_name,'createdAt',floor(extract(epoch from r.created_at)*1000)::bigint,'expiresAt',floor(extract(epoch from r.expires_at)*1000)::bigint);
end $$;
revoke all on function public.pvp_r6_candidate(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.pvp_r6_candidate(text,text,jsonb) to service_role;
commit;
