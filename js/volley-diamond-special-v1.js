(function (root) {
  'use strict';
  const successRates=Object.freeze({easy:.98,normal:.90,hard:.78,very_hard:.62,extreme:.46});
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const finite=(n,fallback=0)=>Number.isFinite(n)?n:fallback;
  function chargeFor(contact={}) {
    if(!contact||![contact.vx,contact.vy,contact.ballY].every(Number.isFinite))return 0;
    const speed=Math.hypot(contact.vx,contact.vy);
    const fast=clamp((speed-8)*.9,0,10);
    const low=clamp((contact.ballY-310)/10,0,8);
    const falling=clamp((contact.vy-5)*.6,0,5);
    const airborne=Math.abs(finite(contact.playerVy))>3?3:0;
    return clamp(Math.round(10+fast+low+falling+airborne),10,32);
  }
  function lengths(path) {
    let total=0;
    const segments=path.slice(1).map((p,i)=>{const length=Math.hypot(p.x-path[i].x,p.y-path[i].y);total+=length;return length;});
    return {segments,total};
  }
  function samplePath(path,progress) {
    if(!Array.isArray(path)||!path.length)return {x:0,y:0};
    if(path.some(p=>!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)))return {x:0,y:0};
    const t=clamp(finite(progress),0,1),{segments,total}=lengths(path);
    let distance=t*total;
    for(let i=0;i<segments.length;i++){
      if(distance<=segments[i]&&segments[i]>0){const f=distance/segments[i];return {x:path[i].x+(path[i+1].x-path[i].x)*f,y:path[i].y+(path[i+1].y-path[i].y)*f};}
      distance-=segments[i];
    }
    return {...path[path.length-1]};
  }
  function create({random=Math.random,reducedMotion=false}={}) {
    let gauge=0,armed=false,phase='idle',frame=0,path=[],success=false,travelEnd=1;
    const timing=reducedMotion?{cutin:6,preview:8,flight:12,impact:6,defended:6}:{cutin:16,preview:10,flight:14,impact:8,defended:8};
    function view(){
      const duration=timing[phase]||0,progress=duration?clamp(frame/duration,0,1):0;
      const travelProgress=phase==='flight'?progress*travelEnd:['impact','defended'].includes(phase)?travelEnd:0;
      return {gauge,ready:gauge===100&&!armed&&phase==='idle',armed,phase,frame,duration,progress,travelProgress,path,position:samplePath(path,travelProgress),success,reducedMotion:!!reducedMotion};
    }
    function charge(contact){
      if(armed||phase!=='idle')return 0;
      const previous=gauge;gauge=Math.min(100,gauge+chargeFor(contact));return gauge-previous;
    }
    function arm(){if(gauge!==100||armed||phase!=='idle')return false;armed=true;return true;}
    function start(contact={},difficulty='hard'){
      if(!armed||phase!=='idle'||!contact||!Number.isFinite(contact.x)||!Number.isFinite(contact.y))return false;
      const targetX=finite(contact.opponentX,690)>=700?580:810;
      path=Object.freeze([
        {x:clamp(contact.x,48,852),y:clamp(contact.y,73,403)},
        {x:Math.min(350,Math.max(150,contact.x+65)),y:148},
        {x:555,y:78},{x:730,y:180},{x:555,y:282},{x:380,y:180},{x:555,y:78},
        {x:targetX,y:403}
      ].map(p=>Object.freeze(p)));
      const roll=clamp(finite(random(),1),0,1);
      success=roll<(successRates[difficulty]??successRates.hard);
      const route=lengths(path);travelEnd=success?1:1-route.segments.at(-1)*.12/route.total;
      gauge=0;armed=false;phase='cutin';frame=0;return true;
    }
    function step(){
      if(phase==='idle')return null;
      frame++;
      if(frame<timing[phase])return null;
      frame=0;
      if(phase==='cutin')phase='preview';
      else if(phase==='preview')phase='flight';
      else if(phase==='flight')phase=success?'impact':'defended';
      else{
        const event={type:success?'score':'defended',position:samplePath(path,travelEnd)};
        phase='idle';path=[];return event;
      }
      return null;
    }
    function cancelRally(){armed=false;phase='idle';frame=0;path=[];success=false;travelEnd=1;}
    function reset(){gauge=0;cancelRally();}
    return Object.freeze({charge,arm,start,step,view,cancelRally,reset});
  }
  root.BeaguVolleySpecial=Object.freeze({create,chargeFor,samplePath,successRates});
})(window);
