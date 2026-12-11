-- Read-only transition expression tests; synthetic data only.
-- This does not create or call the candidate function, exercise DB locks or install schema.
with cases(name,v_count,v_last,v_now,expected) as (
 values
 ('reload',1,timestamptz '2026-12-12 00:00:00+09',timestamptz '2026-12-12 00:00:01+09',1),
 ('page-navigation',1,timestamptz '2026-12-12 00:00:00+09',timestamptz '2026-12-12 00:04:00+09',1),
 ('29m59s',1,timestamptz '2026-12-12 00:00:00+09',timestamptz '2026-12-12 00:29:59+09',1),
 ('30m',1,timestamptz '2026-12-12 00:00:00+09',timestamptz '2026-12-12 00:30:00+09',2),
 ('31m',1,timestamptz '2026-12-12 00:00:00+09',timestamptz '2026-12-12 00:31:00+09',2),
 ('active-heartbeat',1,timestamptz '2026-12-12 00:29:00+09',timestamptz '2026-12-12 00:31:00+09',1),
 ('different-day',1,timestamptz '2026-12-11 23:00:00+09',timestamptz '2026-12-12 00:00:00+09',2),
 ('midnight-not-visit',1,timestamptz '2026-12-11 23:59:00+09',timestamptz '2026-12-12 00:01:00+09',1),
 ('saturated',2,null::timestamptz,timestamptz '2026-12-12 00:01:00+09',2),
 ('clock-backward',1,timestamptz '2026-12-12 00:02:00+09',timestamptz '2026-12-12 00:01:00+09',-1)
), results as (
 select *,case when v_count=1 and v_last>v_now then -1
          when v_count=2 then 2
          when v_now-v_last>=interval '30 minutes' then 2
          else 1 end as actual from cases
)
select name,actual,expected,actual=expected as pass,
       case when actual=2 then null else v_now end is null as timestamp_cleared
from results order by name;
