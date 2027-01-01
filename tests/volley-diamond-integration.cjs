'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('teacher-volleyball.html','utf8');
function section(start,end){
 const a=html.indexOf(start),b=html.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a,'actual source section exists: '+start);
 return html.slice(a,b);
}
const actual=[
 section('  const battleProfiles={','  // Stronger opponents'),
 section('  const ballSpeedProfiles=','  const diffName='),
 section('  const keys =','  const mystery=window.ArcadeMysteryItems;'),
 section('  const hasPlayerWings=','  const soundButton='),
 section('  function resetPower(){','  function updateMatchScoreUI(){'),
 section('  function activateSuperSpike(){','  const cheerMilestones='),
 section('  const cheerMilestones=','  function nextMilestone('),
 section('  function resetPositions() {','  async function startMatch() {'),
 section('  function pause(){','  async function leavePausedMatch('),
 section('  function releaseKeys(','  // Space jumps until full;'),
 section('  const codes =','  // Direct court targeting.'),
 section('  function requestSpike(){','  startButton.addEventListener('),
 section('  function clearMobileInput(){','  window.addEventListener("blur"'),
 section('  function controlPlayer(','  function moveClones()'),
 section('  function playerHit(p,ball=activeBalls[0]) {','  function volleyballCongratulations('),
 section('  function point(leftWins) {','  function step() {'),
 section('  function step() {','  function rect('),
 section('  function createMysteryBall(index){','  function changeMysteryBalls(')
].join('\n');
function make({roll=0,coarse=false,difficulty='normal'}={}){
 const nodes=new Map(),handlers=new Map(),calls={ai:0,clones:0,minion:0,mystery:0,presence:0,allyHits:0,minionHits:0,hidden:0,scoreUI:0,ui:0};
 function node(id){
  if(nodes.has(id))return nodes.get(id);
  const attrs={},classes=new Set(),events={};
  const value={hidden:false,disabled:false,textContent:'',style:{},attrs,events,
   classList:{toggle:(name,on)=>on?classes.add(name):classes.delete(name),contains:name=>classes.has(name)},
   setAttribute:(name,v)=>attrs[name]=v,querySelector:()=>node(id+'-meter'),
   addEventListener:(name,fn)=>events[name]=fn,focus(){}};
  nodes.set(id,value);return value;
 }
 const document={getElementById:node,addEventListener:(name,fn)=>handlers.set(name,fn),querySelector:()=>null};
 const window={matchMedia:query=>({matches:query==='(pointer: coarse)'&&coarse}),BeaguVolleyCinematic:{create:()=>({hide:()=>calls.hidden++})}};
 const deterministicMath=Object.create(Math);deterministicMath.random=()=>roll;
 for(const file of ['js/volley-diamond-special-v1.js','js/volley-touch-v1.js'])vm.runInNewContext(fs.readFileSync(file,'utf8'),{window,Math:deterministicMath});
 const fixture={document,node,calls,difficulty};
 return new Function('window','fixture',[
  'const {document,node,calls}=fixture,canvas=node("game"),courtElement=node("court");',
  'const W=900,H=500,FLOOR=451,NET_X=450,NET_TOP=342,NET_W=14,R=48,SPEED_MULTIPLIER=2,AUTO_SPIKE_SPEED=8,SPIKE_BUFFER=19,DASH_DURATION=8,DASH_COOLDOWN=102;',
  'const POINT_GAIN=100,POINT_LOSS=50,MATCH_TARGET=25,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));',
  'let currentDifficulty=fixture.difficulty,lastMoveDirection=1,desiredBalls=1,pausedPhase="playing",pauseExitBusy=false,rallyHistory="",deuceEnabled=false;',
  'const enemyMinion={x:810,y:420,contactFrames:0,cooldown:0},bonusFriend={x:260,y:420,contactFrames:0},volleyShackle={x:156,dir:-1};',
  'const pauseStatus=node("pause-status"),pauseOverlay=node("pause-overlay");',
  'const setStatus=message=>{fixture.status=message},tone=()=>{},spikeSound=()=>{},unlockSound=()=>{},isMysteryBuff=()=>false;',
  'const playSfx=()=>{},spawnSparks=()=>{},setBanner=()=>{};',
  'const updateMatchScoreUI=()=>calls.scoreUI++,syncUI=()=>calls.ui++;',
  'const matchEnded=(a,b)=>Math.max(a,b)>=25&&Math.abs(a-b)>=2,matchTarget=(a,b)=>Math.max(25,Math.min(a,b)+2);',
  'const finishMatch=()=>{throw Error("unexpected full-match finish in isolated rally fixture")};',
  'const updateEnemyMinionPresence=()=>calls.presence++,moveAI=()=>calls.ai++,moveClones=()=>calls.clones++,moveEnemyMinion=()=>calls.minion++,updateMystery=()=>calls.mystery++;',
  'const activeAllies=()=>clones,cloneHit=()=>{calls.allyHits++;return false},enemyMinionHit=()=>{calls.minionHits++;return false};',
  actual,
  'const battle=battleProfiles[currentDifficulty];state.phase="playing";',
  'return {state,left,right,ball,secondBall,activeBalls,clones,special,keys,calls,nodes:fixture.node,handlers:fixture.document,playerHit,step,point,pause,resetPower,resetPositions,activateSuperSpike,cancelSpecialRally,syncSpecialHUD,requestSpike,getRally:()=>rallyHistory,getSpecialBall:()=>specialBall,document,specialButton};'
 ].join('\n'))(window,fixtureWithHandlers(fixture,handlers));
}
function fixtureWithHandlers(fixture,handlers){fixture.document.handlers=handlers;return fixture;}
function placeContact(game,{player=game.left,vx=-5,vy=2,y=player.y-15,cooldown=0}={}){
 Object.assign(game.ball,{x:player.x+(player.side==='left'?29:-29),y,vx,vy,cooldown,spin:0,trail:[],shadowFrames:0});
 return game.ball;
}
function hit(game,options){const ball=placeContact(game,options);game.playerHit(options?.player||game.left,ball);}
function fillByHits(game){
 for(let i=0;i<20&&!game.special.view().ready;i++)hit(game);
 assert.equal(game.special.view().gauge,100,'actual left contacts fill the gauge');
}
function event(code,repeat=false){return {code,repeat,target:null,prevented:0,stopped:0,preventDefault(){this.prevented++},stopPropagation(){this.stopped++}};}
function key(game,type,code,repeat=false){const e=event(code,repeat);game.document.handlers.get(type)(e);return e;}
const snapshot=value=>JSON.stringify(value);

