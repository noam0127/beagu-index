// DEV-0713: UI binding for future trusted auth/HTTP adapter; no endpoint or storage.
import {createPreferenceClient} from "./preference-client.mjs";
export function createPreferencePanel({root,topics,request,onChange=()=>{}}={}){
 if(!root||typeof onChange!=="function")throw Error("invalid panel");
 const $=id=>{const n=root.querySelector("#accountInterest"+id);if(!n)throw Error("missing control "+id);return n};
 const status=$("Status"),refresh=$("Refresh"),enable=$("Enable"),reset=$("Reset"),withdraw=$("Withdraw"),list=$("Topics");
 const buttons=new Map();let generation=0;
 const client=createPreferenceClient({request,onChange:render});
 function render(s){
  refresh.disabled=s.phase==="detached"||s.phase==="loading";
  enable.disabled=s.phase!=="ready"||s.enabled||s.withdrawPending;
  reset.disabled=!s.enabled;
  withdraw.disabled=!s.canRequestWithdraw;
  for(const [id,b] of buttons){b.disabled=!s.enabled;b.setAttribute("aria-pressed",String(s.selected.includes(id)))}
  status.textContent=s.phase==="detached"?"인증 연결이 없어 기본 피드를 표시합니다. 서버 삭제는 확인되지 않았습니다."
   :s.issue==="journal_unavailable"?"삭제 복구 기록을 확인할 수 없어 개인화를 차단했습니다. 인증과 저장 기능을 확인해 주세요."
   :s.issue==="withdraw_confirmed"?"동의 철회 응답 확인 · 현재 상태를 다시 확인해 주세요."
   :s.withdrawPending?(s.phase==="loading"?"삭제 결과를 확인하고 있습니다.":"개인화 숨김 · 삭제 미확인. 상태 확인 후 동의 철회를 다시 요청하세요.")
   :s.phase==="loading"?"상태를 확인하고 있습니다."
   :s.phase==="reconcile"?"서버 상태 미확인 · 기본 피드 표시. 상태를 확인해 주세요."
   :s.phase==="idle"?"개인화 사용 여부를 확인해 주세요."
   :s.enabled?"동의 확인 · 선택한 관심 주제 "+s.selected.length+"개":"개인화 꺼짐 · 기본 피드";
  onChange(s);
 }
 for(const [id,label] of Object.entries(topics)){
  const b=root.ownerDocument.createElement("button");b.type="button";b.textContent=label;buttons.set(id,b);
  b.onclick=()=>{const s=client.snapshot();if(!s.enabled)return;return client.setTopics(s.selected.includes(id)?s.selected.filter(x=>x!==id):[...s.selected,id])};
  list.append(b);
 }
 refresh.onclick=()=>client.refresh();enable.onclick=()=>client.enable();reset.onclick=()=>client.reset();
 withdraw.onclick=async()=>{const g=generation;if(await client.withdraw()&&g===generation&&client.snapshot().phase==="ready"&&!client.snapshot().withdrawPending&&!client.snapshot().enabled)status.textContent="동의 철회 응답 확인 · 기본 피드";};
 render(client.snapshot());
 return Object.freeze({snapshot:client.snapshot,attach(lease,options){generation++;client.attach(lease,options)},detach(){generation++;client.detach()}});
}
