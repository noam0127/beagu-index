import {researchEdition} from '../preview/beagu-v3/research-edition.mjs';
import {researchCards} from '../preview/beagu-v3/research.mjs';
import {createMemoryService} from '../preview/beagu-v3/memory-service.mjs';
import {readFileSync} from 'node:fs';
const snapshot=JSON.parse(readFileSync(new URL('../data/research-stories-v1.json',import.meta.url),'utf8'));
const edition=year=>researchEdition({year,...researchCards(snapshot,year)});
let count=0;const check=(ok,label)=>{if(!ok)throw Error(label);count++};
const A='a'.repeat(64),B='b'.repeat(64),T='c'.repeat(64),U='d'.repeat(64);
const copy=x=>JSON.parse(JSON.stringify(x)),rows=new Map(),ents=new Map([[A,{epoch:1,eligible:true}],[B,{epoch:1,eligible:true}]]),sessions=new Map([[T,A],[U,B]]);
let clock=1000,failCommit=false,changeBeforeLock=null,afterCommit=null,mutateBeforeLock=null,resolveCount=0,mode='normal';
const resolve=async token=>{resolveCount++;const principal=sessions.get(token),e=ents.get(principal);return e?.eligible?{principal,epoch:e.epoch,level:2,expiresAt:5000}:null};
let tail=Promise.resolve();
async function tx(principal,fn){
 if(changeBeforeLock){const f=changeBeforeLock;changeBeforeLock=null;f()}
 if(mutateBeforeLock){const f=mutateBeforeLock;mutateBeforeLock=null;f()}
 let release;const prior=tail;tail=new Promise(r=>release=r);await prior;
 try{
  let staged=copy(rows.get(principal)??null);
  const t={readEntitlement:async()=>copy(ents.get(principal)),readSession:async token=>{const s=await resolve(token);return s?.principal===principal?s:null},readRow:async()=>copy(staged),writeRow:async row=>{staged=copy(row)}};
  if(mode==='skip')return;
  await fn(t);if(mode==='double')await fn(t);
  if(failCommit){failCommit=false;throw Error('rollback private')}
  if(staged!==null)rows.set(principal,staged);
  if(afterCommit){const f=afterCommit;afterCommit=null;f()}
 }finally{release()}
}
const s=createMemoryService({resolveSession:resolve,withPrincipalTransaction:tx,snapshot,clock:()=>clock});
const p=(action,expectedRevision,extra={})=>({action:'preference',command:{action,expectedRevision,...extra}});
const h=(action,expectedRevision,extra={})=>({action,expectedRevision,...extra});
const list={action:'historyList'},id=snapshot.crossSection.years[3].cards[0].id;
const call=(c,t=T,signal)=>s.handle(c,t,signal);
check((await call(list,'invalid')).code==='unauthorized','invalid token');
check((await call({action:'maintenance'})).code==='unsupported','maintenance not client command');
check((await call({...list,epoch:1})).code==='unsupported','no client epoch');
check((await call({action:'preference',command:{action:'get',principal:A}})).code==='unsupported','no client principal');
check((await call(list)).history.enabled===false&&!rows.has(A),'read no row');
check((await call(p('enable',0))).ok,'opt in');
check((await call(h('historyEnable',0))).ok,'history opt in');
check((await call(h('recordResearch',1,{year:2026,edition:edition(2026),ids:[id]}))).ok,'actual public card');
check((await call(list,U)).history.entries.length===0&&!rows.has(B),'isolated account');
check((await call(h('recordResearch',2,{year:2026,edition:edition(2026),ids:['invented']}))).code==='invalid_selection','no invented card');
let before=JSON.stringify(rows.get(A));failCommit=true;
check((await call(h('historyReset',2))).code==='unavailable'&&JSON.stringify(rows.get(A))===before,'failed commit rollback');
const race=await Promise.all([call(h('historyReset',2)),call(h('historyReset',2))]);
check(race.filter(x=>x.ok).length===1&&race.filter(x=>x.code==='conflict').length===1,'serialized CAS');
let c=h('recordResearch',3,{year:2026,edition:edition(2026),ids:[id]});mutateBeforeLock=()=>{c.ids[0]='invented'};
check((await call(c)).ok,'copy before await');
check(rows.get(A).history.entries[0].ids[0]===id,'original selection only');
changeBeforeLock=()=>ents.set(A,{epoch:2,eligible:false});
check((await call(list)).code==='authorization_changed','revoked between checks');
check(rows.get(A).epoch===2&&!rows.get(A).history.enabled&&!rows.get(A).history.entries.length&&!rows.get(A).preferences.state.enabled,'failure commits wipe');
check((await call(list)).code==='unauthorized','revoked session denied');
ents.set(A,{epoch:3,eligible:true});
check((await call(list)).code==='authorization_changed'&&rows.get(A).epoch===3,'regrant fences old consent');
check((await call(list)).history.entries.length===0,'regrant empty');
check((await call(p('enable',rows.get(A).preferences.state.revision))).ok,'fresh consent');
check((await call(h('historyEnable',rows.get(A).history.revision))).ok,'fresh history');
check((await call(h('recordResearch',rows.get(A).history.revision,{year:2026,edition:edition(2026),ids:[id]}))).ok,'fresh record');
afterCommit=()=>ents.set(A,{epoch:4,eligible:false});
check((await call(list)).code==='authorization_changed','late revocation hides read');
check(rows.get(A).history.entries.length===1,'cleanup needs authority worker');
failCommit=true;check((await s.reconcile(A)).code==='unavailable'&&rows.get(A).epoch===3,'failed cleanup rollback');
check((await s.reconcile(A)).code==='authorization_changed'&&rows.get(A).epoch===4&&!rows.get(A).history.entries.length,'worker cleanup without session');
check((await s.reconcile(A)).code==='unauthorized','already revoked');
check((await s.reconcile('bad')).code==='unavailable','invalid principal');
check((await call(p('enable',0),U)).ok,'B opt in');
changeBeforeLock=()=>sessions.set(U,A);
check((await call(list,U)).code==='authorization_changed','principal switched during lock');
sessions.set(U,B);check(rows.get(B).preferences.state.enabled,'other account unchanged');
clock=5000;check((await call(list,U)).code==='unauthorized','expiry');
clock=1000;
const abort={aborted:false};changeBeforeLock=()=>{abort.aborted=true};
check((await call(p('reset',1),U,abort)).code==='cancelled','abort before write');
check(rows.get(B).preferences.state.revision===1,'cancel no mutation');
const abort2={aborted:false};afterCommit=()=>{abort2.aborted=true};
check((await call(p('reset',1),U,abort2)).code==='cancelled'&&rows.get(B).preferences.state.revision===2,'cancel after commit is unknown');
mode='skip';check((await call(list,U)).code==='unavailable','missing tx callback');
mode='double';check((await call(p('reset',2),U)).code==='unavailable'&&rows.get(B).preferences.state.revision===2,'no implicit retry');
mode='normal';ents.set(B,{epoch:0,eligible:true});check((await call(list,U)).code==='authorization_changed','epoch rollback denied');
ents.set(B,{epoch:1,eligible:true});check((await call(list,U)).ok,'valid session');
console.log('PASS '+count+' memory service checks');
