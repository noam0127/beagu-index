import {engine} from './engine.mjs';
import {gameBridge} from '../r14/game-bridge.mjs';
import {transport} from '../r12/transport.mjs';
import {lobbyUI,mountLobby} from './ui.mjs';
import {scheduler} from '../r7b/scheduler.mjs';
import {inputAdapter} from '../r9/controls.mjs';
import {makeRenderer} from '../r11/renderer.mjs';
import {matchSession} from './match.mjs';
import {localRewards} from '../r14/reward.mjs';
import {officialStats,soloDestination} from './contract.mjs';
const $=id=>document.getElementById(id),canvas=$('game'),school=$('school-a'),court=$('court');
const renderer=makeRenderer(canvas.getContext('2d'));
const rewards=localRewards();let resultId=null;
let session=null,controller,mount,sound=false,audio=null,last=null,acc=0,settling=false,nextSettle=0;
const incoming=new URLSearchParams(location.hash.slice(1)).get('invite');if(location.hash)history.replaceState(null,'',location.pathname);
const memory=new Map(); // distinct token per tab; no real school or production session.
const storage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
async function request(action,body,token){const r=await fetch('/lobby',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({action,body}),cache:'no-store',signal:AbortSignal.timeout(5000)});return r.json();}
function tone(e){if(!sound||!audio)return;try{const o=audio.createOscillator(),g=audio.createGain();o.type=e.spike?'triangle':'sine';o.frequency.setValueAtTime(e.spike?920:440,audio.currentTime);o.frequency.exponentialRampToValueAtTime(e.spike?260:300,audio.currentTime+.09);g.gain.setValueAtTime(.045,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.13);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+.14);}catch{}}
function draw(s){renderer.draw(s);$('score-a').textContent=s.leftScore+' / 25';$('score-b').textContent=s.rightScore+' / 25';court.classList.toggle('volleyball-playing',s.phase==='playing');}
function update(s){const r=s.room;school.disabled=s.busy||['waiting','queued','paired'].includes(r?.status);$('name-a').textContent=s.school||'내 학교';$('name-b').textContent=r?.opponentSchool||'상대 대기 중';mount?.render();}
controller=lobbyUI({request,storage,onChange:update,makeTransport:opts=>{
 let net;const roomId=controller.state().room.roomId;resultId=null;controls.reset();$('reward').textContent='';nextSettle=0;const game=matchSession({role:opts.role,makeEngine:engine,makeBridge:gameBridge,send:(k,d)=>net?.send(k,d)||false,render:draw,impact:e=>{renderer.impact(e);tone(e);},release:()=>controller.run('finish',{roomId}),onState:s=>{$('status').textContent=({handshake:'경기 연결 준비',playing:'경기 중',finished:'25점 경기 종료 · 보상 계산 중',connection_lost:'연결 중단 · 대전 나가기 후 다시 참가',closed:'연결 종료'})[s]||s;if(s==='connection_lost')queueMicrotask(()=>{if(controller.state().room?.roomId===roomId)controller.fail('connection_lost');});}});
 session=game;resultId=roomId;
 net=transport({pc:new RTCPeerConnection({iceServers:[]}),role:opts.role,signal:opts.signal,onPacket:p=>game.receive(p),onState:s=>{opts.onState(s);if(s==='connected')game.connected();else if(['failed','disconnected','channel_error','signal_error'].includes(s))game.disconnect();}});
 return {start:net.start,accept:net.accept,close(){const done=game.state().phase==='finished';if(!done)game.close();net.close();if(session===game&&!done)session=null;}};
}});
mount=mountLobby({root:$('lobby'),controller,gameOrigin:location.origin,incoming:/^[a-f0-9]{48}$/.test(incoming||'')?incoming:null,onHome:()=>{session=null;resultId=null;controls.reset();$('reward').textContent='';draw(engine().capture());},onSolo:()=>location.assign(soloDestination(location.origin)),copy:async text=>{const corrected=text.replace('/teacher-volleyball.html#invite=','/r15/preview.html#invite=');try{await navigator.clipboard.writeText(corrected);$('status').textContent='로컬 모집 링크 복사 완료';}catch{$('status').textContent=corrected;}}});
school.addEventListener('change',async()=>{if(school.value&&!await mount.selectSchool(school.value)){school.value='';$('status').textContent='학교 선택 실패';}});
const controls=inputAdapter({doc:document,win:window,joystick:$('volley-joystick'),thumb:$('volley-joystick-thumb'),spike:$('volley-spike'),dash:$('volley-dash'),active:()=>session?.state().phase==='playing'});
const poll=scheduler({tick:()=>controller.tick(),state:()=>controller.state(),hidden:()=>document.hidden});poll.start();
$('stop').addEventListener('click',async()=>{const r=controller.state().room;if(r&&['waiting','queued','paired'].includes(r.status)&&confirm('대결을 나갈까요? 중단 경기 보상은 없습니다.'))await controller.run('cancel',{roomId:r.roomId});});
$('sound').addEventListener('click',async()=>{sound=!sound;if(sound){try{const A=window.AudioContext||window.webkitAudioContext;audio??=new A();await audio.resume();}catch{sound=false;}}$('sound').textContent=sound?'🔊':'🔇';$('sound').setAttribute('aria-pressed',String(sound));});
draw(engine().capture());
function frame(t){if(last===null)last=t;const delta=(t-last)/1000;last=t;if(delta>.25){acc=0;controls.reset();}else acc+=Math.max(0,Math.min(delta,.06));let loops=0;while(acc>=1/60&&loops++<4){session?.tick(controls.sample('left'));acc-=1/60;}session?.draw();if(session?.state().phase==='finished'&&resultId){const result=rewards.record(resultId,session.state().snapshot);if(result)$('reward').textContent=(result.victory?'승리 · ':'경기 종료 · ')+result.normal.toLocaleString('ko-KR')+'점 × '+result.duelMultiplier+' = '+result.points.toLocaleString('ko-KR')+'점 (미리보기 · 실제 적립 없음)'+(officialStats(session.state().snapshot)?' · 기록 제출 자료 준비':' · 공식 기록 조건 미충족');}if(session?.state().canSettle&&!session.state().released&&!settling&&Date.now()>=nextSettle){settling=true;nextSettle=Date.now()+5000;const target=session;void target.settle().finally(()=>{settling=false;});}requestAnimationFrame(frame);}
document.addEventListener('visibilitychange',()=>{controls.reset();poll.wake();if(!document.hidden){last=null;acc=0;}});window.addEventListener('pagehide',()=>{poll.stop();controller.dispose();});requestAnimationFrame(frame);
