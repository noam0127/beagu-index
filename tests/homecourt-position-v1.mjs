import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync('postit.html','utf8');
assert.match(page,/종료된 서비스입니다/);assert.doesNotMatch(page,/<script\b|<form\b|<iframe\b/);
console.log('PASS retired Post-it cannot execute');
