'use strict';
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {verifyArchiveController} = require('../scripts/release-manager/archive-controller-evidence.cjs');

// The release gate already checks out full repository history. Replay the real
// trusted git objects offline, including the previous and current normal publishers.
const current = '21737b5ad6523c0bae0121d0837ded95b76ab9b1';
const predecessor = 'df0d5946344c2915aa4c1b60ab7d96c3c961ed19';
const original = '7f16abf45bbfed06275f229aa79e28bc486fdc62';
const git = (...args) => execFileSync('git', args);
const paths = ['.github/workflows/beagu-release-controller.yml', 'docs/pages-general-staged-worker-candidate.py',
               'scripts/release-manager/worker.py', 'scripts/release-manager/pages-publish-verified.cjs'];

function offlineRepository(head, alter = () => {}) {
  const tree = git('rev-parse', head + '^{tree}').toString().trim();
  let lookups = 0;
  return async url => {
    const root = 'https://api.github.com/repos/noam0127/beagu-index/git/';
    assert.ok(url.startsWith(root));
    const route = url.slice(root.length);
    let response;
    if (route === 'ref/heads/main') {
      assert.equal(++lookups, 1, 'main is resolved exactly once');
      response = {ref:'refs/heads/main', object:{type:'commit', sha:head}};
    } else if (route === 'commits/' + head) {
      response = {sha:head, tree:{sha:tree}};
    } else if (route === 'trees/' + tree + '?recursive=1') {
      const entries = git('ls-tree', '-l', head, ...paths).toString().trim().split('\n').map(line => {
        const [mode, type, sha, size, path] = line.split(/\s+/);
        return {mode, type, sha, size:Number(size), path};
      });
      response = {sha:tree, tree:entries, truncated:false};
    } else {
      assert.match(route, /^blobs\/[a-f0-9]{40}$/);
      const sha = route.slice('blobs/'.length);
      const content = git('cat-file', 'blob', sha);
      response = {sha, encoding:'base64', size:content.length, content:content.toString('base64')};
    }
    alter(route, response);
    return response;
  };
}

async function main() {
  for (const [commit, kind] of [[original, 'legacy'], [predecessor, 'legacy'], [current, 'staged']]) {
    assert.deepEqual(await verifyArchiveController(offlineRepository(commit)), {head:commit, kind});
  }
  const alterEntry = fn => (route, response) => {
    if (route.startsWith('trees/')) fn(response);
  };
  const cases = [
    alterEntry(r => { r.truncated = true; }),
    alterEntry(r => { r.tree.find(e => e.path === paths[1]).mode = '120000'; }),
    alterEntry(r => { r.tree = r.tree.filter(e => e.path !== paths[1]); }),
    alterEntry(r => { r.tree.find(e => e.path === paths[2]).sha = 'a'.repeat(40); }),
    alterEntry(r => { r.tree.find(e => e.path === paths[3]).sha = 'a'.repeat(40); }),
    (route, r) => { if (route.startsWith('blobs/')) r.content = Buffer.from('changed').toString('base64'); },
  ];
  for (const change of cases) await assert.rejects(verifyArchiveController(offlineRepository(current, change)));
  console.log('PASS immutable publisher lookup, inline and staged archival behavior, missing/changed evidence');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
