// Wire protocol for opt-in withdrawal receipts. No account ID, token or topics in replies.
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const id=x=>typeof x==='string'&&/^[0-9a-f]{32}$/.test(x);
const revision=x=>Number.isSafeInteger(x)&&x>=0;
export function validWithdrawalCommand(c){
 if(c?.action==='withdrawalReceipt')return exact(c,['action','receiptId'])&&id(c.receiptId);
 return c?.action==='withdrawWithReceipt'&&exact(c,['action','receiptId','expectedRevision'])&&id(c.receiptId)&&revision(c.expectedRevision)&&c.expectedRevision<Number.MAX_SAFE_INTEGER;
}
// Historical proof only: even a committed receipt never authorizes restoration of preferences.
export function validatedWithdrawalReply(command,result){
 if(!validWithdrawalCommand(command)||!exact(result,['ok','receipt'])||result.ok!==true)return null;
 const r=result.receipt;
 if(command.action==='withdrawalReceipt'&&exact(r,['status'])&&r.status==='unknown')return {ok:true,receipt:{status:'unknown'}};
 if(!exact(r,['status','revision'])||r.status!=='committed'||!revision(r.revision)||r.revision===0)return null;
 if(command.action==='withdrawWithReceipt'&&r.revision!==command.expectedRevision+1)return null;
 return {ok:true,receipt:{status:'committed',revision:r.revision}};
}
