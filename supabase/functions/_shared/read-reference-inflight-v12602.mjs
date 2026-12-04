// Share ONLY simultaneous, identical server reference queries, never individual
// school results, session checks, edited-release reads or completed responses.
// Fixed call-site keys; no caller-provided keys, TTL or background refresh.
export function createReferenceInflight(){
 const pending=new Map();
 function read(key,load){
  if(!['verified-catalog','official-number-comparisons','official-category-comparisons','domain-comparisons-2025'].includes(key))throw Error('INVALID_REFERENCE_SCOPE');
  const current=pending.get(key);
  if(current)return current;
  const task=Promise.resolve().then(load);
  pending.set(key,task);
  const clear=()=>{if(pending.get(key)===task)pending.delete(key);};
  void task.then(clear,clear);
  return task;
 }
 return Object.freeze({read});
}
