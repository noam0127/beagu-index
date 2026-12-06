/* v1.23.11: approved type direct link; no dedicated menu or additional data. */
(function(root){'use strict';
 const catalog=typeof module==='object'&&module.exports?require('./mbti-catalog'):root.BeaguMBTICatalogCandidate;
 const TYPES=/^[EI][SN][TF][JP]$/;
 function state(level,result){
  if(![1,2].includes(level))return {kind:'locked',label:'Lv.1',type:null};
  if(result?.status==='mixed')return {kind:'pending',label:'혼합형',type:null};
  if(result?.status!=='published'||typeof result.type!=='string'||!TYPES.test(result.type))return {kind:'pending',label:'판정 보류',type:null};
  const t=result.type;return {kind:'type',label:t,type:t,group:t[1]==='N'?(t[2]==='T'?'nt':'nf'):(t[3]==='J'?'sj':'sp')};
 }
 function mount(slot,{level,result,onUnlock}={}){
  if(!slot?.ownerDocument)return null;
  const d=slot.ownerDocument,s=state(level,result),row=d.createElement('div');row.className='bi-mbti-inline';
  const label=d.createElement('span');label.className='bi-mbti-inline__label';label.textContent='학교 MBTI';row.append(label);
  const interactive=s.kind==='locked'&&typeof onUnlock==='function'&&!slot.closest?.('a,button,[role="button"]');
  const linked=s.kind==='type'&&!slot.closest?.('a,button,[role="button"],[role="link"]');
  const chip=d.createElement(linked?'a':interactive?'button':'span');
  if(linked){chip.href='school-mbti.html#'+s.type;chip.target='_top';chip.addEventListener('click',ev=>ev.stopPropagation());}chip.className='bi-mbti-inline__chip';chip.dataset.kind=s.kind;if(s.group)chip.dataset.group=s.group;
  if(interactive)chip.type='button';const value=d.createElement('span');value.textContent=s.kind==='type'&&catalog?.names[s.type]?catalog.names[s.type]+' · '+s.type:s.label;chip.append(value);
  if(s.kind==='locked'){const icon=d.createElement('span');icon.setAttribute('aria-hidden','true');icon.textContent='🔒';chip.append(icon);}
  chip.setAttribute('aria-label',s.kind==='locked'?'학교 MBTI, Lv.1부터 확인':s.kind==='type'?value.textContent+' 유형 설명 열기 · '+"자발적 응답을 바탕으로 한 참고 유형입니다. 1인의 응답만으로도 분류될 수 있으며 학교 전체를 대표하지 않습니다.":s.label);
  if(s.kind==='type')chip.title="자발적 응답을 바탕으로 한 참고 유형입니다. 1인의 응답만으로도 분류될 수 있으며 학교 전체를 대표하지 않습니다.";
  if(interactive)chip.addEventListener('click',ev=>{ev.stopPropagation();onUnlock(1)});
  row.append(chip);slot.replaceChildren(row);return row;
 }
 const api=Object.freeze({state,mount});if(typeof module==='object'&&module.exports)module.exports=api;else root.BeaguMBTIChipCandidate=api;
})(typeof window==='object'?window:globalThis);
