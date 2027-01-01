/* 2027-01-01 선생님배구 효과음 — WebAudio 합성(외부 파일 0).
   컴퓨터 대결(teacher-volleyball.html)과 1:1 대결(teacher-volleyball-duel.html)이 같은 소리를 쓴다.
   프레젠테이션 전용: 물리·판정·점수·동기화에 관여하지 않는다. */
(function(){
"use strict";
const STORAGE_KEY="beagu-volley-duel-sound-v1";
function create(options){
  options=options||{};
  const key=options.storageKey||STORAGE_KEY;
  let internal=options.enabled!==undefined?!!options.enabled:true;
  if(options.enabled===undefined&&options.isEnabled===undefined){
    try{const saved=localStorage.getItem(key);if(saved!==null)internal=saved==="1";}catch(_){}
  }
  let ctx=null,owned=false,closed=false;
  const active=()=>options.isEnabled?!!options.isEnabled():internal;
  function getCtx(){
    if(closed)return null;
    try{
      if(typeof options.getContext==="function"){const c=options.getContext();if(c){ctx=c;return c;}}
      if(ctx)return ctx;
      const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;
      ctx=new AC();owned=true;return ctx;
    }catch(_){return null;}
  }
  function unlock(){
    const c=getCtx();if(!c)return null;
    try{if(c.state==="suspended"&&typeof c.resume==="function"){const r=c.resume();if(r&&r.catch)r.catch(()=>{});}}catch(_){}
    return c;
  }
  function tone(freq,dur,type,vol,delay,toFreq){
    if(!active()||closed)return;
    try{
      const c=getCtx();if(!c||c.state!=="running"||document.hidden)return;
      const t=c.currentTime+(delay||0);
      const osc=c.createOscillator(),gain=c.createGain();
      osc.type=type||"sine";osc.frequency.setValueAtTime(freq,t);
      if(toFreq&&toFreq>0)osc.frequency.exponentialRampToValueAtTime(toFreq,t+dur);
      gain.gain.setValueAtTime(Math.max(.0001,vol||.05),t);
      gain.gain.exponentialRampToValueAtTime(.001,t+dur);
      osc.connect(gain);gain.connect(c.destination);
      osc.start(t);osc.stop(t+dur+.02);
    }catch(_){}
  }
  function noise(dur,vol,delay,band){
    if(!active()||closed)return;
    try{
      const c=getCtx();if(!c||c.state!=="running"||document.hidden)return;
      const t=c.currentTime+(delay||0);
      const len=Math.max(1,Math.floor(c.sampleRate*dur));
      const buf=c.createBuffer(1,len,c.sampleRate),data=buf.getChannelData(0);
      for(let i=0;i<len;i++)data[i]=(Math.random()*2-1)*(1-i/len);
      const src=c.createBufferSource();src.buffer=buf;
      const gain=c.createGain();gain.gain.setValueAtTime(Math.max(.0001,vol||.03),t);gain.gain.exponentialRampToValueAtTime(.001,t+dur);
      const filter=typeof c.createBiquadFilter==="function"?c.createBiquadFilter():null;
      if(filter){filter.type="bandpass";filter.frequency.setValueAtTime(band||900,t);src.connect(filter);filter.connect(gain);}else src.connect(gain);
      gain.connect(c.destination);src.start(t);
    }catch(_){}
  }
  const RECIPES={
    serve:()=>{tone(392,.1,"triangle",.04,0,520);tone(587,.08,"sine",.025,.06);},
    receive:()=>{tone(330,.07,"triangle",.032,0,260);noise(.05,.02,0,700);},
    toss:()=>{tone(520,.06,"triangle",.026,0,660);},
    perfect:()=>{tone(920,.08,"triangle",.04,0,1180);tone(1320,.06,"sine",.022,.05);},
    spike:()=>{noise(.12,.06,0,1200);tone(300,.16,"sawtooth",.05,0,120);tone(560,.12,"triangle",.036,.03,760);},
    super:()=>{noise(.16,.07,0,1000);tone(240,.22,"sawtooth",.065,0,90);tone(720,.14,"triangle",.045,.04,1300);},
    block:()=>{tone(220,.1,"square",.035,0,160);noise(.06,.035,0,500);},
    net:()=>{tone(180,.08,"square",.025,0,140);},
    point:()=>{tone(660,.1,"triangle",.045,0,880);tone(880,.13,"triangle",.04,.09,1180);},
    against:()=>{tone(360,.14,"sawtooth",.036,0,240);tone(260,.12,"triangle",.028,.08);},
    warn:()=>{tone(540,.09,"square",.03,0,540);tone(540,.09,"square",.03,.14);},
    win:()=>{tone(523,.14,"triangle",.055);tone(659,.15,"triangle",.05,.13);tone(784,.2,"triangle",.055,.27);tone(1047,.3,"triangle",.06,.42);},
    lose:()=>{tone(330,.18,"sawtooth",.04);tone(262,.22,"triangle",.035,.16);tone(196,.3,"triangle",.035,.34);},
    item:()=>{tone(880,.06,"sine",.03,0,990);}
  };
  function play(name){
    if(!active()||closed)return false;
    const recipe=RECIPES[name];if(!recipe)return false;
    try{recipe();return true;}catch(_){return false;}
  }
  return {
    play,unlock,
    setEnabled(value){internal=!!value;if(options.persist!==false){try{localStorage.setItem(key,internal?"1":"0");}catch(_){}}return internal;},
    toggle(){return this.setEnabled(!internal);},
    isEnabled(){return active();},
    close(){closed=true;if(owned&&ctx){try{ctx.close();}catch(_){}ctx=null;owned=false;}}
  };
}
window.BeaguVolleySfx={create,STORAGE_KEY};
})();
