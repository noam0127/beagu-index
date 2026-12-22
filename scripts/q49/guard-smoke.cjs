const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {PGlite}=require(process.env.PGLITE_PATH||'@electric-sql/pglite/dist/index.cjs');
const db=new PGlite(), h=x=>crypto.createHash('sha256').update(x).digest('hex');
const q=(sql,a)=>db.query(sql,a),actor=crypto.randomUUID();
const packet=async refs=>{const digest=h(refs.join(','));await q('insert into beagu_private.q49_packet values($1,$2,false)',[digest,refs]);return digest};
const step=(d,action)=>q('insert into beagu_private.q49_event(digest,step,actor) values ($1,$2,$3)',[d,action,actor]);
(async()=>{
 for(const sql of ['fixture-schema.sql','fixture-stage.sql','migration.sql','receipt-reuse-guard.sql'])await db.exec(fs.readFileSync(sql,'utf8'));
 const first=await packet([h('a'),h('b')]);await step(first,'PENDING');await step(first,'RETRACTED');
 await assert.rejects(step(await packet([h('b'),h('a')]),'PENDING'),/REUSED_RECEIPT/);
 await assert.rejects(step(await packet([h('a'),h('d')]),'PENDING'),/REUSED_RECEIPT/);
 await step(await packet([h('c'),h('d')]),'PENDING');
 console.log('PASS isolated synthetic replay guard, reordering + overlap refused, fresh receipts accepted.');
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>db.close());
