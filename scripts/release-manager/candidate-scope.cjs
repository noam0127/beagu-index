'use strict';
const assert=require('node:assert/strict');
const verification=/^(tests\/|\.github\/workflows\/|scripts\/release-manager\/|docs\/releases\/|release-info\.json$|release-candidate\.json$|development-roadmap\.json$)/;
function assertScope(scope,paths){
 if(!['verification-only','admin-dispatch-only'].includes(scope))return;
 const admin=new Set(['admin-updates.html','js/beagu-admin-updates-v1.js']);
 for(const p of paths)assert.ok(verification.test(p)||(scope==='admin-dispatch-only'&&admin.has(p)),'unexpected production change: '+p);
}
module.exports={assertScope};
