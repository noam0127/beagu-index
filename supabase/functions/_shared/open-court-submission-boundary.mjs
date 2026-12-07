// Server-only publication policy. Bind only to a trusted, private transactional ledger.
const interval = 1000;
const evidenceWait = () => ({status: 'AWAITING_SUBMISSION_EVIDENCE'});
const opaque = value => typeof value === 'string' && value.trim().length > 0;

class PublicationDeferred extends Error {}

// The authority serializes attempts on one approved edition under one DB transaction.
// It certifies first valid logical submissions, their immutable ordering, and historical
// membership at the cutoff. Public request fields and school-level counts cannot supply it.
export async function processOpenCourtSubmissionBoundary(authority) {
  if (typeof authority?.transaction !== 'function') return evidenceWait();
  try {
    return await authority.transaction(async tx => {
      const locked = await tx.lockApprovedCheckpoint();
      const checkpoint = locked?.checkpoint;
      if (!opaque(locked?.approvedEdition) || checkpoint?.edition !== locked.approvedEdition ||
          !opaque(checkpoint.cursor) || !Number.isSafeInteger(checkpoint.total) || checkpoint.total < 0) {
        return evidenceWait();
      }

      // Keep absolute boundaries when importing a certified historical edition, e.g. 1500 -> 2000.
      const target = checkpoint.total - checkpoint.total % interval + interval;
      if (!Number.isSafeInteger(target)) return evidenceWait();
      const needed = target - checkpoint.total;
      const window = await tx.readVerifiedWindow({checkpoint, limit: needed});
      if (!window || window.edition !== checkpoint.edition || window.baseCursor !== checkpoint.cursor ||
          window.baseTotal !== checkpoint.total || !opaque(window.snapshot) ||
          !Array.isArray(window.entries) || window.entries.length > needed) return evidenceWait();

      const keys = new Set();
      const cursors = new Set([checkpoint.cursor]);
      for (const [offset, entry] of window.entries.entries()) {
        if (!opaque(entry?.key) || keys.has(entry.key) || !opaque(entry.cursor) || cursors.has(entry.cursor) ||
            entry.total !== checkpoint.total + offset + 1) return evidenceWait();
        keys.add(entry.key);
        cursors.add(entry.cursor);
      }
      if (window.entries.length < needed) return {status: 'BELOW_SUBMISSION_BOUNDARY'};

      const boundary = {cursor: window.entries.at(-1).cursor, total: target};
      // Rebuild only through this cutoff. Recheck current consent, holds and expected edition
      // in the existing registration path. Throwing must roll back registration and cursor together.
      const registered = await tx.publishThrough({expectedEdition: locked.approvedEdition, snapshot: window.snapshot, boundary});
      if (registered?.held === true) throw new PublicationDeferred();
      if (!opaque(registered?.edition) || registered.edition === locked.approvedEdition) {
        throw new Error('SUBMISSION_BOUNDARY_REGISTRATION_UNCONFIRMED');
      }
      const saved = await tx.bindCheckpoint({previous: checkpoint, edition: registered.edition, boundary});
      if (saved !== true) throw new Error('SUBMISSION_BOUNDARY_CHECKPOINT_CONFLICT');
      return {status: 'PUBLISHED', total: target};
    });
  } catch (error) {
    if (error instanceof PublicationDeferred) return {status: 'PUBLICATION_HELD'};
    throw error;
  }
}
