/* School detail rails: existing clicks remain the only selection path. */
(function(){
 'use strict';
 const mounted=new WeakMap();
 const threshold=32,interval=300,gestureGap=180;
 function adjacent(items,index,direction,permitted){
  if(direction!==1&&direction!==-1)return -1;
  for(let i=index+direction;i>=0&&i<items.length;i+=direction)if(permitted(items[i]))return i;
  return -1;
 }
 function isAutoAllowed(kind,item){
  // Locked history requires an explicit click/Enter; no accidental auth modal.
  return !(kind==='navigation'&&item.hash==='#reportHistory'&&item.dataset.locked==='true');
 }
 function wheelDelta(event){
  const unit=event.deltaMode===1?16:event.deltaMode===2?120:1;
  return (Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY)*unit;
 }
 function mount(group){
  if(!group||mounted.has(group))return;
  const kind=group.dataset.detailRail;
  if(kind!=='navigation'&&kind!=='filter')return;
  const items=()=>[...group.children].filter(el=>!el.hidden&&!el.disabled&&el.matches('a[href],button'));
  const active=list=>Math.max(0,list.findIndex(el=>el.getAttribute(kind==='navigation'?'aria-expanded':'aria-pressed')==='true'));
  let lastStep=-Infinity,amount=0,lastWheel=-Infinity,lastDirection=0,drag=null,suppressUntil=0;
  const next=(direction)=>{
   const list=items();const i=adjacent(list,active(list),direction,item=>isAutoAllowed(kind,item));
   return i<0?null:list[i];
  };
  function reveal(item){
   if(!item||group.clientWidth<=0)return;
   const g=group.getBoundingClientRect(),b=item.getBoundingClientRect();
   const center=group.scrollLeft+(b.left+b.width/2)-(g.left+g.width/2);
   group.scrollTo({left:Math.max(0,Math.min(group.scrollWidth-group.clientWidth,center)),behavior:'instant'});
  }
  function activate(item,focus=false){
   if(!item)return false;
   if(focus)item.focus({preventScroll:true});
   item.click();reveal(item);return true;
  }
  function sync(){
   const list=items();const item=list[active(list)];
   if(!item)return;
   // Background renders should not recenter a fully visible active item.
   const g=group.getBoundingClientRect(),b=item.getBoundingClientRect();
   if(b.left<g.left||b.left+b.width>g.left+g.width)reveal(item);
  }
  mounted.set(group,{sync});
  group.addEventListener('wheel',e=>{
   if(e.ctrlKey||e.metaKey||e.altKey)return;
   const delta=wheelDelta(e);
   if(!Number.isFinite(delta)||!delta)return;
   const now=performance.now(),direction=Math.sign(delta);
   const fresh=now-lastWheel>gestureGap||direction!==lastDirection;
   const target=next(direction);
   if(!e.cancelable)return;
   // Stop a short inertial tail at the end, then return wheel input to the page.
   // A new deliberate gesture or a reversed direction is never held by this guard.
   if(!target){
    amount=0;
    if(!fresh&&now-lastStep<interval){e.preventDefault();lastWheel=now;return;}
    lastWheel=now;lastDirection=direction;return;
   }
   e.preventDefault();
   if(fresh)amount=0;
   lastWheel=now;lastDirection=direction;
   // A quick reversal is intentional, even within the momentum cooldown.
   if(!fresh&&now-lastStep<interval)return;
   amount+=delta;
   if(Math.abs(amount)>=threshold){amount=0;lastStep=now;activate(target);}
  },{passive:false});
  group.addEventListener('keydown',e=>{
   const list=items(),i=list.indexOf(e.target);
   if(i<0||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
   const index=e.key==='ArrowRight'?i+1:e.key==='ArrowLeft'?i-1:e.key==='Home'?0:e.key==='End'?list.length-1:-1;
   if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;
   if(index<0||index>=list.length)return;
   e.preventDefault();const item=list[index];item.focus({preventScroll:true});reveal(item);
   if(isAutoAllowed(kind,item)&&item!==list[active(list)])activate(item);
  });
  group.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||e.button!==0||e.pointerType==='mouse'||drag)return;
   suppressUntil=0;drag={id:e.pointerId,x:e.clientX,y:e.clientY,horizontal:false};
  });
  group.addEventListener('pointermove',e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(!drag.horizontal){
    if(Math.abs(dy)>10&&Math.abs(dy)>=Math.abs(dx)){drag=null;return;}
    if(Math.abs(dx)<10||Math.abs(dx)<=Math.abs(dy)*1.2)return;
    drag.horizontal=true;group.setPointerCapture?.(e.pointerId);
   }
  });
  function finish(e,cancel){
   if(!drag||drag.id!==e.pointerId)return;
   const d=drag;drag=null;
   if(group.hasPointerCapture?.(e.pointerId))group.releasePointerCapture(e.pointerId);
   if(!d.horizontal)return;
   suppressUntil=performance.now()+400;
   const dx=e.clientX-d.x,dy=e.clientY-d.y;
   if(!cancel&&Math.abs(dx)>=threshold&&Math.abs(dx)>Math.abs(dy)*1.2)activate(next(dx<0?1:-1));
  }
  group.addEventListener('pointerup',e=>finish(e,false));
  group.addEventListener('pointercancel',e=>finish(e,true));
  group.addEventListener('lostpointercapture',e=>{if(e.target===group)finish(e,true);});
  group.addEventListener('click',e=>{
   if(e.detail!==0&&performance.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();}
  },true);
  sync();
 }
 const api=Object.freeze({mount,sync(group){mounted.get(group)?.sync();}});
 if(typeof module==='object'&&module.exports){module.exports={adjacent,isAutoAllowed,wheelDelta,mount,sync:api.sync};return;}
 window.BeaguDetailRails=api;
 function start(){document.querySelectorAll('[data-detail-rail]').forEach(mount);}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
