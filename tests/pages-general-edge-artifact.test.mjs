import {Buffer} from 'node:buffer';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {deflateRawSync} from 'node:zlib';
import {artifactProof,createEdgeArtifactReader,FILES} from '../docs/pages-general-edge-artifact-candidate.mjs';
const hash=(a,b)=>createHash(a).update(b).digest('hex'),candidate='b'.repeat(40),controller='c'.repeat(40),jid='11111111-1111-4111-8111-111111111111',run=60000000000,version='v2.00.15',dir=Buffer.from('{"rows":[]}'),blob=hash('sha1',Buffer.concat([Buffer.from('blob '+dir.length+'\0'),dir]));
const lease={job_id:jid,controller,candidate,blob,run_id:String(run),attempt:1},meta=Buffer.from(JSON.stringify({schema:1,environment:'production',commit:candidate,version}));
const defaultFiles=()=>[[FILES[0],meta],[FILES[1],Buffer.from('<html>index</html>')],[FILES[2],Buffer.from('<html>levels</html>')],[FILES[3],dir]];
function tar(entries){
 const chunks=[];
 for(const [name,data,type='0'] of entries){
  const h=Buffer.alloc(512);h.write('./'+name);h.write(data.length.toString(8).padStart(11,'0')+'\0',124);h.fill(32,148,156);h.write(type,156);h.write('ustar  \0',257);h.write([...h].reduce((a,b)=>a+b,0).toString(8).padStart(6,'0')+'\0 ',148);
  chunks.push(h,data,Buffer.alloc((512-data.length%512)%512));
 }return Buffer.concat([...chunks,Buffer.alloc(1024)]);
}
function crc32(b){let c=0xffffffff;for(const x of b){c^=x;for(let j=0;j<8;j++)c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);}return (c^0xffffffff)>>>0;}
function zip(t,descriptor=true){
 const p=deflateRawSync(t),crc=crc32(t),local=Buffer.alloc(42),dd=descriptor?Buffer.alloc(16):Buffer.alloc(0),central=Buffer.alloc(58),end=Buffer.alloc(22),name=Buffer.from('artifact.tar');
 local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(descriptor?8:0,6);local.writeUInt16LE(8,8);local.writeUInt16LE(12,26);name.copy(local,30);
 if(descriptor){dd.writeUInt32LE(0x08074b50);dd.writeUInt32LE(crc,4);dd.writeUInt32LE(p.length,8);dd.writeUInt32LE(t.length,12);}else{local.writeUInt32LE(crc,14);local.writeUInt32LE(p.length,18);local.writeUInt32LE(t.length,22);}
 central.writeUInt32LE(0x02014b50);central.writeUInt16LE(20,6);central.writeUInt16LE(descriptor?8:0,8);central.writeUInt16LE(8,10);central.writeUInt32LE(crc,16);central.writeUInt32LE(p.length,20);central.writeUInt32LE(t.length,24);central.writeUInt16LE(12,28);name.copy(central,46);
 end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(58,12);end.writeUInt32LE(local.length+p.length+dd.length,16);
 return Buffer.concat([local,p,dd,central,end]);
}
const permit=b=>({id:42,digest:'sha256:'+hash('sha256',b),size:b.length});
test('verify four files from actual compressed ZIP32 and descriptor',async()=>{for(const flag of [true,false]){const b=zip(tar(defaultFiles()),flag),r=await artifactProof(b,lease,version,permit(b));assert.equal(r.artifact_id,42);assert.equal(r.blob,blob);assert.deepEqual(r.hashes,Object.fromEntries(defaultFiles().map(([p,x])=>[p,hash('sha256',x)])));}});
test('verify actual archive metadata size and reject oversized proof file',async()=>{const e=defaultFiles();e[0][1]=Buffer.from(JSON.stringify({...JSON.parse(meta),history:'x'.repeat(48000)}));const b=zip(tar(e));assert.equal((await artifactProof(b,lease,version,permit(b))).hashes[FILES[0]],hash('sha256',e[0][1]));e[0][1]=Buffer.alloc(256*1024+1);const over=zip(tar(e));await assert.rejects(()=>artifactProof(over,lease,version,permit(over)));});
for(const [name,alter] of [['missing file',f=>f.pop()],['duplicate',f=>f.push(f[0])],['traversal',f=>f.push(['../escape',Buffer.from('x')])],['symlink',f=>f.push(['link',Buffer.alloc(0),'2'])],['wrong public blob',f=>f[3][1]=Buffer.from('different')],['wrong meta',f=>f[0][1]=Buffer.from('{}')]])test(name,async()=>{const f=defaultFiles();alter(f);const b=zip(tar(f));await assert.rejects(()=>artifactProof(b,lease,version,permit(b)));});
test('reject digest tamper, malformed descriptor and CRC',async()=>{const b=zip(tar(defaultFiles()));await assert.rejects(()=>artifactProof(b,lease,version,{...permit(b),digest:'sha256:'+'0'.repeat(64)}));for(const edit of [x=>x.writeUInt32LE(0,x.length-22-58-16),x=>x.writeUInt32LE(0,x.length-22-58+16),x=>x.writeUInt32LE(0,x.length-22-58+24)]){const bad=Buffer.from(b);edit(bad);await assert.rejects(()=>artifactProof(bad,lease,version,permit(bad)));}});
function remote(){
 const b=zip(tar(defaultFiles())),p=permit(b),f={calls:[],host:'https://storage.example.com/opaque?sig=fixture',listing:{total_count:1,artifacts:[{id:p.id,digest:p.digest,name:'github-pages',expired:false,size_in_bytes:b.length,workflow_run:{id:run,head_sha:controller,head_branch:'main',repository_id:1354330944,head_repository_id:1354330944}}]},status:200};
 f.reader=()=>createEdgeArtifactReader({token:'fixture-only',downloadHosts:['storage.example.com'],fetcher:async(url,o)=>{const u=new URL(url),h=new Headers(o.headers);f.calls.push({host:u.hostname,method:o.method,redirect:o.redirect,authorization:h.has('authorization')});if(u.hostname==='api.github.com'){assert(h.has('authorization'));if(u.pathname.endsWith('/zip'))return new Response(null,{status:302,headers:{location:f.host}});return new Response(JSON.stringify(f.listing));}assert.equal(u.hostname,'storage.example.com');assert(!h.has('authorization'));return new Response(b,{status:f.status});}});
 f.go=()=>f.reader()(lease,version,p);return f;
}
test('download only exact permitted artifact, no bearer on storage',async()=>{const f=remote();assert.equal((await f.go()).artifact_id,42);assert.deepEqual(f.calls.map(c=>c.authorization),[true,true,false]);assert.deepEqual(f.calls.map(c=>c.redirect),['error','manual','error']);});
for(const [name,edit] of [['bad host',f=>f.host='https://storage.example.com.evil.invalid/x'],['credential URL',f=>f.host='https://user:pass@storage.example.com/x'],['http',f=>f.host='http://storage.example.com/x'],['foreign repo',f=>f.listing.artifacts[0].workflow_run.repository_id=1],['expired',f=>f.listing.artifacts[0].expired=true],['foreign run',f=>f.listing.artifacts[0].workflow_run.id=2],['wrong permit digest',f=>f.listing.artifacts[0].digest='sha256:'+'1'.repeat(64)],['duplicate',f=>{f.listing.artifacts.push({...f.listing.artifacts[0],id:43});f.listing.total_count=2;}]])test(name,async()=>{const f=remote();edit(f);await assert.rejects(()=>f.go(),/archive_evidence_unverified/);assert(f.calls.every(c=>c.host==='api.github.com'));});
test('missing exact host policy fails closed',()=>assert.throws(()=>createEdgeArtifactReader({token:'fixture',downloadHosts:[]})));
