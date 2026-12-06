'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
// Only a reviewed local classic script cache key may vary. Preserve every
// other byte, script attributes, ordering, and the single-reference rule.
function normalizeScriptCacheKey(html,asset,expectedKey){
 assert.match(asset,/^js\/[A-Za-z0-9._-]+\.js$/);
 assert.match(expectedKey,/^[A-Za-z0-9][A-Za-z0-9_-]*$/);
 const escaped=asset.replaceAll('.','\\.');
 const reference=new RegExp('<script src="'+escaped+'\\?v=([A-Za-z0-9][A-Za-z0-9_-]*)"></script>','g');
 const matches=[...html.matchAll(reference)];
 assert.equal(matches.length,1,'expected exactly one local versioned script: '+asset);
 const all=new RegExp('\\bsrc\\s*=\\s*["\'](?:\\./|/)?'+escaped+'(?=[?"\'])','gi');
 assert.equal([...html.matchAll(all)].length,1,'ambiguous local script: '+asset);
 assert.ok(fs.statSync(asset).isFile(),'missing local script: '+asset);
 return html.replace(reference,'<script src="'+asset+'?v='+expectedKey+'"></script>');
}
module.exports={normalizeScriptCacheKey};
