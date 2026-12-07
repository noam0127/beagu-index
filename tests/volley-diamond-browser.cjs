/* Offline production markup/CSS/game rendering, sharing the existing CI browser. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');

module.exports=async function(browser){
 const root=path.resolve(__dirname,'..'),output=path.join(root,'artifacts/v1112/volley-special');
 fs.mkdirSync(output,{recursive:true});
 const read=file=>fs.readFileSync(path.join(root,file),'utf8');
 const original=read('teacher-volleyball.html');
 const inlineScripts=[...original.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(match=>match[1]);
 let game=inlineScripts.find(source=>source.includes('const cinematic=window.BeaguVolleyCinematic'));
 assert(game,'Volleyball production game IIFE must exist');
 // Preserve every production stylesheet and inline style in its original order.
 // Service and navigation scripts are omitted; all browser requests are blocked.
 const html=original.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*rel="stylesheet"[^>]*>/gi,tag=>{
  const href=tag.match(/href="([^"]+)"/)?.[1];
  if(!href||/^(?:https?:)?\/\//.test(href))return '';
  return '<style data-original-href="'+href+'">'+read(href.split('?')[0])+'</style>';
 });
 // Expose the real game loop only in the test's in-memory source. No match is
 // started, no service is contacted, and the production source stays unchanged.
 const hook=`
  window.__specialQA={state,special,cinematic,ctx,canvas,courtElement,
    setup(mode,full){
      state.phase='playing';pauseOverlay.hidden=true;setStatus('');state.activeFrames=420;state.flash=0;state.impactFrames=0;
      state.leftScore=7;state.rightScore=4;special.reset();resetPositions();
      ball.x=245;ball.y=185;ball.vx=0;ball.vy=0;state.hitStopFrames=0;
      for(let i=0;i<(mode==='charging'?5:10);i++)special.charge({vx:4,vy:4,ballY:200,playerVy:0});
      if(mode==='armed')special.arm();
      if(mode==='point')state.phase='point';
      if(mode==='paused')pause();
      courtElement.classList.toggle('arcade-fullscreen-fallback',full);
      document.documentElement.classList.toggle('arcade-fullscreen-document',full);
      syncUI();syncSpecialHUD();render();cinematic.hide();
    },
    showPhase(phase,ratio=.5){
      state.phase='playing';pauseOverlay.hidden=true;syncUI();
      special.reset();ball.x=245;ball.y=185;
      for(let i=0;i<10;i++)special.charge({vx:4,vy:4,ballY:200,playerVy:0});
      special.arm();beginSpecial(ball);
      for(let i=0;i<100&&special.view().phase!==phase;i++)stepSpecial();
      if(special.view().phase!==phase)throw new Error('Special phase unreachable: '+phase);
      const frames=Math.floor(special.view().duration*ratio);
      for(let i=0;i<frames;i++)stepSpecial();
      this.paint();return special.view();
    },
    paint(){render();syncSpecialHUD();if(state.phase==='playing')cinematic.renderOverlay(special.view());else cinematic.hide();},
    advance(frames){for(let i=0;i<frames;i++)stepSpecial();this.paint();},
    pause(){pause();this.paint();}
  };
`;
 game=game.replace(/\n\s*syncUI\(\);\n\s*render\(\);\n\s*requestAnimationFrame\(frame\);\n\}\)\(\);\s*$/,hook+'\n  syncUI();render();\n})();');
 assert(game.includes('window.__specialQA'),'Game test hook must replace only the final frame scheduling');
 const stubs=`
  Math.random=()=>.2;
  window.BeaguArcadeResult={create:()=>({setVisible(){},show(){},clear(){}})};
  window.ArcadeSchoolPicker=class{attachRecommendation(){}get(){return {eligible:true,school_name:'검증초등학교',difficulty:'normal'};}setLocked(){}focus(){}resetForChange(){}};
  window.BeaguFireCourtBgm={create:()=>({setStage(){},sync(){},getContext(){return null},unlock(){return null}}),volleyballStage:()=>0};
 `;
 const modules=['js/volley-touch-v1.js','js/volley-diamond-special-v1.js','js/volley-special-cinematic-v1.js'].map(read);
 const report={cases:[],screenshots:[],issues:[],errors:[],blockedRequests:0};
 const check=(condition,label,detail)=>{if(!condition)report.issues.push({label,...detail});};
 async function load(page){
  page.on('pageerror',error=>report.errors.push(error.message));
  await page.setContent(html,{waitUntil:'domcontentloaded'});
  await page.addScriptTag({content:stubs});
  for(const content of modules)await page.addScriptTag({content});
  await page.addScriptTag({content:game});
  assert(await page.evaluate(()=>!!window.__specialQA),'Game boot/render failed: '+report.errors.slice(-3).join('; '));
 }
 async function screenshot(page,name){
  await page.screenshot({path:path.join(output,name)});report.screenshots.push(name);
 }
 try{
  for(const [width,height] of [[320,640],[390,844],[844,390],[1440,900]]){
   const context=await browser.newContext({viewport:{width,height},hasTouch:width<1000,isMobile:width<1000,deviceScaleFactor:1,reducedMotion:'no-preference'});
   await context.route('**/*',route=>{report.blockedRequests++;return route.abort();});
   try{
    const page=await context.newPage();await load(page);
    for(const fullscreen of [false,true]){
     let stableControls;
     for(const mode of ['charging','ready','armed','point','paused']){
      await page.evaluate(({mode,fullscreen})=>window.__specialQA.setup(mode,fullscreen),{mode,fullscreen});
      // A wide non-fullscreen court is taller than a landscape viewport. Bring
      // its controls into view before hit testing, just as a user scrolls to them.
      if(!fullscreen)await page.locator('#volley-special-button').scrollIntoViewIfNeeded();
      const measured=await page.evaluate(()=>{
       const rect=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};};
       const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y));
       const hud=rect('.volley-special-hud'),button=rect('#volley-special-button'),pause=rect('#pause'),fullscreen=rect('.arcade-fullscreen-toggle'),caption=rect('.volley-special-caption'),label=rect('#volley-special-label'),value=rect('#volley-special-value'),court=rect('.court'),game=rect('#game');
       const center=document.elementFromPoint(button.x+button.width/2,button.y+button.height/2);
       return {hud,button,pause,fullscreenButton:fullscreen,caption,label,value,court,game,viewportHeight:innerHeight,hudHidden:document.querySelector('#volley-special-hud').hidden,buttonText:document.querySelector('#volley-special-button>span').textContent,pauseOverlayHidden:document.querySelector('#volley-pause-overlay').hidden,gauge:document.querySelector('#volley-special-value').textContent,hint:document.querySelector('#volley-special-hint').textContent,disabled:document.querySelector('#volley-special-button').disabled,
        buttonPauseOverlap:overlap(button,pause),buttonFullscreenOverlap:overlap(button,fullscreen),hudPauseOverlap:overlap(hud,pause),hudFullscreenOverlap:overlap(hud,fullscreen),
        specialTouch64:button.width>=64&&button.height>=64,pauseTouch44:pause.width>=44&&pause.height>=44,
        fullscreenTouch44:fullscreen.width>=44&&fullscreen.height>=44,
        captionOverflow:Math.max(0,value.right-caption.right,label.right+2-value.x),buttonCenterHitsSpecial:!!center?.closest('#volley-special-button'),hudCourtOverlap:Math.max(0,game.bottom-hud.y),coarse:matchMedia('(pointer:coarse)').matches};
      });
      const info={width,height,fullscreen,mode};report.cases.push({...info,...measured});
      for(const key of ['buttonPauseOverlap','buttonFullscreenOverlap','hudPauseOverlap','hudFullscreenOverlap','captionOverflow','hudCourtOverlap'])check(measured[key]<=1,key,{...info,value:measured[key]});
      check(measured.specialTouch64&&measured.pauseTouch44&&measured.fullscreenTouch44,'Spike needs a 64px target; both utility buttons need 44px targets',info);
      check(measured.fullscreenButton.right+8<=measured.hud.x,'Utility buttons have space before charge and attack',info);
      check(Math.abs(measured.pause.y-measured.fullscreenButton.y)<=1,'Pause and fullscreen align in the utility group',info);
      check(measured.buttonText==='스파이크'&&!measured.hudHidden,'Spike wording and stable control strip remain visible during rallies and pause',info);
      const position={height:measured.court.height,hudRight:measured.hud.right-measured.court.right,hudBottom:measured.hud.bottom-measured.court.bottom,buttonX:measured.button.x-measured.court.x};
      if(stableControls)check(Object.keys(position).every(k=>Math.abs(position[k]-stableControls[k])<=1),'Rally and pause transitions do not shift controls',{...info,position,stableControls});
      else stableControls=position;
      check(measured.hud.bottom<=measured.court.bottom+1&&measured.hud.x>=measured.court.x,'HUD stays within court control strip',info);
      check(measured.gauge===(mode==='charging'?'50%':'100%'),'Gauge and label agree',info);
      check(measured.disabled===(mode!=='ready'),'Only fully charged unarmed action is enabled',info);
      check(measured.pauseOverlayHidden===(mode!=='paused'),'Pause case uses the actual pause overlay',info);
      if(mode==='point')check(measured.hint==='다음 랠리','Rally break does not invite an inactive tap',info);
      if(mode==='ready'){
       check(measured.button.y>=0&&measured.button.bottom<=measured.viewportHeight+1,'Ready action is inside the viewport before hit testing',info);
       check(measured.buttonCenterHitsSpecial,'Special control must receive pointer input',info);
       check(measured.hint.includes(measured.coarse?'터치':'SPACE'),'Input hint matches pointer type',info);
       if(width===320||width===390){
        await page.waitForFunction(()=>{const fill=document.querySelector('#volley-special-fill');return fill.getBoundingClientRect().width>=fill.parentElement.clientWidth-.5;});
        await screenshot(page,'mobile-'+width+'-ready-'+(fullscreen?'fullscreen':'normal')+'.png');
       }
       if(measured.coarse)await page.locator('#volley-special-button').tap();
       else await page.keyboard.press('Space');
       check(await page.evaluate(()=>window.__specialQA.special.view().armed),'Actual touch/Space handler arms special',info);
      }
     }
     await page.evaluate(()=>window.__specialQA.showPhase('cutin',.5));
     const overlay=await page.evaluate(()=>{
      const c=document.querySelector('.volley-special-cutin'),r=c.getBoundingClientRect();
      // Test-only hit testing detects both clipping and a header painted above the cut-in.
      c.style.setProperty('pointer-events','auto','important');
      const coverage=[[2,2],[innerWidth-3,2],[innerWidth/2,innerHeight/2],[2,innerHeight-3],[innerWidth-3,innerHeight-3]].map(([x,y])=>({x,y,hit:document.elementFromPoint(x,y)===c,top:document.elementFromPoint(x,y)?.tagName}));
      c.style.removeProperty('pointer-events');
      return {x:r.x,y:r.y,width:r.width,height:r.height,backingWidth:c.width,backingHeight:c.height,hidden:c.hidden,count:document.querySelectorAll('.volley-special-cutin').length,coverage,viewportWidth:innerWidth,viewportHeight:innerHeight};
     });
     const info={width,height,fullscreen};report.cases.push({...info,mode:'cutin',overlay});
     check(Math.abs(overlay.x)<=1&&Math.abs(overlay.y)<=1&&Math.abs(overlay.width-overlay.viewportWidth)<=1&&Math.abs(overlay.height-overlay.viewportHeight)<=1,'Cut-in fills viewport',info);
     check(overlay.coverage.every(point=>point.hit),'Cut-in covers header and all viewport corners',{...info,coverage:overlay.coverage});
     check(!overlay.hidden&&overlay.count===1,'Cut-in uses one visible canvas',info);
     if(width===1440&&!fullscreen)await screenshot(page,'desktop-cutin.png');
     await page.evaluate(()=>window.__specialQA.pause());
     const pauseHides=await page.locator('.volley-special-cutin').evaluate(c=>c.hidden&&getComputedStyle(c).display==='none');
     await page.evaluate(()=>window.__specialQA.pause());
     const resumeShows=await page.locator('.volley-special-cutin').evaluate(c=>!c.hidden&&document.querySelectorAll('.volley-special-cutin').length===1);
     report.cases.push({...info,mode:'cutin-pause-resume',pauseHides,resumeShows});
     check(pauseHides&&resumeShows,'Pause hides and resume reuses cut-in',info);
     for(const phase of ['preview','flight','impact']){
      const view=await page.evaluate(phase=>window.__specialQA.showPhase(phase,.6),phase);
      const hidden=await page.locator('.volley-special-cutin').evaluate(c=>c.hidden&&getComputedStyle(c).display==='none');
      report.cases.push({...info,mode:phase,view,overlayHidden:hidden});
      check(hidden,'Non-cut-in phases must hide overlay',{...info,phase});
      if(width===1440&&!fullscreen||width===390&&fullscreen&&phase==='preview')await screenshot(page,`${width}-${phase}-${fullscreen?'fullscreen':'normal'}.png`);
     }
    }
    await page.evaluate(()=>window.__specialQA.showPhase('cutin',.5));
    await page.setViewportSize({width:width+17,height:height+23});
    const resize=await page.evaluate(()=>{window.__specialQA.paint();const c=document.querySelector('.volley-special-cutin'),r=c.getBoundingClientRect();return {width:r.width,height:r.height,backingWidth:c.width,backingHeight:c.height,count:document.querySelectorAll('.volley-special-cutin').length,viewportWidth:innerWidth,viewportHeight:innerHeight};});
    report.cases.push({width,height,mode:'resize',resize});
    check(Math.abs(resize.width-resize.viewportWidth)<=1&&Math.abs(resize.height-resize.viewportHeight)<=1&&resize.backingWidth===Math.round(resize.viewportWidth)&&resize.backingHeight===Math.round(resize.viewportHeight)&&resize.count===1,'Resize refreshes backing store without a second overlay',{width,height,resize});
    if(width===1440){
     const reduced=await context.newPage();await reduced.emulateMedia({reducedMotion:'reduce'});await load(reduced);
     await reduced.evaluate(()=>{window.__specialQA.setup('ready',true);window.__specialQA.showPhase('cutin',0);});
     const still=await reduced.evaluate(()=>document.querySelector('.volley-special-cutin').toDataURL());
     await reduced.evaluate(()=>window.__specialQA.advance(2));
     check(still===await reduced.evaluate(()=>document.querySelector('.volley-special-cutin').toDataURL()),'Reduced-motion cut-in stays visually static',{});
     await reduced.evaluate(()=>window.__specialQA.advance(30));
     const ended=await reduced.evaluate(()=>({phase:window.__specialQA.special.view().phase,game:window.__specialQA.state.phase,hidden:document.querySelector('.volley-special-cutin').hidden}));
     report.cases.push({width,height,mode:'reduced-motion',ended});
     check(ended.phase==='idle'&&ended.game==='point'&&ended.hidden,'Reduced-motion sequence returns to scoring without render errors',{});
     await reduced.close();
    }
   }finally{await context.close();}
  }
 }finally{fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2));}
 assert.equal(report.errors.length,0,'Special browser errors: '+report.errors.slice(0,6).join('; '));
 assert.equal(report.issues.length,0,'Special visual failures: '+JSON.stringify(report.issues.slice(0,12)));
 console.log('PASS special: '+report.cases.length+' offline production render/layout cases; screenshots in artifacts/v1112/volley-special');
};
