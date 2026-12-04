import {engine} from '../r8/engine.mjs';
import {makeRenderer} from './renderer.mjs';
import {inputAdapter,makeLoop} from './controls.mjs';
const $=id=>document.getElementById(id),canvas=$('game'),court=$('court'),sa=$('school-a'),sb=$('school-b');
let current,loop,renderer,sound=false,audio=null;
function tone(e){if(!sound||!audio)return;try{const o=audio.createOscillator(),g=audio.createGain();o.type=e.spike?'triangle':'sine';o.frequency.setValueAtTime(e.spike?920:440,audio.currentTime);o.frequency.exponentialRampToValueAtTime(e.spike?260:300,audio.currentTime+.09);g.gain.setValueAtTime(.045,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.13);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+.14);}catch{}}
const controls=inputAdapter({doc:document,win:window,joystick:$('volley-joystick'),thumb:$('volley-joystick-thumb'),spike:$('volley-spike'),dash:$('volley-dash'),active:()=>current?.capture().phase==='playing'});
function refresh(s){$('score-a').textContent=s.leftScore+' / 25';$('score-b').textContent=s.rightScore+' / 25';const playing=['playing','point'].includes(s.phase);court.classList.toggle('volleyball-playing',s.phase==='playing');sa.disabled=sb.disabled=playing;$('start').disabled=playing||!sa.value||!sb.value;$('status').textContent=s.phase==='finished'?'연습 종료 · 포인트 지급 없음':s.phase==='playing'?'연습 경기 중':s.phase==='point'?'다음 서브 준비':s.phase==='paused'?'연습 중단':'학교 선택 후 시작';}
function fresh(){renderer=makeRenderer(canvas.getContext('2d'));current=engine({onImpact:e=>{renderer.impact(e);tone(e);}});loop=makeLoop({engine:current,input:controls,renderer,onFrame:refresh,onDrop:()=>{current.releaseInput();}});loop.reset();refresh(current.capture());renderer.draw(current.capture());}
function names(){$('name-a').textContent=sa.value||'내 학교';$('name-b').textContent=sb.value||'상대 학교';refresh(current.capture());}
sa.addEventListener('change',names);sb.addEventListener('change',names);
$('start').addEventListener('click',()=>{if(!sa.value||!sb.value)return;fresh();current.start();canvas.focus({preventScroll:true});refresh(current.capture());});
$('stop').addEventListener('click',fresh);
$('sound').addEventListener('click',async()=>{sound=!sound;if(sound){try{const A=window.AudioContext||window.webkitAudioContext;audio??=new A();await audio.resume();}catch{sound=false;}}$('sound').textContent=sound?'🔊':'🔇';$('sound').setAttribute('aria-pressed',String(sound));});
fresh();function frame(t){if(!document.hidden)loop.frame(t);requestAnimationFrame(frame);}document.addEventListener('visibilitychange',()=>{if(document.hidden){controls.reset();current.releaseInput();}else loop.reset();});requestAnimationFrame(frame);
