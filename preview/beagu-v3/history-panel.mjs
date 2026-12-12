import {validResearchEdition} from './research-edition.mjs';
// Unmounted account research reference history; no raw chat or automatic save.
import {createHistoryClient} from './history-client.mjs';
export function createHistoryPanel({root,request,onChange=()=>{}}={}){
 if(!root||typeof onChange!=='function')throw Error('invalid history panel');
 const get=id=>{const n=root.querySelector('#accountHistory'+id);if(!n)throw Error('missing history control '+id);return n};
 const status=get('Status'),list=get('List'),refresh=get('Refresh'),enable=get('Enable'),reset=get('Reset'),withdraw=get('Withdraw');
 const make=(tag,text)=>{const n=root.ownerDocument.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 let generation=0;
 const client=createHistoryClient({request,onChange:render});
 function render(s){
  const current=++generation;
  refresh.disabled=!s.canRefresh;enable.disabled=!s.canEnable;reset.disabled=!s.canReset;withdraw.disabled=!s.canWithdraw;
  list.replaceChildren();
  if(s.enabled)for(const [index,entry] of s.entries.entries()){
   const item=make('li');item.append(make('span',(entry.year==='change'?'연도별 변화(잠정)':entry.year+'년 교직문화 연구')+' · '+entry.ids.length+'개 근거'),make('small','저장 당시 자료 기준일: '+entry.asOf));
   const remove=make('button','이 기록 삭제');remove.type='button';remove.disabled=!s.canDelete;
   remove.setAttribute('aria-label',(index+1)+'번째 연구 기록 삭제');
   remove.onclick=()=>current===generation?client.remove(index):Promise.resolve(false);
   item.append(remove);list.append(item);
  }
  status.textContent=s.issue==='edition_changed'?'연구 자료가 바뀌었습니다. 새 연구 결과를 다시 조회한 뒤 기록하세요.'
   :s.issue==='journal_unavailable'?'삭제 복구 기록을 확인할 수 없어 기록을 숨겼습니다.'
   :s.pending?(s.phase==='loading'?'삭제 결과 확인 중 · 기록 숨김':'삭제 결과 미확인 · 기록 숨김. 상태 확인 후 필요하면 전체 삭제 또는 동의 철회를 직접 선택하세요.')
   :s.phase==='detached'?'인증 연결 없음 · 서버 저장 및 삭제를 확인할 수 없습니다.'
   :s.issue==='preference_required'||s.phase==='idle'&&!s.canRefresh?'계정 관심 주제 동의가 필요합니다.'
   :s.phase==='loading'?'서버 상태를 확인하고 있습니다.'
   :s.phase==='reconcile'?'서버 상태 미확인 · 기록 숨김. 다시 상태를 확인하세요.'
   :s.phase==='idle'?'상태 확인을 눌러 기록 저장 여부를 확인하세요.'
   :s.enabled?'연구 기록 저장 동의 확인 · '+s.entries.length+'개 기록':'연구 기록 저장 꺼짐';
  onChange(s);
 }
 refresh.onclick=()=>client.refresh();enable.onclick=()=>client.enable();
 reset.onclick=()=>client.reset();withdraw.onclick=()=>client.withdraw();
 render(client.snapshot());
 return Object.freeze({snapshot:client.snapshot,attach:client.attach,detach:client.detach,setPreference:client.setPreference,
  offerRecord(year,ids,edition){
   if(!client.snapshot().enabled||!Array.isArray(ids)||!validResearchEdition(edition))return null;
   const current=generation,selected=[...ids];
   return ()=>current===generation&&client.snapshot().enabled?client.record(year,selected,edition):Promise.resolve(false);
  }});
}
