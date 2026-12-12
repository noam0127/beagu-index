'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),test=require('node:test');
const sql=fs.readFileSync('docs/pages-repair-v20014-install-candidate.sql','utf8');
const edge=fs.readFileSync('docs/pages-repair-release-manager-v16-candidate.ts','utf8');
const worker=fs.readFileSync('scripts/release-manager/worker.py','utf8');
test('incident repair binds original approval, same code and data, private atomic queue',()=>{
 for(const x of ['b73cf32f0a9845dd62524a76e209c73d6e271578','118d4b49475e0a6f56b5d462e39ebeddb3ef6c1d','d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3','f654f04b-cd88-4d48-b9b8-eb0a9b56a169','repair_original_approval_missing','repair_already_recorded','replayed_original_approval','site_release_prod_direct_apply','for update','from public,anon,authenticated','to service_role'])assert.ok(sql.includes(x),x);
 assert.match(sql,/values\('prod_repair','production',s\.production_sha,s\.production_sha,s\.production_version/);
 assert.match(sql,/action not in \('data_refresh','prod_repair'\)/);
 assert.match(sql,/j\.action='prod_repair'.*j\.public_data_blob_sha is distinct from s\.public_data_blob_sha/);
});
test('only new signed worker can claim repair and actual public readback precedes ACK',()=>{
 for(const x of ['approved-v20014-publication-repair-v1','repairPublicTwice','repair_scope_mismatch','repair_publication_unconfirmed','githubWorker(jwt)','job?.action==="prod_repair"','repair_original'])assert.ok((edge+sql).includes(x),x);
 assert.match(edge,/if\(action==="worker_complete"&&await repairPublicTwice\(\)!==REPAIR_SHA\)/);
 assert.match(edge,/if\(!\(await githubWorker\(jwt\)\)\)/);
 assert.ok(worker.includes('repair_protocol="approved-v20014-publication-repair-v1"'));
});
test('persist actual GitHub dispatch response, not only reservation',()=>{
 for(const x of ['dispatch_outcome','dispatch_http_status','dispatch_workflow_run_id','dispatch_result_at'])assert.ok(sql.includes(x)&&edge.includes(x),x);
 assert.ok(edge.includes('2026-03-10'));assert.ok(edge.includes('body?.workflow_run_id'));
 assert.ok(edge.includes('dispatch_auth_invalid')&&edge.includes('dispatch_permission_denied'));
});
