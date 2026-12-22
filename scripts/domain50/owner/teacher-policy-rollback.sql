-- R4, 2026 edition only. Keep all other policies, including n_valid and service-role grants.
-- Single atomic statement. Fail on changed definitions or any lock conflict.
do $delta$
declare
 owner_fn regprocedure := 'public.beagu_domain50_owner(uuid,uuid,text,text)'::regprocedure;
 reader_fn regprocedure := 'public.beagu_domain50_member_read(text,text,int)'::regprocedure;
 current_fn regprocedure;
 old_hash text;
 expect text;
 src text;
 old_clause text;
 new_clause text;
begin
 perform set_config('lock_timeout','2s',true);
 lock table public.beagu_release_metrics_v2 in access exclusive mode nowait;
 if (select pg_get_constraintdef(oid) from pg_constraint
     where conrelid='public.beagu_release_metrics_v2'::regclass
     and conname='beagu_release_metrics_v2_teacher_count_check' and convalidated)
     is distinct from $expected$CHECK (
CASE
    WHEN ((survey_year = 2026) AND (question_id ~ '^D26R4_0[1-8]$'::text) AND (access_level = 1) AND (release_version = '2026:3847:1188'::text) AND (source_ref ~ '^2026-DOMAIN-Q50-BURDEN-R4:[a-f0-9]{64}$'::text)) THEN (((teacher_count >= 1) AND (n_valid >= 1)) IS TRUE)
    ELSE (teacher_count >= 10)
END)$expected$ then
   raise exception 'TEACHER_CONSTRAINT_CHANGED';
 end if;
 if exists(select from public.beagu_release_metrics_v2 where teacher_count<10) then raise exception 'RESTORE_BASELINE_BEFORE_ROLLBACK';end if;
 foreach current_fn in array array[owner_fn,reader_fn] loop
   old_hash:=case when current_fn=owner_fn then '5a81b955a34b1d332c00016dd1b5f99aa70c1fed432088525704809ed993013c' else 'b0fd4d55a5fe36fa3798a6539a49063f7b07a6b4cbabc02948c6259e58074d2b' end;
   expect:=case when current_fn=owner_fn then '7b67004280583f6a79e4077048c0b2e00c947ea693c2a71cbd3a090a6bf39b72' else 'f58706086081def8c873e3d157456630273a51cf1a23b1b46fb5c627f4eef6d8' end;
   if not exists(select from pg_proc where oid=current_fn and prosecdef and
        encode(sha256(convert_to(prosrc,'UTF8')),'hex')=old_hash) or
        has_function_privilege('anon',current_fn,'execute') or
        has_function_privilege('authenticated',current_fn,'execute') or
        not has_function_privilege('service_role',current_fn,'execute')
     then raise exception 'R4_SOURCE_OR_ACL_DRIFT'; end if;
   src:=pg_get_functiondef(current_fn);
   old_clause:=case when current_fn=owner_fn then $x$(r->>'teachers')::int>=1 and$x$ else $x$m.teacher_count>=1 and$x$ end;
   new_clause:=replace(old_clause,'>=1 and','>=10 and');
   execute replace(src,old_clause,new_clause);
   if not exists(select from pg_proc where oid=current_fn and prosecdef and
        encode(sha256(convert_to(prosrc,'UTF8')),'hex')=expect)
     then raise exception 'UNEXPECTED_R4_DELTA'; end if;
 end loop;
 alter table public.beagu_release_metrics_v2 drop constraint beagu_release_metrics_v2_teacher_count_check,
 add constraint beagu_release_metrics_v2_teacher_count_check check (teacher_count >= 10);
end
$delta$;
