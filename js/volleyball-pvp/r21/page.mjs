import {composeDuel} from '../r18/integration.mjs?v=20270101-volleyfun1';
import {lobbyUI} from '../r15/ui.mjs?v=13209-queue';
import {mountLobby} from './lobby.mjs?v=indischool-lounge1';
import {transport} from '../r12/transport.mjs';
import {matchSession} from '../r15/match.mjs?v=1290703';
import {engine} from '../r15/engine.mjs';
import {gameBridge} from '../r14/game-bridge.mjs';
import {makeRenderer} from '../r11/renderer.mjs?v=20270101-volleyfun1';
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
 const canvas=el("game"),court=el("court"),root=el("lobby"),status=el("status"),scoreA=el("score-a"),scoreB=el("score-b"),nameA=el("name-a"),nameB=el("name-b"),reward=el("reward"),stop=el("stop"),startPanel=doc.getElementById("duel-start-panel"),startBtn=doc.getElementById("duel-start-btn"),startDetail=doc.getElementById("duel-start-detail");
 const renderer=$renderer(canvas.getContext("2d"));
 let latestSnapshot=null;const draw=s=>{if(!s)return;latestSnapshot=s;renderer.draw(s);scoreA.textContent=s.leftScore+" / 25";scoreB.textContent=s.rightScore+" / 25";court.classList.toggle("volleyball-playing",s.phase==="playing");};
 const result=resultPresenter({paint:s=>reward.textContent=s,draw});
 let core,mount,controls,poll,raf,last=null,acc=0,disposed=false,roomId=null,lastConnection="idle";const memory=new Map();
 // 2027-01-01 선생님배구 효과음(WebAudio 합성) — 같은 소리 모듈(BeaguVolleySfx). 그림·소리만 바꾸고 판정·점수·동기화는 그대로다.
 const sfx=win.BeaguVolleySfx?win.BeaguVolleySfx.create({}):null;
 const soundBtn=doc.getElementById("duel-sound");
 const paintSound=()=>{if(!soundBtn||!sfx)return;const on=sfx.isEnabled();soundBtn.textContent=on?"🔊":"🔇";soundBtn.setAttribute("aria-pressed",String(on));soundBtn.setAttribute("aria-label",on?"효과음 끄기":"효과음 켜기");};
 const playSfx=name=>{try{if(sfx)sfx.play(name);}catch(_){}};
 const unlockSfx=()=>{try{if(sfx)sfx.unlock();}catch(_){}};
 paintSound();
 soundBtn?.addEventListener("click",()=>{if(!sfx)return;sfx.toggle();paintSound();if(sfx.isEnabled())playSfx("toss");});
 doc.addEventListener("pointerdown",unlockSfx,{capture:true});doc.addEventListener("keydown",unlockSfx,{capture:true});
 let lastFx=null;
 const storage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
 // 2027-01-01 입장 통일: 학교 선택 → 「▶ 이 학교로 시작」을 누르면 로비(상대 선택)가 열린다.
 // 시작 전에는 로비·대전 나가기를 숨기고, 고른 학교가 없으면 시작 버튼이 학교 선택칸으로 포커스를 옮긴다.
 function paintStart(s){if(!startPanel||!startBtn)return;const entry=win.ArcadeGameEntry,chosen=s.choice||null;if(entry){entry.applyButton(startBtn,chosen);if(startDetail){startDetail.textContent=entry.detail(chosen);startDetail.hidden=!startDetail.textContent;}}else{startBtn.textContent=chosen&&chosen.eligible===true?"▶ 이 학교로 시작":chosen?"🏫 다른 학교 검색":"🏫 학교 선택하기";if(startDetail){startDetail.textContent=chosen?(chosen.eligible===true?"":"2026년 조사 참여 후 시작 가능"):"게임 난이도는 고른 학교가 정합니다.";startDetail.hidden=!startDetail.textContent;}}startBtn.disabled=!!s.busy;}
 // 점수·단계 변화에서만 소리를 낸다(스냅샷 값 비교일 뿐 상태를 바꾸지 않는다).
 function fxFromState(s){if(lastFx){const prev=lastFx;if(s.leftScore>prev.leftScore)playSfx(s.leftScore===24?"warn":"point");else if(s.rightScore>prev.rightScore)playSfx(s.rightScore===24?"warn":"against");if(s.phase==="playing"&&prev.phase!=="playing")playSfx("serve");if(s.phase==="finished"&&prev.phase!=="finished")playSfx(s.leftScore===25?"win":"lose");}lastFx={leftScore:s.leftScore,rightScore:s.rightScore,phase:s.phase};}
 function update(s){const r=s.room,id=r?.roomId??null;if(id!==roomId){roomId=id;mount?.setPhase?.("idle");result.select(id);controls?.reset();if(!id||["waiting","queued","paired"].includes(r?.status))draw($engine().capture());}fxFromState(s);const started=!!s.selectedSchool;if(startPanel)startPanel.hidden=started;root.hidden=!started;stop.hidden=!started;paintStart(s);nameA.textContent=s.school||"내 학교";nameB.textContent=r?.opponentSchool||"상대 대기 중";mount?.render();if(s.selectedSchool)closeSchoolGuide();if(s.connection==="connecting"&&lastConnection!=="connecting")poll?.wake();lastConnection=s.connection;}
 const legacyInvite=inviteFromHash(win.location.hash);
 const dialog=doc.getElementById("invite-guide"),schoolNode=doc.getElementById("arcade-school-picker"),schoolHome=doc.getElementById("school-picker-home"),schoolModal=doc.getElementById("school-picker-modal");
 function closeSchoolGuide(){if(dialog?.open)dialog.close();}
 function openSchoolGuide(){if(!dialog?.showModal||!schoolNode||!schoolModal||dialog.open)return;schoolModal.append(schoolNode);dialog.showModal();schoolNode.querySelector?.("input")?.focus?.({preventScroll:true});}
 dialog?.addEventListener?.("close",()=>{schoolHome?.append?.(schoolNode);});
 core=$compose({enabled,picker,ranking,requestLobby,storage,makePC:()=>new win.RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"}]}),makeTransport:$transport,makeController:$controller,makeOfficial:$official,makeStats:$stats,makeMatch:o=>throttleSettle($match({...o,makeEngine:opts=>$engine({...opts,onEffect:e=>{playSfx(e?.kind==="ally_hit"?"block":e?.kind==="super_ready"?"warn":"item");}}),makeBridge:$bridge,render:draw,impact:e=>{renderer.impact(e);playSfx(e?.charged?"super":e?.spike?"spike":e?.precise?"perfect":e?.side==="left"?"receive":"toss");}})),onState:update,onResult:e=>result.accept(e),onNotice:e=>{if(e.roomId&&e.roomId!==roomId)return;mount?.setPhase?.(e.phase);status.textContent=({handshake:"매칭되었습니다! 게임 시작까지 잠시 기다려 주세요.",playing:"경기 중",finished:"경기 종료 · 공식 기록 확인 중",connection_lost:"연결이 끊겼습니다",record_start_failed:"공식 기록 준비 실패 · 다시 참가해 주세요",school_selection_failed:"학교 확인 실패"})[e.phase]||e.phase;},confirmChange});
 mount=$mount({root,controller:core.controller,copy:async text=>{if(win.navigator.clipboard?.writeText){try{await win.navigator.clipboard.writeText(text);return;}catch{}}const field=doc.createElement("textarea");field.value=text;field.readOnly=true;field.setAttribute("aria-label","직접 복사할 게임 초대 문구");status.textContent="자동 복사가 제한되었습니다. 아래 문구를 복사해 주세요.";status.append(field);field.focus();field.select();try{if(doc.execCommand?.("copy")){field.remove();status.textContent="초대 문구 복사 완료";return;}}catch{}throw Error("manual_copy");},onSolo:()=>{const id=picker.get()?.school_id,url=$solo(win.location.origin);win.location.assign(/^[A-Z0-9]{7}$/.test(id||"")?url+"?school_id="+encodeURIComponent(id):url);}});
 update(core.controller.state());
 startBtn?.addEventListener("click",()=>{const s=core.controller.state(),chosen=s.choice;if(chosen&&chosen.eligible===true){void core.begin();return;}if(chosen&&picker.get())picker.resetForChange();else picker.focus();});
 controls=$controls({doc,win,canvas,getSnapshot:()=>latestSnapshot,active:()=>core.match()?.phase==="playing"});
 poll=$scheduler({tick:()=>core.controller.tick(),state:()=>core.controller.state(),hidden:()=>doc.hidden});
 const cancel=()=>{const r=core.controller.state().room;if(r&&["waiting","queued","paired"].includes(r.status)&&win.confirm("대결을 나갈까요?"))void core.controller.run("cancel",{roomId:r.roomId});};
 const visible=()=>{controls.reset();last=null;acc=0;poll.wake();};
 function frame(t){if(disposed)return;if(last===null)last=t;const dt=Math.max(0,(t-last)/1000);last=t;if(dt>.25){acc=0;controls.reset();}else acc+=Math.min(dt,.06);let n=0;while(acc>=1/60&&n++<4){core.frame(controls.sample("left"));acc-=1/60;}raf=win.requestAnimationFrame(frame);}
 function dispose(){if(disposed)return;disposed=true;win.cancelAnimationFrame(raf);poll.stop();controls.dispose();core.dispose();stop.removeEventListener("click",cancel);doc.removeEventListener("visibilitychange",visible);doc.removeEventListener("pointerdown",unlockSfx,{capture:true});doc.removeEventListener("keydown",unlockSfx,{capture:true});win.removeEventListener("pagehide",dispose);try{if(sfx)sfx.close();}catch(_){}}
 stop.addEventListener("click",cancel);doc.addEventListener("visibilitychange",visible);win.addEventListener("pagehide",dispose);
 draw($engine().capture());poll.start();raf=win.requestAnimationFrame(frame);
 if(legacyInvite)win.history.replaceState(null,"",win.location.pathname+win.location.search);
 return {dispose,controller:core.controller};
}
