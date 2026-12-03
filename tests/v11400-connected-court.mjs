import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createMcpHandler} from '../ai/public-school-mcp-v1.mjs';
const request=(id,method,params)=>({jsonrpc:'2.0',id,method,...(params===undefined?{}:{params})});
const init=request(1,'initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'test',version:'1'}});
const ready={jsonrpc:'2.0',method:'notifications/initialized'};
const call=(id,args,name='search_public_schools')=>request(id,'tools/call',{name,arguments:args});
const run=spawnSync(process.execPath,['ai/local-mcp-server-v1.mjs'],{input:[request(0,'tools/list'),init,ready,request(2,'tools/list'),call(3,{query:'부산 공립 초등학교',limit:2}),call(4,{query:'부산',scope:'level2'}),call(5,{query:'2026 교직문화'}),call(6,{query:'부산',token:'fake-secret'}),call(7,{query:'부산'},'write_school'),call(8,{query:'부산',limit:21}),request(9,'resources/list'),call(10,{query:'부산',limit:1})].map(x=>JSON.stringify(x)).join('\n')+'\n'+'x'.repeat(9000)+'\n'+JSON.stringify(request(11,'ping'))+'\n',encoding:'utf8',timeout:15000});
assert.equal(run.status,0,run.stderr);assert.equal(run.stderr,'');
const rows=run.stdout.trim().split('\n').map(JSON.parse),by=id=>rows.find(x=>x.id===id);
assert.equal(by(0).error.code,-32000);assert.equal(by(1).result.protocolVersion,'2025-11-25');
assert.equal(by(2).result.tools.length,1);assert.equal(by(2).result.tools[0].annotations.readOnlyHint,true);
const b=JSON.parse(by(3).result.content[0].text);
assert.equal(b.scope,'public');assert.equal(b.survey_data_included,false);assert.equal(b.results.length,2);
assert.ok(b.results.every(x=>x.region==='부산'&&x.type==='공립'&&Object.keys(x).sort().join(',')==='id,name,office,region,type'));
for(const i of [4,6,7,8])assert.equal(by(i).error.code,-32602);
assert.equal(by(5).result.isError,true);assert.equal(by(9).error.code,-32601);
assert.equal(by(10).result.isError,undefined);assert.equal(by(11).error,undefined);
assert.equal(rows.find(x=>x.id===null).error.code,-32700);
assert.doesNotMatch(run.stdout,/fake-secret|level2/);
const fake=createMcpHandler(()=>({status:200,body:{scope:'public',source_generated_at:'2026-11-01',match_count:1,survey_data_included:false,results:[{id:'1234567',name:'fixture',region:'부산',office:'test',type:'공립',raw:'PRIVATE_FIXTURE'}],secret:'PRIVATE_FIXTURE'}}));
fake(init);fake(ready);assert.doesNotMatch(JSON.stringify(fake(call(12,{query:'fixture'}))),/PRIVATE_FIXTURE/);
console.log('PASS: real stdio transport, initialization, public directory projection, bounded input, no protected scope or write tools');

const ns='io.modelcontextprotocol/';
const meta={[ns+'protocolVersion']:'2026-07-28',[ns+'clientCapabilities']:{},[ns+'clientInfo']:{name:'fixture-client',version:'1'}};
const modern=(id,method,params={},m=meta)=>request(id,method,{...params,_meta:m});
const msgs=[
 modern(20,'tools/call',{name:'search_public_schools',arguments:{query:'부산 공립 초등학교',limit:2}}),
 modern(21,'server/discover'),
 modern(22,'tools/list'),
 modern(23,'tools/call',{name:'search_public_schools',arguments:{query:'부산',scope:'level2'}}),
 modern(24,'tools/call',{name:'write_school',arguments:{query:'부산'}}),
 modern(25,'tools/call',{name:'search_public_schools',arguments:{query:'2026 교직문화'}}),
 modern(26,'tools/list',{}, {...meta,[ns+'protocolVersion']:'2099-01-01'}),
 modern(27,'tools/list',{}, {[ns+'protocolVersion']:'2026-07-28'}),
 modern(28,'ping'),
 modern(29,'tools/call',{name:'search_public_schools',arguments:{query:'부산',token:'PRIVATE_MODERN_FIXTURE'}}),
 request(30,'tools/list'),
 modern(31,'tools/list',{}, {[ns+'protocolVersion']:'2026-07-28',[ns+'clientCapabilities']:{} }),
 modern(32,'tools/call',{name:'search_public_schools',arguments:{query:'부산',limit:1}}, {...meta,private:'PRIVATE_MODERN_FIXTURE'})
];
const actual=spawnSync(process.execPath,['ai/local-mcp-server-v1.mjs'],{input:msgs.map(x=>JSON.stringify(x)).join('\n')+'\n',encoding:'utf8',timeout:15000});
assert.equal(actual.status,0,actual.stderr);assert.equal(actual.stderr,'');
const out=actual.stdout.trim().split('\n').map(JSON.parse),get=id=>out.find(x=>x.id===id);
assert.equal(out.length,msgs.length);
assert.equal(get(20).result.resultType,'complete');
assert.equal(JSON.parse(get(20).result.content[0].text).results.length,2);
assert.deepEqual(get(21).result.supportedVersions,['2026-07-28','2025-11-25']);
assert.equal(get(21).result._meta[ns+'serverInfo'].name,'beagu-public-school-directory');
assert.equal(get(22).result.tools.length,1);
assert.equal(get(22).result.tools[0].annotations.readOnlyHint,true);
for(const i of [23,24,27,29])assert.equal(get(i).error.code,-32602);
assert.equal(get(25).result.isError,true);assert.equal(get(25).result.resultType,'complete');
assert.equal(get(26).error.code,-32022);
assert.equal(get(28).result.resultType,'complete');
assert.equal(get(30).error.code,-32000);
assert.equal(get(31).result.tools.length,1);
assert.equal(get(32).result.resultType,'complete');
assert.doesNotMatch(actual.stdout,/PRIVATE_MODERN_FIXTURE|level2|fixture-client/);
console.log('PASS: modern stateless stdio, discovery, per-request metadata, result discriminator, version rejection and legacy isolation');
