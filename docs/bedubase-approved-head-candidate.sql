-- DEV-0713 REVIEW ONLY. Do not apply to Supabase or production.
-- Requires separate explicit approval of storage, publisher authorization,
-- least-privilege roles and a trusted authoritative primary connection.
-- No grants, seed, source import, API, Realtime publication or deployment.
CREATE SCHEMA bedubase_private;
REVOKE ALL ON SCHEMA bedubase_private FROM PUBLIC;
CREATE TABLE bedubase_private.approved_head (
  slot smallint PRIMARY KEY CHECK (slot = 1),
  revision bigint NOT NULL CHECK (revision BETWEEN 0 AND 9007199254740991),
  digest text NOT NULL CHECK (digest ~ '^[a-f0-9]{64}$'),
  approved_export jsonb NOT NULL CHECK (
    jsonb_typeof(approved_export) = 'object'
    AND approved_export ?& ARRAY['revision','checkedAt','rows']
    AND approved_export - ARRAY['revision','checkedAt','rows'] = '{}'::jsonb
    AND approved_export->'revision' = to_jsonb(revision)
    AND jsonb_typeof(approved_export->'checkedAt') = 'number'
    AND CASE WHEN jsonb_typeof(approved_export->'rows') = 'array'
      THEN jsonb_array_length(approved_export->'rows') <= 2000 ELSE false END
  ),
  -- Derived atomically from the export; not independently writable.
  -- Watcher needs only slot, revision, digest and checked_at.
  checked_at text GENERATED ALWAYS AS (approved_export->>'checkedAt') STORED
);
REVOKE ALL ON TABLE bedubase_private.approved_head FROM PUBLIC;
ALTER TABLE bedubase_private.approved_head ENABLE ROW LEVEL SECURITY;
-- No runtime access until explicit narrowly scoped role grants and policies
-- are reviewed. Candidate watcher: schema USAGE, column SELECT on slot,
-- revision,digest,checked_at and SELECT RLS policy for slot=1. No table-wide
-- SELECT, export column, publisher membership, BYPASSRLS or ownership.
-- No direct client role; never expose this table through API.
-- Optional transaction-bound invalidation hint: no record ID, content,
-- revision, user identity or raw data; recipients must recheck authority.
-- Notifications may be missed or delayed. They cannot grant access.
CREATE FUNCTION bedubase_private.hint_approved_head_changed()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('bedubase_approval_changed', 'changed');
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION bedubase_private.hint_approved_head_changed() FROM PUBLIC;
CREATE TRIGGER approved_head_changed AFTER UPDATE ON bedubase_private.approved_head
FOR EACH ROW EXECUTE FUNCTION bedubase_private.hint_approved_head_changed();
-- SQL constraints only check structural invariants, not real consent or the
-- canonical digest. Trusted publisher validates the projection before CAS;
-- reader recomputes its digest. Explicit provisioning of the initial head,
-- permission policies, primary-only executor, freshness/lease protocol,
-- role/transaction/log privacy and notification subscriber remain separate.
