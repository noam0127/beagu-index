import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../supabase/drafts/lv3-profile-store-v1.sql',import.meta.url),'utf8');
const checks=[
[/on delete cascade/i,'withdrawal cascade'],
[/profile_revision uuid not null default pg_catalog\.gen_random_uuid\(\)/,'opaque revision'],
[/p_revision is distinct from g\.profile_revision/,'stale write rejected'],
[/set profile_revision=next_revision/,'revision rotation'],
[/s\.access_level=2/,'base level stays 2'],
[/identity_campaign='2026'/,'bound campaign'],
[/identity_visitor_id is not null for share/,'session lock'],
[/where v\.visitor_id=actor for update/,'subject lock'],
[/from beagu_private\.challenge_referral_profiles[\s\S]*?for share/,'earned row lock'],
[/security definer set search_path=''/,'restricted helper search path'],
[/revoke all on function beagu_lv3_private\.lock_earned_v1\(uuid\) from public, anon, authenticated/,'helper not public'],
[/security invoker set search_path=''/,'public RPC invoker'],
[/revoke all on function public\.beagu_lv3_profile_v1\(text,text,uuid,jsonb,jsonb\) from public, anon, authenticated/,'RPC service only'],
[/profile_catalog_v1 enable row level security/,'catalog RLS'],
[/interest_profile_v1 enable row level security/,'profile RLS'],
[/p_input-keys<>'\{\}'::jsonb/,'strict request keys'],
[/p-fields<>'\{\}'::jsonb/,'strict interest keys'],
[/p_offer is distinct from p/,'prediction confirmation guard'],
[/p_input->'consent' is distinct from 'true'::jsonb/,'explicit consent'],
[/p_input->'catalog_version' is distinct from to_jsonb\(p_catalog_version\)/,'catalog revision guard'],
[/p_input->'consent_version' is distinct from to_jsonb\(p_consent_version\)/,'consent revision guard'],
[/REGION_OFFICE_MISMATCH/,'region office link'],
[/if val='null'::jsonb then continue/,'unknown preserved'],
[/if not found then return jsonb_build_object\('error','CATALOG_UNAVAILABLE'\)/,'no default catalog'],
[/p_action not in \('status','catalog','save','withdraw'\)/,'catalog action allowlist'],
[/lock_earned_v1\(actor\)[\s\S]*?g\.visit_count<>2[\s\S]*?profile_catalog_v1 where singleton for share[\s\S]*?if p_action='catalog'/,'catalog after entitlement, revisit and catalog locks'],
[/c\.catalog->>'version' is distinct from c\.catalog_version/,'catalog version consistency'],
[/return jsonb_build_object\('enabled',true,'catalog_version',c\.catalog_version,\s*'consent_version',c\.consent_version,'catalog',c\.catalog\)/,'catalog response only'],
[/current_profile\.catalog_version=c\.catalog_version and current_profile\.consent_version=c\.consent_version/,'obsolete consent/catalog disables Lv3'],
[/case when active then current_profile\.profile else null end/,'stale profile not exposed'],
[/delete from beagu_lv3_private\.visit_gate_v1 v where v\.visitor_id=actor/,'own erasure'],
[/on conflict\(visitor_id\) do update/,'one current profile'],
[/if expiry<=clock_timestamp\(\) then raise exception/,'expiry rollback']
];
for(const [re,label] of checks)assert.match(s,re,label);
assert.doesNotMatch(s,/update\s+public\.beagu_level_sessions/i,'never changes base permission');
assert.doesNotMatch(s,/grant[^;]*on\s+(?:table\s+)?beagu_private\./i,'no existing private-table grants');
assert.doesNotMatch(s,/insert\s+into\s+beagu_lv3_private\.profile_catalog_v1/i,'no synthetic production catalog');
console.log('static candidate storage guards: '+(checks.length+3)+' passed (not SQL execution)');