// Only a valid human contact charges, and incoming motion is measured before the return.
const contacts=make();placeContact(contacts);
const before={vx:contacts.ball.vx,vy:contacts.ball.vy,ballY:contacts.ball.y,playerVy:contacts.left.vy};
contacts.playerHit(contacts.left,contacts.ball);
assert.ok(contacts.special.view().gauge>0);
const earned=contacts.special.view().gauge;
assert.equal(earned,18,'slow ground receive earns base plus low-ball charge');
assert.ok(contacts.ball.vx>0&&contacts.ball.vy<0,'normal reception remains an outbound arc');
contacts.playerHit(contacts.left,contacts.ball);assert.equal(contacts.special.view().gauge,earned,'same cooldown contact cannot charge twice');
placeContact(contacts);contacts.ball.x=850;contacts.playerHit(contacts.left,contacts.ball);
assert.equal(contacts.special.view().gauge,earned,'distant ball cannot charge');
hit(contacts,{player:contacts.right});assert.equal(contacts.special.view().gauge,earned,'CPU reception never charges the player');
hit(contacts,{cooldown:5});assert.equal(contacts.special.view().gauge,earned,'positive collision cooldown blocks charge');
const difficult=make();hit(difficult,{vx:-22,vy:13,y:390});assert.ok(difficult.special.view().gauge>earned,'fast low contact earns more through the real hit function');

