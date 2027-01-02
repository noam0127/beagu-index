-- Staging candidate. Install in one transaction, with Edge access disabled.
begin;
create schema tweet_private;
revoke all on schema tweet_private from public,anon,authenticated;
set local search_path=tweet_private,pg_catalog;

create table passes(
 member uuid, nonce uuid, purchased timestamptz not null, expires timestamptz not null,
 primary key(member,nonce),check(expires=purchased+interval '168 hours')
);
create table content(
 id bigint generated always as identity primary key,
 number bigint unique, thread bigint references content(id), parent bigint references content(id),
 body text not null, alias text, chips jsonb not null default '[]',
 featured boolean not null default false,
 post_kind text not null default 'user' check(post_kind in ('user','official_topic','archive_curation')),
 state text not null default 'live' check(state in ('live','review','hidden','blocked','deleted')),
 version int not null default 1, created timestamptz not null default now(),
 check ((thread is null)=(number is not null))
);
create sequence post_no;
create index discussion on content(thread,id);
create index direct_responses on content(parent) where state in ('live','review');
create index visible_posts on content(id desc) where thread is null and state in ('live','review');
create table ownership(
 item bigint primary key references content, member uuid not null,
 nonce uuid not null, awarded int not null check(awarded in (0,10,20)), unique(member,nonce)
);
create index owned_items on ownership(member,item desc);
create table aliases(
 thread bigint references content, member uuid, label text not null,
 primary key(thread,member),unique(thread,label)
);
create table hearts(
 member uuid, day date, target text, active boolean not null default true,
 alert_id bigint, happened timestamptz not null default now(), cancelled timestamptz,
 primary key(member,day,target)
);
create index hearts_by_target on hearts(target) where active;
create table reactions(
 item bigint references content, member uuid, kind text check(kind in ('view','report')),
 primary key(item,member,kind)
);
create table alerts(
 id bigint generated always as identity primary key, recipient uuid not null,
 item bigint references content, subject bigint references content, kind text not null, seen boolean not null default false,
 created timestamptz not null default now()
);
create index inbox on alerts(recipient,seen,id);
create table requests(member uuid primary key, window_start timestamptz, calls int);
create table review(
 item bigint references content, version int, reason text not null, appeal boolean default false, resolved boolean default false,
 member uuid, delta int default 0, changed timestamptz default now(),
 primary key(item,version)
);
do $$ declare t record; begin
 for t in select tablename from pg_tables where schemaname='tweet_private' loop
 execute format('alter table tweet_private.%I enable row level security',t.tablename);
 end loop;
end $$;

-- Preserve all existing categories, including any newer than the development snapshot.
do $$ declare k text; expr text; begin
 foreach k in array array['reason_code','source_type'] loop
 select pg_get_expr(conbin,conrelid) into strict expr from pg_constraint
 where conrelid='beagu_private.point_ledger_v1'::regclass and conname='point_ledger_v1_'||k||'_check';
 execute format('alter table beagu_private.point_ledger_v1 drop constraint %I, add constraint %I check ((%s) or %I = any (%L::text[]))',
 'point_ledger_v1_'||k||'_check','point_ledger_v1_'||k||'_check',expr,k,
 case when k='source_type' then '{tweet}' else '{TWEET,REPLY,HEART,HEART_UNDO}' end);
 end loop;
end $$;


create function credit(m uuid, n int, reason text) returns void
language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(m::text,2614));
 insert into beagu_private.point_accounts_v1(member_id) values(m) on conflict do nothing;
 if n<0 and beagu_private.point_total_v1(m)+n<0 then raise exception 'BALANCE'; end if;
 insert into beagu_private.point_ledger_v1
 (member_id,points,exp_points,reason_code,source_type,source_id,note,created_by)
 values(m,n,0,reason,'tweet',gen_random_uuid()::text,'','system');
end $$;

