/* R6i: only the detail hero footer. No extra section or menu; no network. */
(function(root){'use strict';
 const C=typeof module==='object'&&module.exports?require('./mbti-chip'):root.BeaguMBTIChipCandidate;
 const A=typeof module==='object'&&module.exports?require('./mbti-edited-adapter'):root.BeaguMBTIEditedAdapterCandidate;
 const catalog=typeof module==='object'&&module.exports?require('./mbti-catalog'):root.BeaguMBTICatalogCandidate;
 function render(slot,{level,result,onUnlock}={}){
  const s=C.state(level,result),d=slot.ownerDocument;
  const locked=s.kind==='locked',interactive=locked&&typeof onUnlock==='function'&&!slot.closest('a,button,[role="button"]');
  const linked=s.kind==='type'&&!slot.closest?.('a,button,[role="button"],[role="link"]');
  const chip=d.createElement(linked?'a':interactive?'button':'span');
  if(linked){chip.href='school-mbti.html#'+s.type;chip.target='_top';chip.addEventListener('click',ev=>ev.stopPropagation());}chip.className='bi-mbti-detail-footer__chip';chip.dataset.kind=s.kind;
  chip.textContent=locked?'🔒':s.kind==='type'?(catalog?.names[s.type]?catalog.names[s.type]+' · '+s.type:s.type):'—';
  chip.setAttribute('aria-label',locked?'학교문화 유형, Lv.2에서 확인':s.kind==='type'?'학교문화 유형 '+s.type:'학교문화 유형 미공개 또는 판정 보류');
  if(s.kind==='type'){chip.title="자발적 응답을 바탕으로 한 참고 유형입니다. 1인의 응답만으로도 분류될 수 있으며 학교 전체를 대표하지 않습니다.";chip.setAttribute('aria-label','학교문화 유형 '+chip.textContent+' 설명 열기 · '+chip.title);}
  if(interactive){chip.type='button';chip.addEventListener('click',ev=>{ev.stopPropagation();onUnlock(2)});}
  slot.replaceChildren(chip);return chip;
 }
 function create({hero,readContext,onUnlock}={}){
  if(!hero?.matches?.('.school-hero'))return null;
  const feet=hero.querySelectorAll('.hero-foot');if(feet.length!==1)return null;const foot=feet[0];
  const top=hero.querySelector?.('.court-hero-right');
  const slots=[...foot.querySelectorAll(':scope > .bi-mbti-detail-footer'),...(top?.querySelectorAll(':scope > .bi-mbti-detail-footer')||[]),...(hero.querySelectorAll?.('#reportSchoolFacts > .report-hero-mbti > .bi-mbti-detail-footer')||[])];
  const links=foot.querySelectorAll(':scope > a.change-school[href="#schoolInput"]');
  if(slots.length>1||links.length>1||(slots.length&&links.length))return null;
  let slot=slots[0];
  if(!slot){if(links.length!==1||!/^다른\s*학교\s*검색\s*↗?\s*$/.test(links[0].textContent.trim()))return null;
   slot=hero.ownerDocument.createElement('span');slot.className='bi-mbti-detail-footer';links[0].replaceWith(slot);
  }
  const a=A.create({readContext,onUnlock,renderChip:render});
  // Start with no visible type. Caller must supply a verified current context/result.
  a.reset();render(slot,{level:0,result:null,onUnlock});
  return Object.freeze({begin:a.begin,mount:(ticket,id,result)=>a.mount(ticket,slot,id,result),reset:a.reset});
 }
 const api=Object.freeze({create,render});if(typeof module==='object'&&module.exports)module.exports=api;else root.BeaguMBTIDetailFooterCandidate=api;
})(typeof window==='object'?window:globalThis);
