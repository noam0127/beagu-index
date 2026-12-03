/* Existing verified session and edition only. No dedicated-page routing. */
(function(root){'use strict';
 const C=typeof module==='object'&&module.exports?require('./mbti-chip'):root.BeaguMBTIChipCandidate;
 const D=typeof module==='object'&&module.exports?require('./mbti-catalog'):root.BeaguMBTICatalogCandidate;
 const editionOk=e=>typeof e==='string'&&/^2026:[1-9]\d*:[1-9]\d*$/.test(e);
 function create({readContext,onUnlock,renderChip=C.mount}={}){
  if(typeof renderChip!=='function')throw TypeError('chip renderer required');
  if(typeof readContext!=='function')throw TypeError('verified context reader required');
  let generation=0;const slots=new Map();
  const now=()=>{const a=readContext();const verified=[1,2].includes(a?.level)&&typeof a?.session==='string'&&a.session.length>0;return {level:verified?a.level:0,edition:editionOk(a?.edition)?a.edition:null,session:verified?a.session:null}};
  function begin(){return Object.freeze({...now(),generation});}
  function current(t){const a=now();return !!t&&t.generation===generation&&t.level===a.level&&t.edition===a.edition&&t.session===a.session;}
  function reset(){generation++;for(const slot of slots.keys())if(slot.isConnected!==false)renderChip(slot,{level:0,result:null,onUnlock:n=>onUnlock?.(n)});slots.clear();}
  function mount(ticket,slot,id,result){if(!current(ticket)||!slot?.ownerDocument||slot.isConnected===false||!D.validSchool(id)||slot.closest?.('a,button,[role="button"]'))return false;
   const ok=ticket.level>0&&editionOk(ticket.edition)&&result?.edition===ticket.edition&&result?.year===2026&&result?.schoolId===id&&result?.status==='published'&&D.validType(result.type);
   const safe=ok?{status:'published',type:result.type}:null;slots.set(slot,id);
   renderChip(slot,{level:ticket.level,result:safe,onUnlock:n=>{if(current(ticket))onUnlock?.(n)}});return true;
  }
  return Object.freeze({begin,mount,reset});
 }
 const api=Object.freeze({create});if(typeof module==='object'&&module.exports)module.exports=api;else root.BeaguMBTIEditedAdapterCandidate=api;
})(typeof window==='object'?window:globalThis);