create function heart(m uuid,k text,want boolean,d date) returns int
language plpgsql set search_path=tweet_private,pg_catalog as $$
declare was boolean;
begin
 if d is distinct from (now() at time zone 'Asia/Seoul')::date then raise exception 'REFRESH_DAY'; end if;
 perform pg_advisory_xact_lock(hashtextextended(m::text,2614));
 select active into was from hearts where member=m and day=d and target=k;
 if want then
   if was then return 0; end if;
   if was=false then raise exception 'ONCE'; end if;
   if (select count(*) from hearts where member=m and day=d)>=50 then raise exception 'LIMIT50'; end if;
   insert into hearts(member,day,target) values(m,d,k);
   perform credit(m,1,'HEART');
   return 1;
 elsif was then
   update hearts set active=false,cancelled=now() where member=m and day=d and target=k;
   perform credit(m,-1,'HEART_UNDO');
   return -1;
 end if;
 return 0;
end $$;

-- Only enable school integration after validating the existing school actor mapping.
create table switches(school boolean not null default false);
alter table switches enable row level security;
insert into switches default values;
-- Configurable safety limits (expand later without rewriting functions).
create table settings(key text primary key, value jsonb not null);
alter table settings enable row level security;
insert into settings(key,value) values
 ('reward_daily','{"post":3,"comment":5}'::jsonb),
 ('report_hide_members','3'::jsonb),
 ('school_chips','false'::jsonb)
