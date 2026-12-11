// Per-tab reload recovery. Scope MUST come from a trusted server verifier and
// be domain-separated from account IDs, tokens and the server principal.
// This is not a credential, a server authorization check, or a cross-tab lock.
const scopePattern=/^[a-f0-9]{64}$/;
const idPattern=/^[0-9a-f]{32}$/;
const valid=m=>m&&typeof m==='object'&&!Array.isArray(m)&&Object.keys(m).length===2&&typeof m.receiptId==='string'&&idPattern.test(m.receiptId)&&
 (m.expectedRevision===null||Number.isSafeInteger(m.expectedRevision)&&m.expectedRevision>=0);
const equal=(a,b)=>a===null?b===null:!!b&&a.receiptId===b.receiptId&&a.expectedRevision===b.expectedRevision;
export function createWithdrawalJournal({storage,scope}={}){
 if(typeof scope!=='string'||!scopePattern.test(scope)||!storage||!['getItem','setItem','removeItem'].every(k=>typeof storage[k]==='function'))throw Error('journal unavailable');
 const key='beagu-v3:withdrawal:v1:'+scope;
 function load(){
  const raw=storage.getItem(key);
  if(raw===null)return null;
  if(typeof raw!=='string'||raw.length>160)throw Error('journal unavailable');
  const m=JSON.parse(raw);if(!valid(m))throw Error('journal unavailable');
  return {receiptId:m.receiptId,expectedRevision:m.expectedRevision};
 }
 function save(next,previous){
  if(!valid(next)||!equal(load(),previous))throw Error('journal changed');
  storage.setItem(key,JSON.stringify({receiptId:next.receiptId,expectedRevision:next.expectedRevision}));
  if(!equal(load(),next))throw Error('journal unavailable');
 }
 function clear(previous){
  if(!valid(previous)||!equal(load(),previous))throw Error('journal changed');
  storage.removeItem(key);if(load()!==null)throw Error('journal unavailable');
 }
 return Object.freeze({load,save,clear});
}
export function newWithdrawalId(){
 const bytes=crypto.getRandomValues(new Uint8Array(16));
 return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
}
