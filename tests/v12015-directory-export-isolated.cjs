'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const snapshotPath='data/public-compare-school-directory-v1.json';
const snapshot=JSON.parse(fs.readFileSync(snapshotPath,'utf8'));
const fields=['school_id','school_name','sido_standard','support_office','establishment'];
assert.equal(snapshot.schema_version,2);assert.equal(snapshot.source,'public.schools');assert.equal(snapshot.count,snapshot.rows.length);
const sorted=[...snapshot.rows].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
const input=sorted.map(row=>Object.fromEntries(fields.map((f,i)=>[f,row[i]])));
let output=null,writes=0;const offsets=[];
const mockFs={readFileSync(filename,encoding){assert.equal(path.resolve(filename),path.resolve('js/supabase-config.js'));return 'const SUPABASE_URL = "https://fixture.invalid"; const SUPABASE_PUBLISHABLE_KEY = "fixture-only";';},writeFileSync(filename,data){assert.equal(path.resolve(filename),path.resolve(snapshotPath));writes++;output=JSON.parse(data);}};
const source=fs.readFileSync('scripts/build-public-compare-directory.cjs','utf8');
const end='main().catch(e=>{console.error(e.message);process.exitCode=1});';
assert.ok(source.endsWith(end+'\n')||source.endsWith(end));
const code=source.slice(0,source.lastIndexOf(end))+'main()';
(async()=>{
 await vm.runInNewContext(code,{__dirname:path.resolve('scripts'),require:name=>{if(name==='node:fs')return mockFs;if(name==='node:path')return path;throw Error('unexpected dependency '+name)},URL,AbortSignal,fetch:async(raw,options)=>{
  const u=new URL(raw);assert.equal(u.origin,'https://fixture.invalid');assert.equal(u.pathname,'/rest/v1/schools');
  assert.equal(u.searchParams.get('select'),fields.join(','));assert.equal(u.searchParams.get('status'),'eq.운영');assert.equal(u.searchParams.get('order'),'school_id.asc');assert.equal(u.searchParams.get('limit'),'1000');assert.equal(options.headers.apikey,'fixture-only');
  const offset=Number(u.searchParams.get('offset'));assert.equal(offset,offsets.length*1000);offsets.push(offset);
  return {ok:true,json:async()=>input.slice(offset,offset+1000)};
 },process:{stdout:{write(){} }},console});
 assert.equal(writes,1);assert.equal(output.count,snapshot.count);assert.equal(output.source,snapshot.source);assert.equal(output.schema_version,snapshot.schema_version);assert.deepEqual(output.rows,sorted);
 assert.equal(offsets.length,Math.floor(snapshot.count/1000)+1);
 assert.ok(Number.isFinite(Date.parse(output.generated_at)));
 console.log('PASS actual export generator, '+output.count+' existing public rows, '+offsets.length+' mock pages; no production network or file write. Source snapshot '+snapshot.generated_at+' (not refreshed).');
})().catch(e=>{console.error(e);process.exitCode=1});
