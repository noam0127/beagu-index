import {composeDuel} from '../r18/integration.mjs?v=dev0507r5';
import {lobbyUI} from '../r15/ui.mjs?v=1290701-dev0507r5';
import {mountLobby} from './lobby.mjs?v=1290706b';
import {transport} from '../r12/transport.mjs';
import {matchSession} from '../r15/match.mjs?v=1290703';
import {engine} from '../r15/engine.mjs';
import {gameBridge} from '../r14/game-bridge.mjs';
import {makeRenderer} from '../r11/renderer.mjs';
import {inputAdapter} from '../r9/controls.mjs?v=1290703';
import {scheduler} from '../r7b/scheduler.mjs';
import {officialDuel} from '../r16/duel-api.mjs';
import {officialStats,soloDestination} from '../r15/contract.mjs';
export function inviteFromHash(hash){return /^#invite=([a-f0-9]{48})$/.exec(String(hash||""))?.[1]??null;}
export function resultPresenter({paint,draw}){
 let room=null,last=null;
 return {select(id){if(id!==room){room=id;last=null;paint("");}},accept(event){if(!room||event.roomId!==room)return false;last=event;draw(event.snapshot);const r=event.result;paint(r?.excluded?"관리자 기록 제외":event.confirmed&&r&&Number.isFinite(r.score)?r.score.toLocaleString("ko-KR")+"점"+(r.duelMultiplier===2?" · 승리 보상 2배":"")+(r.recorded?" · 공식 기록 저장":" · 공식 보존 순위 밖"):"기록 저장 확인 불가 · 중복 제출하지 않음");return true;},redraw(){if(last)draw(last.snapshot);}};
}
export function throttleSettle(game,now=()=>Date.now()){
 let next=-Infinity,pending=null;
 return {...game,settle(){if(pending)return pending;if(now()<next)return Promise.resolve(false);next=now()+5000;pending=Promise.resolve().then(()=>game.settle()).finally(()=>{pending=null;});return pending;}};
}
export function mountDuelPage({doc,win,picker,ranking,requestLobby,enabled=false,invitePath="/teacher-volleyball-duel.html",confirmChange=()=>win.confirm("대결을 취소하고 학교를 변경할까요?"),deps={ $compose:composeDuel,$controller:lobbyUI,$mount:mountLobby,$transport:transport,$match:matchSession,$engine:engine,$bridge:gameBridge,$renderer:makeRenderer,$controls:inputAdapter,$scheduler:scheduler,$official:officialDuel,$stats:officialStats,$solo:soloDestination}}){
 if(enabled!==true||typeof requestLobby!=="function")throw Error("duel_gateway_not_enabled");
 if(!/^\/[a-zA-Z0-9_/-]+\.html$/.test(invitePath)||invitePath.includes("//"))throw Error("invalid_invite_path");
 const {$compose,$controller,$mount,$transport,$match,$engine,$bridge,$renderer,$controls,$scheduler,$official,$stats,$solo}=deps;
 const el=id=>{const e=doc.getElementById(id);if(!e)throw Error("missing_"+id);return e;};
 const canvas=el("game"),court=el("court"),root=el("lobby"),status=el("status"),scoreA=el("score-a"),scoreB=el("score-b"),nameA=el("name-a"),nameB=el("name-b"),reward=el("reward"),stop=el("stop");
 const renderer=$renderer(canvas.getContext("2d"));
 let latestSnapshot=null;const draw=s=>{if(!s)return;latestSnapshot=s;renderer.draw(s);scoreA.textContent=s.leftScore+" / 25";scoreB.textContent=s.rightScore+" / 25";court.classList.toggle("volleyball-playing",s.phase==="playing");};
 const result=resultPresenter({paint:s=>reward.textContent=s,draw});
 let core,mount,controls,poll,raf,last=null,acc=0,disposed=false,roomId=null,lastConnection="idle";const memory=new Map();
 const storage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
 function update(s){const r=s.room,id=r?.roomId??null;if(id!==roomId){roomId=id;mount?.setPhase?.("idle");result.select(id);controls?.reset();if(!id||["waiting","queued","paired"].includes(r?.status))draw($engine().capture());}nameA.textContent=s.school||"내 학교";nameB.textContent=r?.opponentSchool||"상대 대기 중";mount?.render();if(s.selectedSchool)closeSchoolGuide();if(s.connection==="connecting"&&lastConnection!=="connecting")poll?.wake();lastConnection=s.connection;}
 const incoming=inviteFromHash(win.location.hash);
 const dialog=doc.getElementById("invite-guide"),schoolNode=doc.getElementById("arcade-school-picker"),schoolHome=doc.getElementById("school-picker-home"),schoolModal=doc.getElementById("school-picker-modal");
 function closeSchoolGuide(){if(dialog?.open)dialog.close();}
 function openSchoolGuide(){if(!dialog?.showModal||!schoolNode||!schoolModal||dialog.open)return;const title=doc.getElementById("invite-guide-title"),copy=doc.getElementById("school-guide-copy");if(incoming){if(title)title.textContent="🏐 배구 대결에 초대받았어요!";if(copy)copy.textContent="대표할 학교를 선택한 뒤 초대받은 대결 참가 버튼을 눌러 주세요.";}schoolModal.append(schoolNode);dialog.showModal();schoolNode.querySelector?.("input")?.focus?.();}
 dialog?.addEventListener?.("close",()=>{schoolHome?.append?.(schoolNode);});
 core=$compose({enabled,picker,ranking,requestLobby,storage,makePC:()=>new win.RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"}]}),makeTransport:$transport,makeController:$controller,makeOfficial:$official,makeStats:$stats,makeMatch:o=>throttleSettle($match({...o,makeEngine:$engine,makeBridge:$bridge,render:draw,impact:e=>renderer.impact(e)})),onState:update,onResult:e=>result.accept(e),onNotice:e=>{if(e.roomId&&e.roomId!==roomId)return;mount?.setPhase?.(e.phase);status.textContent=({handshake:"매칭되었습니다! 게임 시작까지 잠시 기다려 주세요.",playing:"경기 중",finished:"경기 종료 · 공식 기록 확인 중",connection_lost:"연결이 끊겼습니다",record_start_failed:"공식 기록 준비 실패 · 다시 참가해 주세요",school_selection_failed:"학교 확인 실패"})[e.phase]||e.phase;},confirmChange});
 mount=$mount({root,controller:core.controller,gameOrigin:win.location.origin,invitePath,incoming,onHome:()=>{result.select(null);draw($engine().capture());status.textContent="대전 상대를 선택하세요";},onSolo:()=>{const id=picker.get()?.school_id,url=$solo(win.location.origin);win.location.assign(/^[A-Z0-9]{7}$/.test(id||"")?url+"?school_id="+encodeURIComponent(id):url);},copy:async value=>{const pending=Promise.resolve(value);try{if(typeof value!=="string"&&win.ClipboardItem&&win.navigator.clipboard?.write){await win.navigator.clipboard.write([new win.ClipboardItem({"text/plain":pending.then(text=>new Blob([text],{type:"text/plain"}))})]);}else await win.navigator.clipboard.writeText(await pending);status.textContent="초대 문구 복사 완료";}catch{let text;try{text=await pending;}catch{status.textContent="모집 링크를 발급하지 못했습니다. 다시 시도해 주세요.";return;}try{await win.navigator.clipboard.writeText(text);status.textContent="초대 문구 복사 완료";}catch{const field=doc.createElement("textarea");field.value=text;field.readOnly=true;field.rows=5;field.setAttribute("aria-label","직접 복사할 모집 문구");status.textContent="자동 복사가 허용되지 않았습니다. 아래 문구를 직접 복사해 주세요.";status.append(field);field.focus();field.select();}}}});
 controls=$controls({doc,win,canvas,getSnapshot:()=>latestSnapshot,active:()=>core.match()?.phase==="playing"});
 poll=$scheduler({tick:()=>core.controller.tick(),state:()=>core.controller.state(),hidden:()=>doc.hidden});
 const cancel=()=>{const r=core.controller.state().room;if(r&&["waiting","queued","paired"].includes(r.status)&&win.confirm("대결을 나갈까요?"))void core.controller.run("cancel",{roomId:r.roomId});};
 const visible=()=>{controls.reset();last=null;acc=0;poll.wake();};
 function frame(t){if(disposed)return;if(last===null)last=t;const dt=Math.max(0,(t-last)/1000);last=t;if(dt>.25){acc=0;controls.reset();}else acc+=Math.min(dt,.06);let n=0;while(acc>=1/60&&n++<4){core.frame(controls.sample("left"));acc-=1/60;}raf=win.requestAnimationFrame(frame);}
 function dispose(){if(disposed)return;disposed=true;win.cancelAnimationFrame(raf);poll.stop();controls.dispose();core.dispose();stop.removeEventListener("click",cancel);doc.removeEventListener("visibilitychange",visible);win.removeEventListener("pagehide",dispose);}
 stop.addEventListener("click",cancel);doc.addEventListener("visibilitychange",visible);win.addEventListener("pagehide",dispose);
 draw($engine().capture());poll.start();raf=win.requestAnimationFrame(frame);
 if(incoming)win.history.replaceState(null,"",win.location.pathname+win.location.search);
 queueMicrotask(()=>{if(!core.controller.state().selectedSchool)openSchoolGuide();});
 const selected=picker.get();if(selected)void core.choose(selected);
 return {dispose,controller:core.controller};
}
