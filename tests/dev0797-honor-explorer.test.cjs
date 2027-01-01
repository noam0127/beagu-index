const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const ctx=vm.createContext({URLSearchParams});vm.runInContext(fs.readFileSync("js/beagu-honor-core-v12310.js","utf8"),ctx);vm.runInContext(fs.readFileSync("js/beagu-honor-explorer-v1.js","utf8"),ctx);
const m=ctx.BeaguHonorExplorerModel,d=m.directory({schema_version:2,count:4,rows:[["A000001","가초등학교","부산","부산광역시동래교육지원청"],["A000002","나초등학교","부산","부산광역시동래교육지원청"],["A000003","가초등학교","강원","강릉교육지원청"],["A000004","국립초등학교","부산","교육부"]]});
assert.equal(m.scope(d,new URLSearchParams("school_id=A000001")).type,"office");
assert.equal(m.scope(d,new URLSearchParams("school_id=A000004")).type,"province");
assert.equal(m.scope(d,new URLSearchParams("hall_scope=office&hall_region=부산&hall_office=교육부")).type,"invalid");
assert.equal(m.search(d,"가초등학교").filter(s=>s.schoolId).length,2);
assert.equal(m.search(d,"부산 가초등학교").filter(s=>s.schoolId).length,1);
assert.ok(m.search(d,"부산 동래").some(s=>s.type==="office"));
assert.equal(m.search(d,"전국")[0].type,"national");
assert.equal(m.medals(d.schools,id=>({complete:true,count:Number(id.slice(-1))-1})).map(g=>g.length).join(","),"1,1,1,1,0");
assert.equal(m.medals(d.schools,()=>({complete:false,count:0})),null);
assert.equal(new Set(m.sample(Array.from({length:20},(_,i)=>i),10,()=>.5)).size,10);
assert.equal(m.sample([1,2],10).length,2);
const snap={scope:"verified_complete",categories:Object.fromEntries(m.keys.map(k=>[k,[{schoolId:"A000003",schoolName:"가초등학교",rank:1,value:100},{schoolId:"A000001",schoolName:"가초등학교",rank:2,value:80}]]))};
assert.equal(m.trophies(d,{type:"province",region:"부산"},snap).total.rows[0].rank,2);
assert.equal(m.trophies(d,{type:"national"},snap).total.rows.length,2);
assert.equal(m.trophies(d,{type:"national"},{scope:"partial"}),null);
assert.throws(()=>m.directory({schema_version:2,count:1,rows:[]}));
assert.match(fs.readFileSync("honor-hall.html","utf8"),/id="honor-explorer"/);
console.log("DEV-0797 model and HTML checks PASS");

const U=require("../js/unified-discovery-v1.js");
const duplicateDirectory=new Map([["A000001",{id:"A000001",name:"가초등학교",region:"부산",office:"동래교육지원청"}],["A000002",{id:"A000002",name:"가초등학교",region:"강원",office:"강릉교육지원청"}]]);
const duplicateRows=U.candidatesFromDirectory(duplicateDirectory,"가초").filter(x=>x.type==="school");
assert.equal(duplicateRows.length,2);assert.equal(new Set(duplicateRows.map(x=>x.schoolId)).size,2);assert.ok(duplicateRows.every(x=>x.ambiguous));
assert.equal(m.inScope({region:"재외한국학교"},{type:"national"}),false);assert.equal(m.inScope({region:"부산"},{type:"national"}),true);
const html=fs.readFileSync("honor-hall.html","utf8");const ids=["honor-search-panel","honor-live","honor-explorer","honor-guide"].map(s=>html.indexOf('id="'+s+'"'));assert.ok(ids.every((n,i)=>n>=0&&(!i||n>ids[i-1])));
// v20270101 명예의 전당 정리: 지역·교육지원청 섹션은 region-honor-hall.html 탭으로 옮겼다.
assert.doesNotMatch(html,/id="honor-collective-(province|office)"/);
assert.doesNotMatch(html,/honor-first-participation/);
assert.ok(html.indexOf("js/beagu-first-participation-v1.js")>=0&&html.indexOf("js/beagu-first-participation-v1.js")<html.indexOf("js/beagu-honor-item-guide-v12603.js"));
assert.match(html,/data-region-honor-tab="national"/);
// v2.02.28i #114: 최상단 「대한민국 역대참여율훈장」 집단 요약 상자(hex-scope-summary) 삭제 — explorer는 더 이상 scope summary를 그리지 않는다.
{const explorer=fs.readFileSync("js/beagu-honor-explorer-v1.js","utf8");assert.doesNotMatch(explorer,/scopeBadge|hex-scope-summary/);assert.match(explorer,/host\.append\(nav,heading,status,el\("h3","","역대참여율훈장"\)/);}
console.log("DEV-0799 combined model checks PASS");

for(const [region,official] of Object.entries({서울:"서울특별시",부산:"부산광역시",대구:"대구광역시",인천:"인천광역시",광주:"광주광역시",대전:"대전광역시",울산:"울산광역시",세종:"세종특별자치시",경기:"경기도",강원:"강원특별자치도",충북:"충청북도",충남:"충청남도",전북:"전북특별자치도",전남:"전라남도",경북:"경상북도",경남:"경상남도",제주:"제주특별자치도"})){
 const source=m.directory({schema_version:2,count:1,rows:[["A000001","검증초등학교",region,"검증교육지원청"]]});
 const match=m.search(source,official+"교육청");assert.equal(match[0]?.type,"province");assert.equal(match[0]?.region,region);
}
assert.equal(m.search(d,"대한민국평균")[0].type,"national");
assert.ok(m.search(d,"부산 · 동래").some(r=>r.type==="office"));
assert.equal((html.match(/data-collective-placeholder/g)||[]).length,0);
console.log("DEV-0799 province aliases and visible loading states PASS");
