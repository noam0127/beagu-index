import test from 'node:test';
import assert from 'node:assert/strict';
import { contentVisibility, allowedQualityGrades } from './content-quality.mjs';
const closed = { menu: false, direct: false, agent: false, featured: false };
const row = grade => ({ status: 'published', quality_grade: grade, quality_verified: true });
for (const [grade, expected] of [
  ['S', { menu: true, direct: true, agent: true, featured: true }],
  ['A', { menu: true, direct: true, agent: true, featured: false }],
  ['B', { menu: false, direct: true, agent: true, featured: false }],
  ['C', closed], [null, closed], ['invalid', closed]
]) {
  test(`grade ${grade}`, () => assert.deepEqual(contentVisibility(row(grade), true), expected));
}
test('unverified and legacy rows fail closed', () => {
  for (const value of [false, null, undefined, 'true', 1]) {
    assert.deepEqual(contentVisibility({ ...row('S'), quality_verified: value }, true), closed);
  }
  assert.deepEqual(contentVisibility({ status: 'published' }, true), closed);
});
test('draft, rejected, deleted and missing status fail closed', () => {
  for (const status of ['draft', 'rejected', 'deleted', undefined]) {
    assert.deepEqual(contentVisibility({ ...row('S'), status }, true), closed);
  }
});
test('existing access restriction overrides all grades', () => {
  for (const grade of ['S', 'A', 'B', 'C']) {
    assert.deepEqual(contentVisibility(row(grade), false), closed);
    assert.deepEqual(contentVisibility(row(grade)), closed);
    assert.deepEqual(contentVisibility(row(grade), 'true'), closed);
  }
});
test('same direct and agent visibility, no user-agent input', () => {
  for (const grade of ['S', 'A', 'B', 'C', undefined]) {
    const policy = contentVisibility(row(grade), true);
    assert.equal(policy.direct, policy.agent);
  }
});
test('query grade lists agree with visibility', () => {
  for (const surface of ['menu', 'direct', 'agent', 'featured']) {
    for (const grade of ['S', 'A', 'B', 'C']) {
      assert.equal(allowedQualityGrades(surface).includes(grade), contentVisibility(row(grade), true)[surface]);
    }
  }
  assert.deepEqual(allowedQualityGrades('unknown'), []);
});
