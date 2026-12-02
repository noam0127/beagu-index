/* Search presentation only; existing request serial and permission checks are authoritative. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
function sync(){const r=$('regionSelect'),o=$('officeSelect'),host=$('beaguRegionSelection');if(!r||!o||!host)return;host.textContent=r.value?r.selectedOptions[0].textContent+' · '+(o.value?o.selectedOptions[0].textContent:(r.value==='재외한국학교'?'전체 국가':'전체 교육지원청')):'시·도를 선택해 주세요.'}
function state(host,message,action,handler){const wrap=make('div','empty beagu-explore-state');wrap.append(make('p','',message));if(action){const b=make('button','beagu-explore-action',action);b.type='button';b.addEventListener('click',handler,{once:true});wrap.append(b)}host.replaceChildren(wrap)}
function loading(host){const wrap=make('div','beagu-explore-loading');wrap.setAttribute('aria-hidden','true');for(let i=0;i<3;i++){const card=make('div','beagu-explore-skeleton');card.append(make('span'),make('span'));wrap.append(card)}host.replaceChildren(wrap)}
function empty(host,mode,expand){const canExpand=mode==='region'&&Boolean($('officeSelect')?.value);state(host,'검색 결과가 없습니다.',canExpand?($('regionSelect').value==='재외한국학교'?'전체 국가 검색':'전체 교육지원청 검색'):'',expand)}
function error(host,retry){state(host,'학교 검색 중 오류가 발생했습니다.','다시 시도',retry)}
$('beaguSortUpgrade')?.addEventListener('click',event=>{if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;const badge=$('beaguLevelState'),overlay=$('beaguParticipationOverlay');if(badge&&overlay){event.preventDefault();badge.click()}});
window.BeaguRegionExplore=Object.freeze({sync,loading,empty,error});
})();
