/* Shared presentation-only rotary picker. Existing selection handlers remain authoritative. */
(() => {
  'use strict';
  const mounted=new WeakMap(), nativeMounted=new WeakMap();
  const wrap=(i,n)=>n?((i%n)+n)%n:0;
  function positions(n,i){
    return Array.from({length:n},(_,j)=>j===i?'center':
      j===wrap(i+1,n)?'next':j===wrap(i-1,n)?'previous':'off');
  }
  function button(text,label){
    const el=document.createElement('button');
    el.type='button';el.textContent=text;if(label)el.setAttribute('aria-label',label);
    return el;
  }
  function gesture(track,step){
    let drag=null,suppressUntil=0;
    function clear(e,cancel){
      if(!drag||drag.id!==e.pointerId)return;
      const d=drag;drag=null;
      track.style.removeProperty('--beagu-rotary-drag');
      if(track.hasPointerCapture?.(e.pointerId))track.releasePointerCapture(e.pointerId);
      if(d.active){
        suppressUntil=performance.now()+400;
        const dx=e.clientX-d.x,dy=e.clientY-d.y;
        if(!cancel&&Math.abs(dx)>=32&&Math.abs(dx)>Math.abs(dy)*1.2)step(dx<0?1:-1);
      }
    }
    track.addEventListener('pointerdown',e=>{
      if(e.pointerType==='mouse'||!e.isPrimary||e.button!==0||drag)return;
      suppressUntil=0;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,active:false};
    });
    track.addEventListener('pointermove',e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.active){
        if(Math.abs(dy)>10&&Math.abs(dy)>=Math.abs(dx)){drag=null;return;}
        if(Math.abs(dx)<10||Math.abs(dx)<=Math.abs(dy)*1.2)return;
        drag.active=true;track.setPointerCapture?.(e.pointerId);
      }
      track.style.setProperty('--beagu-rotary-drag',Math.max(-24,Math.min(24,dx*.28))+'px');
    });
    track.addEventListener('pointerup',e=>clear(e,false));
    track.addEventListener('pointercancel',e=>clear(e,true));
    // Touch starts with implicit capture on a child. Ignore its bubbled loss
    // when capture transfers to this track; only loss of our own capture cancels.
    track.addEventListener('lostpointercapture',e=>{if(e.target===track)clear(e,true);});
    track.addEventListener('click',e=>{
      if(e.detail!==0&&performance.now()<suppressUntil){
        e.preventDefault();e.stopImmediatePropagation();
      }
    },true);
  }
  function attachButtons(group,{kind='year'}={}){
    if(!group)return;
    let state=mounted.get(group);
    if(!state){
      const shell=document.createElement('div');
      shell.className='beagu-rotary-shell';shell.dataset.rotaryKind=kind;
      const noun=kind==='level'?'레벨':'연도';
      const previous=button('‹','이전 '+noun),next=button('›','다음 '+noun);
      previous.className=next.className='beagu-rotary-arrow';
      if(!group.parentNode)return;
      group.before(shell);shell.append(previous,group,next);
      group.classList.add('beagu-rotary-track');
      state={shell,previous,next,items:[],index:0,lastKey:null,direction:0};
      mounted.set(group,state);
      const choose=i=>{
        const n=state.items.length;
        if(n<2)return;
        const target=state.items[wrap(i,n)];
        if(target!==state.items[state.index])target.click();
      };
      const step=d=>{state.direction=d;choose(state.index+d);};
      previous.addEventListener('click',()=>step(-1));
      next.addEventListener('click',()=>step(1));
      gesture(group,step);
      group.addEventListener('keydown',e=>{
        if(e.defaultPrevented||!state.items.includes(e.target))return;
        const d=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
        if(!d&&e.key!=='Home'&&e.key!=='End')return;
        e.preventDefault();state.direction=d;
        choose(d?state.index+d:e.key==='Home'?0:state.items.length-1);
        const fresh=mounted.get(group);
        if(group.isConnected)fresh?.items[fresh.index]?.focus({preventScroll:true});
      });
    }
    const items=[...group.children].filter(b=>b.tagName==='BUTTON'&&!b.disabled&&!b.hidden);
    const index=Math.max(0,items.findIndex(b=>b.getAttribute('aria-selected')==='true'||b.getAttribute('aria-pressed')==='true'));
    const pos=positions(items.length,index);
    state.items=items;state.index=index;
    for(const child of group.children){
      const i=items.indexOf(child);
      child.dataset.rotaryPos=i<0?'off':pos[i];
      if(i>=0)child.tabIndex=i===index?0:-1;
    }
    state.shell.hidden=group.hidden||items.length===0;
    state.previous.disabled=state.next.disabled=items.length<2;
    state.shell.dataset.rotaryCount=String(items.length);
    const active=items[index];
    const key=active?(active.dataset.year||active.dataset.rotaryValue||active.textContent):null;
    if(active&&state.lastKey!==null&&key!==state.lastKey&&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches&&typeof active.animate==='function'){
      const d=state.direction||1;
      active.animate([{transform:'translateX('+(d*15)+'px) rotateY('+(-d*25)+'deg)',opacity:.75},
        {transform:'translateX(0) rotateY(0)',opacity:1}],{duration:190,easing:'ease-out'});
    }
    state.lastKey=key;state.direction=0;
  }
  function clearButtons(group){
    const state=mounted.get(group);
    if(state){state.items=[];state.index=0;state.lastKey=null;state.shell.hidden=true;}
  }
  function attachSelect(select){
    if(!select||select.multiple||nativeMounted.has(select)||!select.parentNode)return;
    const options=[...select.options].filter(o=>!o.disabled&&!o.hidden);
    if(!options.length)return;
    const group=document.createElement('div');
    group.className='beagu-rotary-options';group.setAttribute('role','group');
    const label=select.getAttribute('aria-label')||select.labels?.[0]?.textContent.trim()||'연도 선택';
    group.setAttribute('aria-label',label);
    const key=select.dataset.rotaryKey||select.id||'';
    if(key)group.dataset.rotaryKey=key;
    const refresh=()=>{
      [...group.children].forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.rotaryValue===select.value)));
      attachButtons(group);
    };
    for(const option of options){
      const b=button(option.textContent);b.dataset.rotaryValue=option.value;
      b.addEventListener('click',()=>{
        if(select.value===option.value){b.focus({preventScroll:true});return;}
        select.value=option.value;
        refresh();
        select.dispatchEvent(new Event('change',{bubbles:true}));
        const current=group.isConnected?group:[...document.querySelectorAll('.beagu-rotary-options[data-rotary-key]')].find(x=>key&&x.dataset.rotaryKey===key);
        current?.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
      });
      group.append(b);
    }
    const anchor=select.closest('label')||select;
    anchor.after(group);
    nativeMounted.set(select,group);
    select.setAttribute('data-beagu-rotary-native','');
    select.hidden=true;
    select.addEventListener('change',refresh);
    refresh();
  }
  function mountLevels(){
    const cards=document.querySelector('.beagu-level-guide-cards');
    if(!cards||cards.dataset.rotaryReady)return;
    const articles=[...cards.querySelectorAll(':scope > .beagu-level-guide-card[data-tier]')].filter(a=>!a.hidden);
    if(articles.length<2)return;
    const group=document.createElement('div');
    group.className='beagu-rotary-options';group.setAttribute('role','group');group.setAttribute('aria-label','안내 레벨 선택');
    const raw=document.getElementById('beaguLevelState')?.dataset.level;
    let selected=articles.some(a=>a.dataset.tier===raw)?raw:articles[0].dataset.tier;
    let manuallySelected=false;
    const update=()=>{
      for(const b of group.children)b.setAttribute('aria-pressed',String(b.dataset.rotaryValue===selected));
      for(const a of articles)a.classList.toggle('beagu-rotary-current-card',a.dataset.tier===selected);
      attachButtons(group,{kind:'level'});
    };
    for(const article of articles){
      const b=button('Lv.'+article.dataset.tier,'레벨 '+article.dataset.tier+' 안내');
      b.dataset.rotaryValue=article.dataset.tier;
      b.addEventListener('click',()=>{manuallySelected=true;selected=b.dataset.rotaryValue;update();b.focus({preventScroll:true});});
      group.append(b);
    }
    cards.before(group);update();cards.dataset.rotaryReady='true';
    window.addEventListener('beagu:level-state-updated',()=>{
      if(manuallySelected)return;
      const level=document.getElementById('beaguLevelState')?.dataset.level;
      if(articles.some(a=>a.dataset.tier===level)&&selected!==level){selected=level;update();}
    });
  }
  function start(){
    const year=document.getElementById('yearGrid');if(year?.children.length)attachButtons(year);
    const tier=document.getElementById('tierSelector');if(tier?.children.length&&tier.dataset.detailAccess!=='compact')attachButtons(tier,{kind:'level'});
    document.querySelectorAll('#tc-ha-year,.compare-selection-year select').forEach(attachSelect);
    document.querySelectorAll('.tc-rs-years').forEach(g=>attachButtons(g));
    mountLevels();
  }
  window.BeaguRotary=Object.freeze({attachButtons,clearButtons,attachSelect});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
