# DEV-0591 — writer timestamp review patch (not executable SQL)

Two exact replacement blocks verified against the live function body by a read-only catalog query. Apply only through the private approved migration path, after rereading and comparing the live definition. Never overwrite unrelated validation, authorization, CAS, restore behavior, or function grants. Do not alter existing history rows.

## Replacement 1

Before:
```sql
declare latest bigint; next_config jsonb; k text;
```
After:
```sql
declare latest bigint; next_config jsonb; k text; previous_time timestamptz; effective_time timestamptz;
```

## Replacement 2

Before:
```sql
 insert into public.beagu_link_policy_revisions_v1(revision,config,actor_user_id,restored_from)
 values(latest+1,next_config,p_actor,p_restore);
```
After:
```sql
 select changed_at into previous_time from public.beagu_link_policy_revisions_v1 where revision=latest;
 effective_time := pg_catalog.clock_timestamp();
 if previous_time is null or not pg_catalog.isfinite(previous_time) or effective_time <= previous_time then
  raise exception 'policy clock unavailable' using errcode='40001';
 end if;
 insert into public.beagu_link_policy_revisions_v1(revision,config,actor_user_id,restored_from,changed_at)
 values(latest+1,next_config,p_actor,p_restore,effective_time);
```

Existing writer must retain its exclusive transaction advisory lock before validation and before the replacement insertion. A clock regression fails closed and is retryable. This timestamp denotes the policy decision boundary under that lock, not the external Form's acceptance setting or the exact commit instant. The guarded credit RPC must be tested with this writer and integrated only after confirming the existing Edge response and retry contract. If future Form submissions are reported, retry rather than mark them permanently denied. Keep earlier credit events and timestamps unchanged. No raw policy configurations or URLs included.
