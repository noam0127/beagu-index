// Volatile request identity only; never stores a question or a response.
export function createChatScope(makeController=()=>new AbortController()){
 let current=null;
 return Object.freeze({
  start(){if(current)return null;const controller=makeController();current=Object.freeze({signal:controller.signal,controller});return current},
  isCurrent(ticket){return ticket!==null&&ticket===current&&!ticket.signal.aborted},
  finish(ticket){if(ticket!==current||!ticket)return false;current=null;return true},
  cancel(){const ticket=current;current=null;if(ticket)ticket.controller.abort()}
 });
}
// A private controller per operation; cancellation never aborts a newer operation.
export async function withDeadline(parent,work,ms=10000){
 if(parent.aborted)throw Error("cancelled");
 const controller=new AbortController();
 let timer,abortParent;
 const stopped=new Promise((_,reject)=>{
  abortParent=()=>{reject(Error("cancelled"));controller.abort()};
  parent.addEventListener("abort",abortParent,{once:true});
  timer=setTimeout(()=>{reject(Error("timeout"));controller.abort()},ms);
 });
 try{
  return await Promise.race([stopped,Promise.resolve().then(()=>{
   if(controller.signal.aborted)throw Error("cancelled");
   return work(controller.signal);
  })]);
 }finally{
  clearTimeout(timer);parent.removeEventListener("abort",abortParent);
 }
}
