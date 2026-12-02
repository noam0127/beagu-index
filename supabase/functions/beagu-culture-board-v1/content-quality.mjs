// v1.17.00 candidate: pure, fail-closed policy. No database or network access.
// Caller must enforce existing access controls before returning any content.
export function contentVisibility(row, authorized = false) {
  const closed = { menu: false, direct: false, agent: false, featured: false };
  if (authorized !== true || row?.status !== 'published' || row?.quality_verified !== true) return closed;
  const grade = row.quality_grade;
  if (grade === 'S') return { menu: true, direct: true, agent: true, featured: true };
  if (grade === 'A') return { menu: true, direct: true, agent: true, featured: false };
  if (grade === 'B') return { menu: false, direct: true, agent: true, featured: false };
  return closed;
}

// Lists must filter at the database query, before pagination. These values are
// candidates for a later schema/API change; do not use on the current live DB.
export function allowedQualityGrades(surface) {
  if (surface === 'menu') return ['S', 'A'];
  if (surface === 'direct' || surface === 'agent') return ['S', 'A', 'B'];
  if (surface === 'featured') return ['S'];
  return [];
}
