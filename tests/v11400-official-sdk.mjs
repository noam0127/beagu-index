import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/client';
import {StdioClientTransport} from '@modelcontextprotocol/client/stdio';
for(const [mode,era] of [[{pin:'2025-11-25'},'legacy'],[{pin:'2026-07-28'},'modern'],['auto','modern']]){
 const client=new Client({name:'beagu-sdk-ci',version:'1.0.0'},{versionNegotiation:{mode,probe:{timeoutMs:10000,maxRetries:0}}});
 const transport=new StdioClientTransport({command:process.execPath,args:['ai/local-mcp-server-v1.mjs'],stderr:'pipe'});
 try{
  await client.connect(transport);
  assert.equal(client.getProtocolEra(),era);
  const listing=await client.listTools();
  assert.equal(listing.tools.length,1);
  assert.equal(listing.tools[0].name,'search_public_schools');
  assert.equal(listing.tools[0].annotations.readOnlyHint,true);
  const result=await client.callTool({name:'search_public_schools',arguments:{query:'부산 공립 초등학교',limit:2}});
  assert.notEqual(result.isError,true);
  const b=JSON.parse(result.content[0].text);
  assert.equal(b.scope,'public');assert.equal(b.survey_data_included,false);
  assert.equal(b.results.length,2);
  assert.ok(b.results.every(x=>x.region==='부산'&&x.type==='공립'&&Object.keys(x).sort().join(',')==='id,name,office,region,type'));
  const denied=await client.callTool({name:'search_public_schools',arguments:{query:'2026 교직문화'}});
  assert.equal(denied.isError,true);
  await assert.rejects(()=>client.callTool({name:'search_public_schools',arguments:{query:'부산',scope:'level2',token:'PRIVATE_SDK_FIXTURE'}}));
  await assert.rejects(()=>client.callTool({name:'write_school',arguments:{query:'부산'}}));
  console.log('PASS official SDK 2.4.0',JSON.stringify(mode),era);
 }finally{await client.close();}
}