// Existing Space jump remains available until full; held-repeat never arms.
const keyboard=make();key(keyboard,'keydown','Space');assert.equal(keyboard.keys.jump,true);
key(keyboard,'keyup','Space');assert.equal(keyboard.keys.jump,false);
fillByHits(keyboard);const repeated=key(keyboard,'keydown','Space',true);
assert.equal(repeated.prevented,1);assert.equal(keyboard.special.view().armed,false);assert.equal(keyboard.keys.jump,false);
key(keyboard,'keyup','Space');key(keyboard,'keydown','Space');
assert.equal(keyboard.special.view().armed,true);assert.equal(keyboard.special.view().gauge,100,'keyboard arm waits for contact');
assert.equal(keyboard.keys.jump,false);key(keyboard,'keydown','Space',true);assert.equal(keyboard.special.view().armed,true);
key(keyboard,'keydown','KeyW');assert.equal(keyboard.keys.up,true,'W remains jump while special is armed');
const misses=placeContact(keyboard);misses.x=850;keyboard.playerHit(keyboard.left,misses);
assert.equal(keyboard.special.view().phase,'idle');assert.equal(keyboard.special.view().armed,true,'reservation survives a non-contact');
hit(keyboard);assert.equal(keyboard.special.view().phase,'cutin');assert.equal(keyboard.special.view().gauge,0);
assert.equal(keyboard.keys.up,false,'launch clears held movement');assert.equal(keyboard.ball.vx,0);assert.equal(keyboard.ball.vy,0);
assert.equal(keyboard.state.spikes,1,'special counts one strike');

const mobile=make({coarse:true});fillByHits(mobile);mobile.syncSpecialHUD();
assert.match(mobile.nodes('volley-special-hint').textContent,/터치/);
const buttonEvent=event('');mobile.specialButton.events.click(buttonEvent);
assert.equal(buttonEvent.prevented,1);assert.equal(buttonEvent.stopped,1);assert.equal(mobile.special.view().armed,true);

// The control strip keeps its place across pauses and rally breaks; only play can arm.
const hudState=make({coarse:true});fillByHits(hudState);hudState.syncSpecialHUD();
const hud=hudState.nodes('volley-special-hud');
assert.equal(hud.hidden,false);assert.equal(hudState.specialButton.disabled,false);
hudState.pause();hudState.syncSpecialHUD();
assert.equal(hud.hidden,false,'pause retains the control strip');assert.equal(hudState.specialButton.disabled,true);
assert.equal(hudState.nodes('volley-special-hint').textContent,'일시정지');
assert.match(hudState.specialButton.attrs['aria-label'],/일시정지/);
assert.equal(hudState.activateSuperSpike(),false);assert.equal(hudState.special.view().armed,false);
hudState.pause();hudState.syncSpecialHUD();assert.equal(hud.hidden,false);assert.equal(hudState.specialButton.disabled,false);
hudState.point(false);
assert.equal(hudState.state.phase,'point');assert.equal(hud.hidden,false,'rally break retains the control strip');
assert.equal(hudState.specialButton.disabled,true);assert.equal(hudState.special.view().gauge,100);
assert.equal(hudState.nodes('volley-special-hint').textContent,'다음 랠리');
assert.equal(hudState.activateSuperSpike(),false);
for(const phase of ['ready','starting','finished']){
 hudState.state.phase=phase;hudState.syncSpecialHUD();
 assert.equal(hud.hidden,true,'no control strip in '+phase);assert.equal(hudState.specialButton.disabled,true);
 assert.equal(hudState.activateSuperSpike(),false);
}
hudState.state.phase='playing';hudState.resetPositions();hudState.syncSpecialHUD();
assert.equal(hud.hidden,false);assert.equal(hudState.specialButton.disabled,false,'full gauge remains ready after a rally break');

