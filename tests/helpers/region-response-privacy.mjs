// Run after exporting both public region snapshots, before calculating their release hashes.
// Use --write to sanitize the snapshots or --check to fail without writing or logging rows.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const marker = 'protected-v1';
const safeSchools = n => Number.isSafeInteger(n) && n >= 2;
const positive = n => Number.isSafeInteger(n) && n > 0;

// Work on a copy so a failed validation never partially changes a source object.
export function sanitizeRegionResponses(directory, questions) {
  const [dir, qs] = structuredClone([directory, questions]);
  if (qs[2026].value_columns.join() !== 'mean,mean_label,n_schools,n_answered,n_responses,low_sample'
      || qs[2026].option_columns.join() !== 'label,share_pct,count') {
    throw Error('Unrecognized question schema');
  }
  const regions = new Map(dir.regions.map(r => [r.region_key, r]));
  if (regions.size !== dir.regions.length) throw Error('Duplicate region key');
  function province(key) {
    const r = regions.get(key);
    if (r?.scope === 'national' || r?.scope === 'sido') return null;
    if (r?.scope !== 'office' || !r.sido) throw Error('Unmapped office');
    return r.sido;
  }
  // Keep the checked, multi-school national and provincial totals. A future
  // single-school parent needs a new suppression plan for its entire hierarchy.
  function checkedArea(key, schools) {
    const area = province(key);
    if (!area && !safeSchools(schools)) throw Error('Unsafe upper-tier aggregate');
    return area;
  }

  // n_schools in the directory describes the domain survey, not each question.
  // Inspect each question row independently and retain only the original school
  // denominators. An option group without a corresponding row has no safe basis.
  const rows = qs[2026].questions.flatMap(q => q.rows);
  const counts = new Map();
  const multiSchool = new Set();
  const protectedProvinces = new Set();
  const singleOfficeProvinces = new Set();
  for (const row of rows) {
    for (const key of Object.keys(row.options ?? {})) {
      if (!Object.hasOwn(row.values, key)) throw Error('Orphan option group');
    }
    for (const [key, v] of Object.entries(row.values)) {
      if (!Array.isArray(v) || v.length !== 6) throw Error('Invalid question row');
      if (!checkedArea(key, v[2])) continue;
      if (safeSchools(v[2])) {
        multiSchool.add(key);
      } else {
        if (!counts.has(key)) counts.set(key, new Set());
        for (const n of [v[3], v[4]]) if (positive(n)) counts.get(key).add(n);
      }
    }
  }
  for (const key of counts.keys()) {
    if (!multiSchool.has(key)) singleOfficeProvinces.add(province(key));
  }

  let groups = 0, entries = 0;
  for (const row of rows) {
    const affected = new Set(singleOfficeProvinces);
    for (const [key, v] of Object.entries(row.values)) {
      const area = province(key);
      if (!area) continue;
      // A repeated denominator in another row of the same office can disclose
      // the hidden count. Already masked cells also protect their sibling offices.
      if (!safeSchools(v[2]) || v[3] == null || v[4] == null
          || counts.get(key)?.has(v[3]) || counts.get(key)?.has(v[4])) {
        affected.add(area);
      }
    }
    for (const [key, v] of Object.entries(row.values)) {
      const area = province(key);
      if (!affected.has(area)) continue;
      // Complementary suppression keeps the provincial total from revealing
      // one omitted office. Rates, means and low_sample can encode the same n.
      protectedProvinces.add(area);
      row.values[key] = [null, null, v[2], null, null, null];
      if (row.options) delete row.options[key];
    }
    for (const options of Object.values(row.options ?? {})) {
      groups++;
      entries += options.length;
    }
  }
  if (qs.counts?.[2026]) Object.assign(qs.counts[2026], {option_groups: groups, option_entries: entries});
  for (const [key, r] of regions) {
    if (!r.domain2026) continue;
    const area = checkedArea(key, r.domain2026.n_schools);
    if (area && !multiSchool.has(key)) protectedProvinces.add(area);
  }
  for (const [key, r] of regions) {
    if (r.domain2026 && protectedProvinces.has(province(key))) r.domain2026.n_respondents = null;
  }

  // Older reports store the same per-question shares in two places. Protect
  // both the full distribution and its directory indicator, including peers.
  for (const year of [2023, 2024, 2025]) {
    const affected = new Set();
    const cells = [];
    function collect(key, id, cell, summary) {
      const area = checkedArea(key, cell.n_schools);
      if (!area) return;
      const group = JSON.stringify([area, id]);
      if (!safeSchools(cell.n_schools)) affected.add(group);
      cells.push({group, cell, summary});
    }
    const survey = year === 2025 ? qs[2025] : qs['2023_2024'][year];
    for (const q of survey.questions) {
      for (const [key, cell] of Object.entries(q.regions)) collect(key, q.question_id, cell, false);
    }
    for (const [key, r] of regions) {
      const summary = year === 2025 ? r.summary2025 : r.summary2023_2024?.[year];
      for (const cell of summary?.indicators ?? []) collect(key, cell.question_id, cell, true);
    }
    for (const {group, cell, summary} of cells) {
      if (!affected.has(group)) continue;
      if (summary) {
        cell.mode_option = cell.share_pct = null;
        delete cell.fallback;
      } else {
        cell.option_count = null;
        cell.options = [];
      }
    }
  }
  dir.school_response_counts = qs.school_response_counts = marker;
  return {directory: dir, questions: qs};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const mode = process.argv[2];
    if (!['--check', '--write'].includes(mode)) throw Error('Invalid mode');
    const paths = ['directory', 'questions'].map(part =>
      new URL('../../data/public-compare-region-' + part + '-v1.json', import.meta.url));
    const input = paths.map(p => JSON.parse(readFileSync(p, 'utf8')));
    const {directory, questions} = sanitizeRegionResponses(...input);
    const output = [directory, questions].map(obj => JSON.stringify(obj));
    if (mode === '--write') paths.forEach((p, i) => writeFileSync(p, output[i]));
    else if (input.some((obj, i) => JSON.stringify(obj) !== output[i])) throw Error('Unsafe archive');
    console.log('Region response privacy OK');
  } catch {
    // Never echo parser input or cell values in logs.
    console.error('Region response privacy failed. Check both exports and run --write before --check.');
    process.exitCode = 1;
  }
}
