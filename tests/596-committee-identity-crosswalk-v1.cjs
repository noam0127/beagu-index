'use strict';
function runTests(audit,roster,ledger,prior,d,assert){
 let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const bad=f=>{assert.throws(f);n++};
 const run=(rows=d.rows,l=ledger,p=prior,r=roster,date=d.asOf)=>audit(r,rows,l,p,date);
 const x=run();eq(x.rosterCount,16);eq(x.profileCandidateCount,16);eq(x.missing,[]);eq(x.priorArgosAgreement,5);eq(x.candidates.map(a=>a.recordId),['assembly-edu-20251223-1','assembly-edu-20251223-4','assembly-edu-20251223-5']);eq(x.candidates.every(a=>a.matchKind==='NAME_ROLE_ONLY'&&a.recordKind==='observation'&&a.canonicalPersonId===null&&a.recordDate==='2025-12-23'),true);eq(x.canonicalPersonIds,[]);eq(x.officialCurrentCount,null);eq(x.officialVacancies,null);eq(x.publicRows,[]);eq(x.publicationAuthorized,false);
 eq(run(d.rows.slice(1)).missing,[d.rows[0].name]);eq(run([...d.rows].reverse()).candidates,x.candidates);eq(run([]).candidates,[]);
 const patch=v=>d.rows.map((a,j)=>j===0?{...a,...v}:a);
 bad(()=>run(patch({canonicalPersonId:'fake'})));bad(()=>run(patch({sourceAsOf:d.asOf})));bad(()=>run(patch({name:'not-in-roster'})));bad(()=>run(patch({name:d.rows[1].name})));bad(()=>run(patch({secondaryMemberCode:d.rows[1].secondaryMemberCode})));bad(()=>run(patch({secondaryMemberCode:'bad'})));bad(()=>run(patch({argosDeptCd:d.rows[1].argosDeptCd,profileUrl:d.rows[1].profileUrl})));bad(()=>run(patch({profileUrl:'https://example.com/'})));bad(()=>run(patch({profileUrl:d.rows[0].profileUrl+'&deptCd=9770000'})));bad(()=>run(patch({profileUrl:d.rows[0].profileUrl+'&unknown=1'})));bad(()=>run(patch({profileUrl:d.rows[0].profileUrl+'#x'})));bad(()=>run(patch({profileUrl:d.rows[0].profileUrl.replace('argos.nanet.go.kr','fake@argos.nanet.go.kr')})));
 bad(()=>run(d.rows,ledger,[...prior,{name:prior.find(p=>p.kind==='argos').name,kind:'argos',id:'9770000'}]));
 bad(()=>run(d.rows,ledger,prior.map(p=>p.kind==='argos'?{...p,id:'9770000'}:p)));
 bad(()=>run(d.rows,{...ledger,observations:[...ledger.observations,ledger.observations[0]]}));
 bad(()=>run(d.rows,{...ledger,observations:ledger.observations.map(o=>o.id==='assembly-edu-20251223-1'?{...o,observed_on:'2027-01-01'}:o)}));
 bad(()=>run(d.rows,ledger,prior,[...roster,roster[0]]));bad(()=>run(d.rows,ledger,prior,roster,'2026-02-31'));
 return n;
}
const n=runTests(require('../scripts/596-committee-identity-crosswalk-v1.cjs').auditCandidateCrosswalk,require('../docs/596-committee-corroboration-run100.json').sources[0].names,require('../data/public-office-jurisdiction-pilot-v1.json'),require('../docs/596-committee-evidence-run102.json').rows,require('../docs/596-committee-identity-run104.json'),require('node:assert/strict'));
console.log('PASS '+n+' assertions');
