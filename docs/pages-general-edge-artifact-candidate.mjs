// REVIEW ONLY. Edge-compatible bounded proof of the one GitHub Pages ZIP/TAR artifact.
// No filesystem extraction, third-party archive library, mutation, or user-supplied proof.
import {createHash} from 'node:crypto';
const API='https://api.github.com/repos/noam0127/beagu-index',REPO=1354330944;
export const FILES=Object.freeze(['release-info.json','index.html','levels.html','data/public-compare-school-directory-v1.json']);
const MAX_ZIP=16*1024*1024,MAX_TAR=64*1024*1024,MAX_MEMBERS=20000,MAX_LIST=2*1024*1024;
const LIMITS=[256*1024,4000000,4000000,16000000],SHA=/^[a-f0-9]{40}$/,DIG=/^sha256:[a-f0-9]{64}$/,RUN=/^[1-9][0-9]{0,15}$/,UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const need=(v,e)=>{if(!v)throw Error(e);},positive=n=>Number.isSafeInteger(n)&&n>0;
const hash=(alg,b)=>createHash(alg).update(b).digest('hex');
const allZero=b=>b.every(x=>x===0);
function leaseOK(l,v){need(l&&UUID.test(l.job_id||'')&&[l.controller,l.candidate,l.blob].every(s=>SHA.test(s||''))&&RUN.test(String(l.run_id||''))&&Number.isSafeInteger(Number(l.run_id))&&l.attempt===1&&/^v\d+\.\d+\.\d+(?:\.\d+)?$/.test(v||''),'artifact_lease_invalid');}
function octal(b){const s=dec.decode(b).replace(/^[ ]+|[\x00 ]+$/g,'');need(/^[0-7]+$/.test(s),'tar_octal_invalid');const n=parseInt(s,8);need(Number.isSafeInteger(n)&&n>=0,'tar_number_invalid');return n;}
function field(b){const n=b.indexOf(0);if(n>=0)need(allZero(b.subarray(n)),'tar_field_padding');return dec.decode(n<0?b:b.subarray(0,n));}
function canonical(s){if(s==='.'||s==='./')return '';if(s.startsWith('./'))s=s.slice(2);s=s.replace(/\/$/,'');need(s&&!s.startsWith('/')&&!/[\\\x00-\x1f\x7f]/.test(s)&&s.split('/').every(x=>x&&x!=='.'&&x!=='..'),'tar_path_invalid');return s;}
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i&1)?(0xedb88320^(i>>>1)):(i>>>1);return i>>>0;});
function crc32(b){let c=0xffffffff;for(const x of b)c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
async function collect(stream,limit,exact=null){
 need(stream,'artifact_empty_stream');const r=stream.getReader();const out=exact===null?null:new Uint8Array(exact),chunks=[];let total=0;
 try{for(;;){const {done,value}=await r.read();if(done)break;need(value instanceof Uint8Array&&total+value.length<=limit,'artifact_size_limit');if(out)out.set(value,total);else chunks.push(value);total+=value.length;}}
 finally{await r.cancel().catch(()=>{});}
 if(out){need(total===exact,'artifact_truncated');return out;}
 const bytes=new Uint8Array(total);let i=0;for(const b of chunks){bytes.set(b,i);i+=b.length;}return bytes;
}
async function unzipOne(z){
 need(z instanceof Uint8Array&&z.length>=98&&z.length<=MAX_ZIP,'zip_size');
 const d=new DataView(z.buffer,z.byteOffset,z.byteLength),u16=o=>d.getUint16(o,true),u32=o=>d.getUint32(o,true),e=z.length-22;
 // Current provider format: one ZIP32 member, no comment, no extra fields.
 // Unexpected ZIP64, encryption, descriptors or alternate layouts fail closed.
 need(u32(e)===0x06054b50&&u16(e+4)===0&&u16(e+6)===0&&u16(e+8)===1&&u16(e+10)===1&&u16(e+20)===0,'zip_eocd');
 const c=u32(e+16),cs=u32(e+12);
 need(c>=42&&c+cs===e&&cs===58&&u32(c)===0x02014b50&&u16(c+28)===12&&u16(c+30)===0&&u16(c+32)===0&&u16(c+34)===0&&u32(c+42)===0&&dec.decode(z.subarray(c+46,c+58))==='artifact.tar','zip_central');
 const flags=u16(c+8),method=u16(c+10),crc=u32(c+16),packed=u32(c+20),size=u32(c+24);
 need((flags&~0x808)===0&&(method===0||method===8)&&positive(packed)&&positive(size)&&size<=MAX_TAR&&size%512===0,'zip_member_shape');
 need(u32(0)===0x04034b50&&u16(6)===flags&&u16(8)===method&&u16(26)===12&&u16(28)===0&&dec.decode(z.subarray(30,42))==='artifact.tar','zip_local');
 const end=42+packed;need(end<=c,'zip_bounds');
 if(flags&8){need(end+16===c&&u32(end)===0x08074b50&&u32(end+4)===crc&&u32(end+8)===packed&&u32(end+12)===size,'zip_descriptor');need((u32(14)===0&&u32(18)===0&&u32(22)===0)||(u32(14)===crc&&u32(18)===packed&&u32(22)===size),'zip_local_sizes');}
 else need(end===c&&u32(14)===crc&&u32(18)===packed&&u32(22)===size,'zip_local_sizes');
 const compressed=z.subarray(42,end);
 const tar=method===0?compressed:await collect(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw')),size,size);
 need(tar.length===size&&crc32(tar)===crc,'zip_crc_or_size');return tar;
}
function readTar(tar){
 const seen=new Set(),found=new Map();let offset=0,n=0,ended=false;
 while(offset+512<=tar.length){
  const h=tar.subarray(offset,offset+512);
  if(allZero(h)){need(offset+1024<=tar.length&&allZero(tar.subarray(offset)),'tar_trailer');ended=true;break;}
  need(++n<=MAX_MEMBERS,'tar_member_limit');
  let sum=0;for(let i=0;i<512;i++)sum+=i>=148&&i<156?32:h[i];
  need(octal(h.subarray(148,156))===sum,'tar_header_checksum');
  const magic=dec.decode(h.subarray(257,265));need(magic==='ustar  \x00'||magic==='ustar\x0000','tar_format');
  const prefix=magic==='ustar\x0000'?field(h.subarray(345,500)):'';
  const name=canonical((prefix?prefix+'/':'')+field(h.subarray(0,100))),type=h[156],size=octal(h.subarray(124,136));
  need((type===0||type===48||type===53)&&(!name?type===53:true)&&!seen.has(name)&&size<=MAX_TAR,'tar_member_invalid');
  seen.add(name);need(type!==53||size===0,'tar_directory_size');
  const start=offset+512,end=start+size,next=start+Math.ceil(size/512)*512;
  need(end<=next&&next<=tar.length&&allZero(tar.subarray(end,next)),'tar_member_bounds');
  const i=FILES.indexOf(name);
  if(i>=0){need(type!==53&&size>0&&size<=LIMITS[i],'tar_proof_file_size');found.set(name,tar.subarray(start,end));}
  offset=next;
 }
 need(ended&&found.size===FILES.length,'tar_missing_proof_files');return found;
}
export async function artifactProof(raw,lease,version,permit){
 leaseOK(lease,version);need(positive(permit?.id)&&DIG.test(permit?.digest||'')&&raw instanceof Uint8Array&&raw.length===permit.size&&raw.length<=MAX_ZIP&&'sha256:'+hash('sha256',raw)===permit.digest,'archive_digest_mismatch');
 const found=readTar(await unzipOne(raw)),meta=JSON.parse(dec.decode(found.get(FILES[0])));
 need(meta?.schema===1&&meta.environment==='production'&&meta.commit===lease.candidate&&meta.version===version,'archive_metadata_mismatch');
 const dir=found.get(FILES[3]),blob=createHash('sha1').update(enc.encode('blob '+dir.length+'\0')).update(dir).digest('hex');
 need(blob===lease.blob,'archive_public_blob_mismatch');
 return {job_id:lease.job_id,controller:lease.controller,run_id:String(lease.run_id),candidate:lease.candidate,blob,artifact_id:permit.id,artifact_digest:permit.digest,hashes:Object.fromEntries(FILES.map(p=>[p,hash('sha256',found.get(p))]))};
}
function select(list,link,lease,permit){
 const rows=list?.artifacts;
 need(!link&&Array.isArray(rows)&&rows.length<=100&&list.total_count===rows.length&&rows.every(r=>positive(r?.id))&&new Set(rows.map(r=>r.id)).size===rows.length,'artifact_listing_unverified');
 const pages=rows.filter(r=>r.name==='github-pages');need(pages.length===1,'artifact_not_unique');const a=pages[0],w=a.workflow_run;
 need(a.id===permit.id&&a.digest===permit.digest&&a.expired===false&&positive(a.size_in_bytes)&&a.size_in_bytes<=MAX_ZIP&&DIG.test(a.digest||'')&&String(w?.id)===String(lease.run_id)&&w.head_sha===lease.controller&&w.head_branch==='main'&&w.repository_id===REPO&&w.head_repository_id===REPO,'artifact_identity_unverified');
 return {id:a.id,digest:a.digest,size:a.size_in_bytes};
}
/** @param {{token:string, downloadHosts:string[], fetcher?:typeof fetch}} options */
export function createEdgeArtifactReader({token,downloadHosts,fetcher=globalThis.fetch}={}){
 need(typeof token==='string'&&token.length>0&&token.length<=4096&&token.trim()===token&&!/[\x00-\x20\x7f]/.test(token),'archive_server_token_required');
 need(Array.isArray(downloadHosts)&&downloadHosts.length>0&&downloadHosts.length<=32&&downloadHosts.every(h=>typeof h==='string'&&/^[a-z0-9]+(?:[.-][a-z0-9]+)+$/.test(h)&&h!=='api.github.com'),'archive_host_policy_required');
 const hosts=new Set(downloadHosts),opts=()=>({method:'GET',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
 const auth={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'beagu-edge-archive-proof-v1','Accept-Encoding':'identity'};
 async function read(r,max,exact=null){
  const h=r.headers.get('content-length');need(r.status===200&&(h===null||(/^\d+$/.test(h)&&Number(h)<=max&&(exact===null||Number(h)===exact))),'archive_http_or_size');
  const encoding=r.headers.get('content-encoding');need(!encoding||encoding==='identity','archive_encoding');
  return collect(r.body,max,exact);
 }
 return async (lease,version,permit)=>{
  try{
   leaseOK(lease,version);need(positive(permit?.id)&&DIG.test(permit?.digest||''),'archive_permit_invalid');
   const r=await fetcher(API+'/actions/runs/'+lease.run_id+'/artifacts?per_page=100',{...opts(),headers:auth});
   const a=select(JSON.parse(dec.decode(await read(r,MAX_LIST))),r.headers.get('link'),lease,permit);
   const redirect=await fetcher(API+'/actions/artifacts/'+a.id+'/zip',{...opts(),redirect:'manual',headers:auth});
   const location=redirect.headers.get('location');
   need(redirect.status===302&&typeof location==='string'&&location.length<=8192&&!/[\x00-\x20\x7f\\]/.test(location),'archive_redirect_invalid');
   const u=new URL(location);need(u.protocol==='https:'&&hosts.has(u.hostname)&&u.host===u.hostname&&!u.port&&!u.username&&!u.password&&!u.hash,'archive_redirect_untrusted');
   const download=await fetcher(u.href,{...opts(),headers:{Accept:'application/zip','Accept-Encoding':'identity','Cache-Control':'no-cache'}});
   return await artifactProof(await read(download,a.size,a.size),lease,version,a);
  }catch{throw Error('archive_evidence_unverified');}
 };
}
