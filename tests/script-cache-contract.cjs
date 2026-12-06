'use strict';
const assert=require('node:assert/strict');
const {normalizeScriptCacheKey:n}=require('./helpers/script-cache-contract.cjs');
const path='js/statistics-compare.js',tag=k=>'<script src="'+path+'?v='+k+'"></script>',normalize=h=>n(h,path,'canonical');
for(const k of ['1290800-r2','13105-wise','future_r9','abc123'])assert.equal(normalize('before\n'+tag(k)+'\nafter'),'before\n'+tag('canonical')+'\nafter');
for(const h of ['',tag(''),tag('v1')+tag('v2'),tag('v1')+'<script src="'+path+'"></script>',tag('v1')+'<script src="/'+path+'?v=other"></script>',tag('v1').replace(path,'https://evil.example/'+path),tag('v1').replace('></script>',' defer></script>'),tag('v1').replace('></script>','>alert(1)</script>')])assert.throws(()=>normalize(h));
assert.throws(()=>n('<script src="js/nonexistent-ci-asset.js?v=1"></script>','js/nonexistent-ci-asset.js','canonical'));
console.log('PASS reviewed local cache-key normalization, missing/duplicate/wrong-script/attribute rejection');
