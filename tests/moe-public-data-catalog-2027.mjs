import {auditMoeMetadata} from '../scripts/audit-moe-public-data-catalog.mjs';
function tests(){
 const d={"목록키":"15000001","목록유형":"FILE","목록명":"교육부 자료","제공기관코드":"P1","제공기관":"교육부"};
 const a={...d,"목록키":"15000002","목록유형":"API"};
 const e={...d,"목록키":"15000003","제공기관코드":"P2","제공기관":"교육기관"};
 const o={...d,"목록키":"15000004","목록명":"교육부 관련 자료","제공기관코드":"P3","제공기관":"다른기관"};
 const rows=[d,a,e,o];
 const scope={officialSnapshotVerified:true,completeSnapshot:true,providerRosterVerified:true,sourceUrl:"https://example.org/catalog",version:"TEST",sha256:"a".repeat(64),expectedRows:4,providers:[{code:"P1",name:"교육부",scope:"direct"},{code:"P2",name:"교육기관",scope:"expanded"}]};
 let n=0;const check=(x,m)=>{if(!x)throw Error(m);n++};const run=(r=rows,s=scope)=>auditMoeMetadata(r,s);
 const x=run();check(x.status==="snapshot-inventory-only"&&x.directCount===2&&x.expandedCount===1,"direct+expanded");
 check(x.coverage===null&&x.entries.every(r=>!r.originalsAcquired&&!r.reportEligible),"not learning claims");
 check(!x.entries.some(r=>r.id==="15000004"),"keyword not scope");
 check(run(rows.slice(1)).status==="withheld","truncated");
 check(run([d,d,e,o]).status==="withheld","duplicate");
 check(run([d,{...a,"제공기관":"오류"},e,o]).status==="withheld","conflict");
 check(run([d,{...a,"제공기관코드":"OTHER"},e,o]).status==="withheld","unmapped MOE");
 check(run(rows,{...scope,officialSnapshotVerified:false}).status==="withheld","unverified snapshot");
 check(run(rows,{...scope,completeSnapshot:false}).status==="withheld","unverified complete");
 check(run(rows,{...scope,providerRosterVerified:false}).status==="withheld","unverified providers");
 check(run(rows,{...scope,sha256:"missing"}).status==="withheld","missing hash");
 check(run(rows,{...scope,providers:[...scope.providers,scope.providers[0]]}).status==="withheld","duplicate provider");
 check(run(rows,{...scope,providers:scope.providers.map(p=>({...p,scope:"expanded"}))}).status==="withheld","no ministry");
 check(run([d,{...a,"목록명":""},e,o]).status==="withheld","blank title");
 check(run([d,{...a,"목록키":d["목록키"]},e,o]).directCount===2,"file/API separately typed");
 check(run(rows,{...scope,providers:[{code:"P1",name:"교육부",scope:"direct"}]}).expandedCount===0,"expanded not silently included");
 check(run(rows.map(r=>({...r,"관리부서 전화번호":"synthetic"}))).entries.every(r=>!("관리부서 전화번호" in r)),"unneeded field not copied");
 return n;
}
console.log('MOE catalog: '+tests()+' cases passed');