on conflict(key) do nothing;
create or replace function public.beagu_school_like_set_v1(p_school_id text,p_digest text,p_liked boolean,p_day text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid; m uuid; today date:=(now() at time zone 'Asia/Seoul')::date;
begin
 actor:=public.beagu_school_like_actor_v1(p_digest);
 if actor is null then return jsonb_build_object('error','LV1_REQUIRED'); end if;
 if p_liked is null or p_day is distinct from to_char(today,'YYYY-MM-DD') then return jsonb_build_object('error','REFRESH_DAY'); end if;
 if p_school_id is null or p_school_id !~ '^[A-Z0-9]{7}$' or not exists(select 1 from public.schools s where s.school_id=p_school_id and s.status='운영') then return jsonb_build_object('error','INVALID_SCHOOL'); end if;
 perform pg_advisory_xact_lock(hashtextextended(p_school_id||actor::text,0));
 if p_liked then
  insert into public.beagu_school_likes_v1(school_id,visitor_id) values(p_school_id,actor)
   on conflict(school_id,visitor_id,like_day) do nothing;
 else
  delete from public.beagu_school_likes_v1 where school_id=p_school_id and visitor_id=actor and like_day=today;
 end if;
 -- Attribute only a changed row, using this request's verified session.
 if found and (select school from tweet_private.switches) then
   m:=beagu_private.level3_session_member_v1(p_digest);
   if m is not null then
    if tweet_private.heart(m,'s'||p_school_id,p_liked,today)=0 and p_liked then raise exception 'ONCE'; end if;
   end if;
 end if;
 return public.beagu_school_like_state_v1(array[p_school_id],p_digest);
exception when raise_exception then
 -- Maintain the existing level API error envelope. Subtransaction rolls back the school row.
 if sqlerrm in ('LIMIT50','BALANCE','ONCE') then return jsonb_build_object('error',sqlerrm); end if;
 raise;
end;
$$;
revoke execute on function public.beagu_school_like_set_v1(text,text,boolean,text) from public,anon,authenticated;
grant execute on function public.beagu_school_like_set_v1(text,text,boolean,text) to service_role;
-- Previously cached clients may request add. They never toggle an existing vote.
-- Safe projection. No member key or exact timestamp leaves the service boundary.
create function project(c content,m uuid) returns jsonb language sql stable
set search_path=tweet_private,pg_catalog as $$
 select jsonb_build_object('id',c.id,'number',coalesce(c.number,(select number from content where id=c.thread)),
 'thread',c.thread,'parent',c.parent,'version',c.version,'minutes',floor(extract(epoch from now()-c.created)/60),
 'appeal',case when c.state='blocked' then (select case when resolved then 'closed' when appeal then 'sent' else 'open' end from review where item=c.id and member=m and version=c.version) end,
 'reason',case when c.state='blocked' then (select reason from review where item=c.id and member=m and version=c.version) end,
 'body',case when c.state in ('live','review') then c.body when c.state='hidden' and exists(select from ownership where item=c.id and member=m) then c.body else '' end,
 'state',case when c.state='review' then 'live' else c.state end,'alias',case when c.state in ('live','review') then c.alias end,
 'to',(select alias from content where id=c.parent and state in ('live','review')),
 'chips',case when c.state in ('live','review') then c.chips else '[]'::jsonb end,
 'kind',c.post_kind,'official',c.post_kind<>'user',
 'mine',exists(select from ownership where item=c.id and member=m),
 'liked',exists(select from hearts where target='c'||c.id and member=m and day=(now() at time zone 'Asia/Seoul')::date and active),
 'reported',exists(select from reactions where item=c.id and member=m and kind='report'),
 'likes',(select count(*) from hearts where target='c'||c.id and active),
 'comments',(select count(*) from content where thread=c.id and state in ('live','review')))
$$;

-- Only the trusted worker can submit decisions. Human resolution runs via DB owner.
create table adjustments(item bigint, version int, member uuid, delta int, changed timestamptz default now());
alter table adjustments enable row level security;
create index by_member on adjustments(member);
create or replace function beagu_private.point_exp_v1(p_member uuid)
returns integer language sql stable security definer set search_path='' as $$
 select greatest(0,coalesce((select sum(exp_points) from beagu_private.point_ledger_v1 where member_id=p_member and exp_points>0),0)
 +coalesce((select sum(delta) from tweet_private.adjustments where member=p_member),0))::int
$$;
revoke all on function beagu_private.point_exp_v1(uuid) from public,anon,authenticated;
grant execute on function beagu_private.point_exp_v1(uuid) to service_role;

create function public.beagu_tweet_review_v1(i bigint,rev int,decision text,category text,penalty int)
returns jsonb language plpgsql security definer set search_path=tweet_private,pg_catalog as $$
declare c content; r review; amount int;
begin
 select * into c from content where id=i for update;
 select * into r from review where item=i and version=c.version;
 if not found then return '{}'::jsonb; end if;
 if decision='inspect' and c.state in ('review','hidden') and (r.reason='pending' or (r.reason='running' and r.changed<now()-interval '5 minutes')) then
 update review set reason='running',changed=now() where item=i and version=c.version;
 return jsonb_build_object('body',c.body,'version',c.version); end if;
 if decision='inspect' then return '{}'::jsonb; end if;
 if rev is distinct from c.version then return '{}'::jsonb; end if;
 if decision='restore' and c.state='blocked' then
 amount:=-r.delta;
 elsif c.state in ('review','hidden') and decision='block' and penalty between 0 and 100 then
 if r.member is null then amount:=0; else
   perform pg_advisory_xact_lock(hashtextextended(r.member::text,2614));
   amount:=-least(penalty,beagu_private.point_exp_v1(r.member));
 end if;
 elsif c.state in ('review','hidden') and decision='allow' then
 update content set state='live',version=version+1 where id=i;
 delete from reactions where item=i and kind='report';
 return '{}'::jsonb;
 else
 if c.state in ('review','hidden') then update review set reason='manual' where item=i and version=rev; end if;
 return '{}'::jsonb;
 end if;
 insert into adjustments(item,version,member,delta) values(i,rev,r.member,amount);
 update review set reason=category,delta=delta+amount,appeal=false,changed=now() where item=i and version=rev;
 update content set state=case when decision='restore' then 'live' else 'blocked' end,
 version=version+case when decision='restore' then 1 else 0 end where id=i;
 if decision='restore' then delete from reactions where item=i and kind='report'; end if;
 if decision='block' then
 delete from alerts where (item=i or subject=i) and kind in ('comment','reply','heart');
 end if;
 if r.member is not null then insert into alerts(recipient,item,kind) values(r.member,i,decision); end if;
 return '{}'::jsonb;
end $$;
revoke all on function public.beagu_tweet_review_v1(bigint,int,text,text,int) from public,anon,authenticated;
grant execute on function public.beagu_tweet_review_v1(bigint,int,text,text,int) to service_role;


-- Restricted service entry. Both the signed JWT and this live session are checked.
create function public.beagu_tweet_staff_v1(
 staff uuid, sid uuid, operation text, i bigint, rev int, category text, penalty int
) returns jsonb language plpgsql security definer set search_path=tweet_private,pg_catalog as $$
declare c content; r review; rows_json jsonb;
begin
 if public.beagu_admin_active_mfa_session(staff,sid) is not true
 or not exists(select from public.beagu_admin_accounts where user_id=staff and enabled and role in ('owner','admin'))
 then raise exception 'FORBIDDEN'; end if;
 if operation not in ('queue','allow','block','restore','uphold') or operation is null then raise exception 'INVALID'; end if;
 insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details)
 values(staff,'tweet_'||operation,'success',jsonb_build_object('item',i,'version',rev));
 if operation='queue' then
 select coalesce(jsonb_agg(x),'[]') into rows_json from (
 select t.id,t.version,t.state,t.body,t.thread is not null as reply,q.reason,q.appeal,
 (select body from content where id=t.parent and state='live') as context
 from content t join review q on t.id=q.item and t.version=q.version
 where (t.state in ('review','hidden') or (t.state='blocked' and q.appeal))
 and (i is null or t.id>i) order by t.id limit 30
 ) x;
 return jsonb_build_object('rows',rows_json);
 end if;
 select * into strict c from content where id=i and version=rev for update;
 select * into strict r from review where item=i and version=rev for update;
 if operation in ('allow','block') and c.state not in ('review','hidden') then raise exception 'STALE'; end if;
 if operation in ('restore','uphold') and (c.state<>'blocked' or r.appeal is not true) then raise exception 'STALE'; end if;
 if operation='uphold' then
 update review set appeal=false,resolved=true where item=i and version=rev;
 insert into alerts(recipient,item,kind) values(r.member,i,'uphold');
 elsif operation='block' and (category is null or category not in ('abuse','privacy','spam','sexual','other') or penalty is null or penalty not between 0 and 100) then
 raise exception 'INVALID';
 else
 perform public.beagu_tweet_review_v1(i,rev,operation,category,penalty);
 end if;
 return '{}'::jsonb;
