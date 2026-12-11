// Per-tab reload recovery. Scope MUST come from a trusted server verifier and
// be domain-separated from account IDs, tokens and the server principal.
// This is not a credential, a server authorization check, or a cross-tab lock.
const scopePattern=/^[a-f0-9]{64}$/;
const idPattern=/^[0-9a-f]{32}$/;
const valid=m=>m&&typeof m==='object'&&!Array.isArray(m)&&Object.keys(m).length===2&&typeof m.receiptId==='string'&&idPattern.test(m.receiptId)&&
 (m.expectedRevision===null||Number.isSafeInteger(m.expectedRevision)&&m.expectedRevision>=0);
const equal=(a,b)=>a===null?b===null:!!b&&a.receiptId===b.receiptId&&a.expectedRevision===b.expectedRevision;
// Bounded one-key overlap: keep pending markers under their original keys.
export function validWithdrawalScopes(scope,previousScopes=[]){
 return typeof scope==='string'&&scopePattern.test(scope)&&Array.isArray(previousScopes)&&(previousScopes.length===0||
  (previousScopes.length===1&&typeof previousScopes[0]==='string'&&scopePattern.test(previousScopes[0])&&previousScopes[0]!==scope));
}
export function createWithdrawalJournal({storage,scope,previousScopes=[]}={}){
 if(!validWithdrawalScopes(scope,previousScopes)||!storage||!['getItem','setItem','removeItem'].every(k=>typeof storage[k]==='function'))throw Error('journal unavailable');
 const keys=[scope,...previousScopes].map(s=>'beagu-v3:withdrawal:v1:'+s);
 function read(key){
  const raw=storage.getItem(key);
  if(raw===null)return null;
  if(typeof raw!=='string'||raw.length>160)throw Error('journal unavailable');
  const m=JSON.parse(raw);if(!valid(m))throw Error('journal unavailable');
  return {receiptId:m.receiptId,expectedRevision:m.expectedRevision};
 }
 function locate(){
  let found=null;
  for(const key of keys){
   const marker=read(key);
   if(marker!==null){
    if(found)throw Error('multiple withdrawal markers');
    found={key,marker};
   }
  }
  return found;
 }
 const load=()=>locate()?.marker??null;
 function save(next,previous){
  const found=locate();
  if(!valid(next)||!equal(found?.marker??null,previous))throw Error('journal changed');
  storage.setItem(found?.key??keys[0],JSON.stringify({receiptId:next.receiptId,expectedRevision:next.expectedRevision}));
  if(!equal(load(),next))throw Error('journal unavailable');
 }
 function clear(previous){
  const found=locate();
  if(!valid(previous)||!found||!equal(found.marker,previous))throw Error('journal changed');
  storage.removeItem(found.key);if(load()!==null)throw Error('journal unavailable');
 }
 return Object.freeze({load,save,clear});
}
export function newWithdrawalId(){
 const bytes=crypto.getRandomValues(new Uint8Array(16));
 return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
}