// A launch exits the actual multi-ball loop before a second, ground-bound ball can score.
const success=make();fillByHits(success);assert.equal(success.activateSuperSpike(),true);
placeContact(success,{vx:0,vy:0,y:390});
Object.assign(success.secondBall,{x:120,y:402,vx:0,vy:5,shadowFrames:0,trail:[]});success.activeBalls.push(success.secondBall);
const extraBefore=snapshot(success.secondBall);success.step();
assert.equal(success.special.view().phase,'cutin');assert.equal(snapshot(success.secondBall),extraBefore,'extra ball is untouched on trigger frame');
assert.equal(success.state.leftScore,0);assert.equal(success.state.rightScore,0);assert.equal(success.getRally(),'');
const frozen={left:snapshot(success.left),right:snapshot(success.right),extra:snapshot(success.secondBall),active:success.state.activeFrames,play:success.state.playFrames,mystery:success.calls.mystery,ai:success.calls.ai,clones:success.calls.clones,minion:success.calls.minion,presence:success.calls.presence};
for(let i=0;i<47;i++){
 success.step();assert.equal(success.state.activeFrames,frozen.active,'cinematic pauses official elapsed time');
 assert.equal(success.state.playFrames,frozen.play);assert.equal(success.calls.mystery,frozen.mystery,'item clock freezes');
 assert.equal(success.calls.ai,frozen.ai);assert.equal(success.calls.clones,frozen.clones);assert.equal(success.calls.minion,frozen.minion);assert.equal(success.calls.presence,frozen.presence);
 assert.equal(snapshot(success.left),frozen.left);assert.equal(snapshot(success.right),frozen.right);assert.equal(snapshot(success.secondBall),frozen.extra);
 assert.equal(success.state.leftScore,0,'score waits until cinematic completes');
}
success.step();assert.equal(success.state.leftScore,1);assert.equal(success.state.rightScore,0);
assert.equal(success.state.phase,'point');assert.equal(success.getRally(),'P','original scoring records one rally');
assert.equal(success.state.winStreak,1);assert.equal(success.special.view().phase,'idle');assert.equal(success.getSpecialBall(),null);
for(let i=0;i<10;i++)success.step();assert.equal(success.state.leftScore,1);assert.equal(success.getRally(),'P','no repeated special score');

// A defended special returns a live ball instead of awarding a point.
const defense=make({roll:.99});fillByHits(defense);defense.activateSuperSpike();hit(defense);
for(let i=0;i<48;i++)defense.step();
assert.equal(defense.state.phase,'playing');assert.equal(defense.state.leftScore,0);assert.equal(defense.state.rightScore,0);assert.equal(defense.getRally(),'');
assert.ok(defense.ball.vx<0&&defense.ball.vy<0);assert.equal(defense.ball.cooldown,14);assert.equal(defense.getSpecialBall(),null);
assert.ok(defense.ball.y<403,'defended ball has not touched the floor');
const resumed=defense.state.activeFrames,defendedX=defense.ball.x;defense.step();
assert.equal(defense.state.activeFrames,resumed+1);assert.notEqual(defense.ball.x,defendedX,'ordinary rally physics resumes');

// Pause freezes an in-flight special and resumes the same animation frame.
const paused=make();fillByHits(paused);paused.activateSuperSpike();hit(paused);
for(let i=0;i<29;i++)paused.step();assert.equal(paused.special.view().phase,'flight');
paused.pause();assert.equal(paused.state.phase,'paused');
const pausedView=snapshot(paused.special.view()),pausedBall=snapshot(paused.ball),pausedClock=paused.state.activeFrames;
for(let i=0;i<20;i++)paused.step();
assert.equal(snapshot(paused.special.view()),pausedView);assert.equal(snapshot(paused.ball),pausedBall);assert.equal(paused.state.activeFrames,pausedClock);
paused.pause();assert.equal(paused.state.phase,'playing');paused.step();assert.notEqual(snapshot(paused.special.view()),pausedView);

// Actual rally resets preserve earned gauge; a new match power reset clears it.
const reset=make();hit(reset);const partial=reset.special.view().gauge;reset.resetPositions();
assert.equal(reset.special.view().gauge,partial);assert.equal(reset.special.view().phase,'idle');
fillByHits(reset);reset.activateSuperSpike();reset.point(false);
assert.equal(reset.special.view().gauge,100);assert.equal(reset.special.view().armed,false,'point cancels the reservation');
assert.equal(reset.getRally(),'C');reset.state.phase='playing';reset.resetPositions();
reset.activateSuperSpike();hit(reset);reset.cancelSpecialRally();
assert.equal(reset.special.view().phase,'idle');assert.equal(reset.getSpecialBall(),null);
reset.state.phase='ready';for(let i=0;i<60;i++)reset.step();assert.equal(reset.state.leftScore,0,'cancelled shot cannot score later');
reset.state.phase='playing';fillByHits(reset);reset.activateSuperSpike();reset.resetPower();
assert.equal(reset.special.view().gauge,0);assert.equal(reset.special.view().armed,false);assert.equal(reset.special.view().phase,'idle');
assert.equal(reset.getSpecialBall(),null);assert.equal(reset.nodes('volley-special-announcement').textContent,'');

console.log('PASS actual volleyball integration: valid contact charging, cooldown/CPU isolation, Space/mobile arm, next-contact launch, multi-ball/time/item freeze, one original score, defense resume, pause, rally cancel and match reset');
