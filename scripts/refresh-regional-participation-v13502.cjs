'use strict';
// Offline candidate updater. No DB credentials, network, scheduler or deployment.
const names=["서울","부산","대구","인천","광주","대전","울산","세종","경기","강원","충북","충남","전북","전남","경북","경남","제주"],scope="registered_2026_public_school_presence_operating_directory_v1";
const query = `WITH roster AS MATERIALIZED (
  SELECT p->'schoolIds' AS school_ids
  FROM (SELECT survey_detail_v1->'participation2026' AS p
        FROM public.beagu_home_cumulative_stats WHERE id=1) AS source
  WHERE p->>'scope'='public_valid_school_participation_v1'
    AND p->>'status'='complete' AND p->'year'='2026'::jsonb
    AND jsonb_typeof(p->'schoolIds')='array'
    AND jsonb_typeof(p->'revision')='string'
    AND p->>'revision'=md5((p->'schoolIds')::text)
), ids AS (
  SELECT member #>> '{}' AS id, jsonb_typeof(member) AS kind
  FROM roster CROSS JOIN LATERAL jsonb_array_elements(school_ids) AS members(member)
), dir AS (
  SELECT school_id::text AS id, sido_standard AS region
  FROM public.schools WHERE school_kind='초등학교' AND status='운영'
), regions AS (
  SELECT region, count(*) AS denominator,
         count(*) FILTER (WHERE id IN (SELECT id FROM ids)) AS numerator
  FROM dir GROUP BY region
)
SELECT jsonb_build_object(
  'query_as_of',to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'roster_verified',(SELECT count(*)=1 FROM roster),
  'roster_total',(SELECT count(*) FROM ids),
  'roster_distinct',(SELECT count(DISTINCT id) FROM ids),
  'roster_invalid',(SELECT count(*) FROM ids WHERE kind<>'string' OR id !~ '^[A-Z0-9]{7}$'),
  'unmatched',(SELECT count(*) FROM ids WHERE NOT EXISTS(SELECT 1 FROM dir WHERE dir.id=ids.id)),
  'directory_total',(SELECT count(*) FROM dir),
  'directory_distinct',(SELECT count(DISTINCT id) FROM dir),
  'regions',(SELECT jsonb_agg(to_jsonb(regions) ORDER BY region) FROM regions)
) AS result;`;

function normalize(input) {
  const value = Array.isArray(input) && input.length === 1 ? input[0]?.result : input;
  const integer = n => Number.isSafeInteger(n) && n >= 0;
  const iso = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)
    && Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s;
  if (!value || !iso(value.query_as_of) || !integer(value.roster_total)
      || value.roster_total !== value.roster_distinct || value.roster_invalid !== 0 || value.unmatched !== 0
      || !integer(value.directory_total) || value.directory_total !== value.directory_distinct
      || !Array.isArray(value.regions) || value.regions.length !== names.length) {
    throw Error('unverified aggregate');
  }

  // Old exports have no proof field. Only previously valid nonempty exports are compatible.
  if ((value.roster_total === 0 || Object.hasOwn(value, 'roster_verified')) && value.roster_verified !== true) {
    throw Error('unverified roster');
  }
  const byRegion = new Map(value.regions.map(row => [row.region, row]));
  const regions = names.map(region => {
    const row = byRegion.get(region);
    if (!row || !integer(row.numerator) || !integer(row.denominator) || row.denominator === 0
        || row.numerator > row.denominator) throw Error('invalid regional count');
    return { region, schools: row.numerator, eligible: row.denominator };
  });
  if (regions.reduce((sum, row) => sum + row.schools, 0) !== value.roster_total
      || regions.reduce((sum, row) => sum + row.eligible, 0) !== value.directory_total) throw Error('totals mismatch');
  return { schema: 1, year: 2026, scope, asOf: value.query_as_of, regions };
}
function updateHTML(html,data){const re=/(<script type="application\/json" id="tc-region-map-data">)([^<]+)(<\/script>)/g;const matches=[...html.matchAll(re)];if(matches.length!==1)throw Error("aggregate anchor missing or duplicated");const old=JSON.parse(matches[0][2]);if(old.schema!==1||old.scope!==scope||old.year!==2026||!Number.isFinite(Date.parse(old.asOf))||Date.parse(data.asOf)<Date.parse(old.asOf))throw Error("stale or incompatible aggregate");if(JSON.stringify(old.regions)===JSON.stringify(data.regions))return html;if(Date.parse(data.asOf)===Date.parse(old.asOf))throw Error("same timestamp conflict");return html.replace(re,(_,a,b,c)=>a+JSON.stringify(data)+c)}
module.exports={query,normalize,updateHTML};
if(require.main===module){const fs=require('node:fs'),path=require('node:path');const [mode,input,target='survey.html']=process.argv.slice(2);if(mode==='--sql'){console.log(query);}else{if(!['--check','--write'].includes(mode)||!input)throw Error('Usage: node scripts/refresh-regional-participation-v13502.cjs --sql | --check|--write aggregate.json [survey.html]');const file=path.resolve(target);if(path.basename(file)!=='survey.html')throw Error('invalid target');const original=fs.readFileSync(file,'utf8'),next=updateHTML(original,normalize(JSON.parse(fs.readFileSync(input,'utf8'))));if(mode==='--write'&&next!==original){const temp=file+'.region-refresh.tmp';fs.writeFileSync(temp,next,{flag:'wx'});fs.renameSync(temp,file);}console.log(next===original?'UNCHANGED':'VALIDATED UPDATE '+(mode==='--write'?'WRITTEN':'AVAILABLE'));}}