end $$;
revoke all on function public.beagu_tweet_staff_v1(uuid,uuid,text,bigint,int,text,int) from public,anon,authenticated;
grant execute on function public.beagu_tweet_staff_v1(uuid,uuid,text,bigint,int,text,int) to service_role;


create function public.beagu_tweet_v1(p_digest text,p jsonb) returns jsonb
language plpgsql security definer set search_path=tweet_private,pg_catalog as $$
declare
 m uuid:=beagu_private.level3_session_member_v1(p_digest);
 a text:=p->>'action'; cid bigint:=(p->>'id')::bigint; c content; dest uuid; notice bigint;
 snapshot_at timestamptz; rootid bigint; label text; prefix text; res jsonb; delta int; n int; v int; lim int; used int; prev text;
 today date:=(now() at time zone 'Asia/Seoul')::date;
 lv int:=case when m is null then 0 else coalesce(beagu_private.point_level_for_member_v1(m),0) end;
begin
 if a='prepare' then
 if m is null or lv<1 then raise exception 'LEVEL'; end if;
 if p->>'intent'='edit' and not exists(select from ownership where item=cid and member=m) then raise exception 'DENIED'; end if;
 insert into requests values(m,now(),1) on conflict(member) do update
 set window_start=case when requests.window_start<=now()-interval '1 minute' then now() else requests.window_start end,
 calls=case when requests.window_start<=now()-interval '1 minute' then 1 else requests.calls+1 end returning calls into n;
 if n>10 then raise exception 'SLOW'; end if;
 return jsonb_build_object('level',lv,'until',(select max(expires) from passes where member=m and expires>now()),
 'school_chips',coalesce((select (value#>>'{}')::boolean from settings where key='school_chips'),false));
 end if;
 if a='pass' then
 if m is null or lv<1 then raise exception 'LEVEL'; end if;
 perform pg_advisory_xact_lock(hashtextextended(m::text,2614));
 if exists(select from passes where member=m and nonce=(p->>'nonce')::uuid) then return '{}'::jsonb; end if;
 if exists(select from passes where member=m and expires>clock_timestamp()) then raise exception 'ACTIVE'; end if;
 res:=beagu_private.point_spend_v1(m,100,'store','tweet-pass:'||gen_random_uuid()::text,'트윗 280자 확장권 7일');
 if (res->>'spent')::boolean is not true then raise exception 'BALANCE'; end if;
 insert into passes values(m,(p->>'nonce')::uuid,statement_timestamp(),statement_timestamp()+interval '168 hours');
 return '{}'::jsonb;
 end if;
 if a='status' then
 return jsonb_build_object('member',m is not null,'level',lv,'day',today,
 'until',(select max(expires) from passes where member=m and expires>now()),
 'used',(select count(*) from hearts where member=m and day=today),
 'unread',(select count(*) from alerts where recipient=m and not seen),
 'rewards',jsonb_build_object(
  'post',(select count(*) from ownership o join content x on x.id=o.item where o.member=m and o.awarded>0 and x.thread is null and (x.created at time zone 'Asia/Seoul')::date=today),
  'comment',(select count(*) from ownership o join content x on x.id=o.item where o.member=m and o.awarded>0 and x.thread is not null and (x.created at time zone 'Asia/Seoul')::date=today),
  'post_limit',coalesce((select (value->>'post')::int from settings where key='reward_daily'),3),
  'comment_limit',coalesce((select (value->>'comment')::int from settings where key='reward_daily'),5)));
 end if;
 if a in ('list','mine','discussion','feed','detail') then
 if a='mine' and m is null then raise exception 'LOGIN'; end if;
 select coalesce(jsonb_agg(x.row),'[]') into res from (
 select project(t,m) || case when a='mine' then jsonb_build_object(
 'awarded',(select awarded from ownership where item=t.id and member=m),
 'responses',(select count(*) from content where parent=t.id and state in ('live','review')))
 else '{}'::jsonb end as row from content t where
 case a
 when 'mine' then t.state<>'deleted'
 and case p->>'scope' when 'post' then t.thread is null when 'comment' then t.thread is not null else true end and exists(select from ownership where item=t.id and member=m)
 when 'discussion' then t.thread=cid and (t.state<>'hidden' or exists(select from ownership where item=t.id and member=m))
 when 'detail' then t.id=cid and t.thread is null
 when 'feed' then t.thread is null and t.state='live' and t.featured
 else t.thread is null and t.state in ('live','review') and
 (coalesce(p->>'topic','')='' or t.chips @> jsonb_build_array(jsonb_build_object('type','topic','name',p->>'topic'))) end
 and (case when a='discussion' then t.id>coalesce((p->>'after')::bigint,0) else t.id<coalesce((p->>'before')::bigint,9223372036854775807) end)
 order by case when a='discussion' then t.id else -t.id end limit case a when 'feed' then 8 when 'discussion' then 100 else 20 end
 ) x;
 if a='feed' then
 select coalesce(jsonb_agg(jsonb_build_object('id',j->'id','number',j->'number','body',left(j->>'body',75),
 'likes',j->'likes','comments',j->'comments','kind',j->'kind','chips',jsonb_path_query_array(j,'$.chips[*] ? (@.type == "topic")'))),'[]')
 into res from jsonb_array_elements(res) j;
 end if;
 return jsonb_build_object('rows',res,'day',today);
 end if;
 if m is null then raise exception 'LOGIN'; end if;
 if a='activity' then
 -- Widget receives counts and links only. Never include text, aliases or timestamps.
 select coalesce(jsonb_agg(x order by x.id desc),'[]') into res from (
 select t.id,coalesce(t.thread,t.id) as root,coalesce(t.number,r.number) as number,
 case when t.thread is null then 'post' when t.parent=t.thread then 'comment' else 'reply' end as kind,
 t.state='blocked' as blocked,
 (select count(*) from hearts where target='c'||t.id and active) as likes,
 (select count(*) from content d where d.parent=t.id and d.state in ('live','review')) as responses
 from ownership o join content t on t.id=o.item left join content r on r.id=t.thread
 where o.member=m and t.state<>'deleted' and t.id<coalesce((p->>'before')::bigint,9223372036854775807)
 order by t.id desc limit 20
 ) x;
 return jsonb_build_object('rows',res);
 end if;
 if a in ('alerts','read') then
 snapshot_at:=least(now(),to_timestamp((p->>'through')::numeric/1000000));
 end if;
 if a='read' then
 if p->>'through' is null then raise exception 'INVALID'; end if;
 update alerts b set seen=true where b.recipient=m and not b.seen and b.created<=snapshot_at
 and (cid is null or exists (
 select from alerts ref where ref.recipient=m and ref.item=cid and ref.created<=snapshot_at
 and (p->>'kind' is null or ref.kind=p->>'kind') and b.kind=ref.kind
 and coalesce(b.subject,b.item)=coalesce(ref.subject,ref.item)
 and floor(extract(epoch from b.created)/3600)=floor(extract(epoch from ref.created)/3600)
 and (p->>'bucket' is null or floor(extract(epoch from ref.created)/3600)=(p->>'bucket')::bigint)
 ));
 return '{}'::jsonb;
 elsif a='alerts' then
 select coalesce(jsonb_agg(x),'[]') into res from (
 select (array_agg(t.id order by b.id desc))[1] as id,coalesce(t.thread,t.id) as root,
 b.kind,count(*) as count,bool_or(not b.seen) as unread,
 floor(extract(epoch from b.created)/3600) as bucket,coalesce(t.number,r.number) as number
 from alerts b join content t on t.id=b.item left join content r on r.id=t.thread
 where b.recipient=m and t.state<>'deleted' and b.created<=snapshot_at
 group by coalesce(b.subject,b.item),coalesce(t.thread,t.id),coalesce(t.number,r.number),b.kind,
 floor(extract(epoch from b.created)/3600)
 order by max(b.id) desc limit 60 offset greatest(0,(p->>'offset')::int)
 ) x;
 return jsonb_build_object('rows',res,'through',floor(extract(epoch from snapshot_at)*1000000));
 elsif a='ledger' then
 select coalesce(jsonb_agg(x),'[]') into res from (
 select (created_at at time zone 'Asia/Seoul')::date as day,case when reason_code='STORE_SPEND' and source_id like 'tweet-pass:%' then 'PASS' else reason_code end as reason,sum(points) as balls,sum(exp_points) as exp
 from beagu_private.point_ledger_v1 where member_id=m group by 1,2
 union all select (changed at time zone 'Asia/Seoul')::date,'REVIEW',0,adjustments.delta from adjustments where member=m and adjustments.delta<>0
 order by 1 desc,2 limit 50 offset greatest(0,(p->>'offset')::int)
 ) x;
 return jsonb_build_object('rows',res,'hearts',(select jsonb_build_object(
 'school',count(*) filter(where target like 's%'),
 'post',count(*) filter(where t.number is not null),
 'comment',count(*) filter(where t.parent=t.thread),
 'reply',count(*) filter(where t.parent<>t.thread),
 'cancelled',count(*) filter(where not active))
 from hearts k left join content t on k.target='c'||t.id where k.member=m and k.day=today));
 end if;
 if a in ('create','edit') then
 if (p->>'length')::int is null or (p->>'length')::int not between 1 and 280 then raise exception 'LENGTH'; end if;
 if (p->>'length')::int>140 and not exists(select from passes where member=m and expires>clock_timestamp()) then raise exception 'EXPIRED'; end if;
 end if;
 if a='create' then
 if lv<1 then raise exception 'LEVEL'; end if;
 -- Lock root, then direct parent, then the account, as in heart and review.
 -- Recheck the parent under lock so a concurrent removal cannot receive a reply.
 if cid is not null then
 select coalesce(thread,id) into rootid from content where id=cid;
 perform 1 from content where id=rootid and state in ('live','review') for update;
 if not found then raise exception 'CLOSED'; end if;
 if cid<>rootid then
 perform 1 from content where id=cid and state in ('live','review') for update;
 if not found then raise exception 'CLOSED'; end if;
 end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(m::text,2614));
 select item into notice from ownership where member=m and nonce=(p->>'nonce')::uuid;
 if found then return jsonb_build_object('id',notice,'root',(select coalesce(thread,id) from content where id=notice)); end if;
 if cid is not null then
 select aliases.label into label from aliases where thread=rootid and member=m;
 if not found then
 prefix:=(array['세터','리베로','미들 블로커','아웃사이드 히터','아포짓 스파이커'])[1+floor(random()*5)::int];
 select prefix||' '||(count(*)+1) into label from aliases where thread=rootid and aliases.label like prefix||' %';
 insert into aliases values(rootid,m,label);
 end if;
 end if;
 -- Block only the exact same sentence repeated in a row by the same member in the same context.
 if cid is null then
  select x.body into prev from content x join ownership o on o.item=x.id where o.member=m and x.thread is null and x.state<>'deleted' order by x.id desc limit 1;
 else
  select x.body into prev from content x join ownership o on o.item=x.id where o.member=m and x.parent=cid and x.state<>'deleted' order by x.id desc limit 1;
 end if;
 if prev is not null and prev=p->>'body' then raise exception 'DUPLICATE'; end if;
 insert into content(number,thread,parent,alias,body,chips,featured)
 values(case when cid is null then nextval('post_no') end,rootid,cid,label,p->>'body',p->'chips',(p->>'featured')::boolean) returning * into c;
 delta:=case when cid is null then 20 else 10 end;
 -- Daily reward caps from settings.reward_daily (default: posts 3, comments 5). Over the cap the item still saves with reward 0.
 if cid is null then lim:=coalesce((select (value->>'post')::int from settings where key='reward_daily'),3);
 else lim:=coalesce((select (value->>'comment')::int from settings where key='reward_daily'),5); end if;
 select count(*) into used from ownership o join content x on x.id=o.item
  where o.member=m and o.awarded>0 and ((x.thread is null)=(cid is null)) and (x.created at time zone 'Asia/Seoul')::date=today;
 if used>=lim then delta:=0; end if;
 insert into ownership values(c.id,m,(p->>'nonce')::uuid,delta);
 if delta>0 then perform credit(m,delta,case when cid is null then 'TWEET' else 'REPLY' end); end if;
 -- One recipient per event. Prefer the direct target when they also own the root.
 insert into alerts(recipient,item,subject,kind)
 select distinct on (member) member,c.id,item,case when item=rootid then 'comment' else 'reply' end
 from ownership where item in (cid,rootid) and member<>m order by member,(item=cid) desc;
 return jsonb_build_object('id',c.id,'root',coalesce(rootid,c.id),'awarded',delta);
 end if;
 select * into strict c from content where id=cid for update;
 select member into dest from ownership where item=cid;
 if a in ('edit','delete','appeal') then
 if dest is null or dest<>m then raise exception 'DENIED'; end if;
 if c.version is distinct from (p->>'version')::int or c.state='deleted' then raise exception 'STALE'; end if;
 if a='delete' then
 update content set state='deleted',body='',chips='[]',featured=false,version=version+1 where id=cid;
 delete from alerts where item=cid or subject=cid;
 elsif a='appeal' then
 update review set appeal=true where item=cid and version=c.version and c.state='blocked' and not resolved;
 else
 if lv<1 or c.state<>'live' then raise exception 'CLOSED'; end if;
 update content set body=p->>'body',chips=case when thread is null then p->'chips' else '[]' end,
 featured=(p->>'featured')::boolean,version=version+1 where id=cid;
 end if;
 return '{}'::jsonb;
 end if;
 if c.state not in ('live','review') then raise exception 'CLOSED'; end if;
 if a='view' then
 insert into reactions values(cid,m,'view') on conflict do nothing;
 return '{}'::jsonb;
 end if;
 if lv<1 or m=dest then raise exception 'DENIED'; end if;
 if a='heart' then
 delta:=heart(m,'c'||cid,(p->>'on')::boolean,(p->>'day')::date);
 if delta=1 then
   if dest is not null then insert into alerts(recipient,item,kind) values(dest,cid,'heart') returning id into notice;
   update hearts set alert_id=notice where member=m and day=today and target='c'||cid; end if;
 elsif delta=-1 then delete from alerts where id=(select alert_id from hearts where member=m and day=today and target='c'||cid); end if;
 return jsonb_build_object('delta',delta);
 elsif a='report' then
 if (p->>'on')::boolean then
 insert into reactions values(cid,m,'report') on conflict do nothing;
 else delete from reactions where item=cid and member=m and kind='report'; end if;
 select count(distinct member) into n from reactions where item=cid and kind='report';
 lim:=coalesce((select (value#>>'{}')::int from settings where key='report_hide_members'),3);
 if c.state='live' and n>=lim then
 update content set state='hidden',featured=false where id=cid;
 insert into review(item,version,reason,member) values(cid,c.version,'pending',dest) on conflict do nothing;
 end if;
 return '{}'::jsonb;
 end if;
 raise exception 'INVALID';
end $$;
revoke all on all functions in schema tweet_private from public,anon,authenticated;
revoke all on function public.beagu_tweet_v1(text,jsonb) from public,anon,authenticated;
grant execute on function public.beagu_tweet_v1(text,jsonb) to service_role;
commit;
