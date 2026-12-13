'use strict';
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const path = require('node:path');
const {REPO} = require('./ci-v121-policy.cjs');

const workflowPath = '.github/workflows/beagu-release-controller.yml';
// Implementation dependencies reviewed and installed by #811. Manifest updates do not change these.
// Equality supplies provenance; the workflow and archive behavior are independently checked below.
const stagedWorkflow = 'e6c869825a499da94ef17e85a4d6fdc272f2fceb';
const stagedFiles = {
  stage: ['docs/pages-general-staged-worker-candidate.py', '6827737d15469e9b59443eb89da44ffc86b80e03'],
  base: ['scripts/release-manager/worker.py', 'd7c970da3c2b80758ebc20267e6a65b7397fd408'],
  publisher: ['scripts/release-manager/pages-publish-verified.cjs', 'eaf84a7cd5c9f8984e43a1dcd5a75aadaa0767f3'],
};

function runVerifier(bundle, args) {
  return execFileSync('/usr/bin/python3', ['-I', '-B', path.join(__dirname, 'verify-staged-archive.py'), ...args], {
    input: JSON.stringify(bundle), encoding: 'utf8', env: {PATH: '/usr/bin:/bin', LANG: 'C.UTF-8'},
    timeout: 15000, maxBuffer: 1024 * 1024,
  }).trim();
}

async function verifyArchiveController(read) {
  const api = 'https://api.github.com/repos/' + REPO + '/git';
  const ref = await read(api + '/ref/heads/main');
  assert.equal(ref.ref, 'refs/heads/main');
  assert.equal(ref.object?.type, 'commit');
  const head = ref.object.sha;
  assert.match(head, /^[a-f0-9]{40}$/);
  const commit = await read(api + '/commits/' + head);
  assert.equal(commit.sha, head);
  assert.match(commit.tree.sha, /^[a-f0-9]{40}$/);
  const listing = await read(api + '/trees/' + commit.tree.sha + '?recursive=1');
  assert.equal(listing.sha, commit.tree.sha);
  assert.equal(listing.truncated, false, 'incomplete controller tree');

  async function source(file, reviewedSha) {
    const entries = listing.tree.filter(entry => entry.path === file);
    assert.equal(entries.length, 1, 'missing controller dependency: ' + file);
    const entry = entries[0];
    assert.ok(entry.mode === '100644' || entry.mode === '100755', 'not a regular file: ' + file);
    assert.equal(entry.type, 'blob');
    assert.match(entry.sha, /^[a-f0-9]{40}$/);
    if (reviewedSha) assert.equal(entry.sha, reviewedSha, 'review changed staged dependency: ' + file);
    const blob = await read(api + '/blobs/' + entry.sha);
    assert.equal(blob.sha, entry.sha);
    assert.equal(blob.encoding, 'base64');
    const bytes = Buffer.from(blob.content, 'base64');
    assert.equal(bytes.length, blob.size);
    assert.equal(bytes.length, entry.size);
    const actual = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
    assert.equal(actual, entry.sha, 'controller content does not match Git blob');
    return bytes.toString('utf8');
  }

  const workflow = await source(workflowPath);
  const kind = runVerifier({workflow}, ['--classify']);
  if (kind === 'staged') {
    assert.equal(listing.tree.find(entry => entry.path === workflowPath).sha, stagedWorkflow,
      'review changed staged workflow');
    const [stage, base] = await Promise.all([
      source(...stagedFiles.stage), source(...stagedFiles.base), source(...stagedFiles.publisher),
    ]);
    runVerifier({workflow, stage, base}, []);
  } else {
    assert.equal(kind, 'legacy', 'unrecognized archive controller');
  }
  return {head, kind};
}

module.exports = {verifyArchiveController};
