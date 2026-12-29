/* Browser audio smoke test for the isolated game. No external services. */
const { chromium }=require("playwright");
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'..'),BASE=path.resolve(process.env.STARLIGHT_BASE||ROOT);
const mediaPath='assets/audio/starlight-grieg-v1.mp3';
const audio=fs.readFileSync(path.join(ROOT,mediaPath));
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||undefined,args:['--disable-gpu','--disable-software-rasterizer']});
 try{
  const pg=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});
  const errors=[],unknown=[];let count=0;
  pg.on('pageerror',e=>errors.push(e.message));
  pg.on('console',msg=>{if(msg.type()==='error')console.log('browser error',msg.text())});
  await pg.route('**/*',route=>{
    let req=route.request();
    if(req.url()==='https://starlight.test/')return route.fulfill({contentType:'text/html',body:
      '<!doctype html><html lang="ko"><meta charset="utf-8"><main id="teacher-run-protected"><div class="stage"></div><button id="sound" aria-pressed="true"></button><button id="full"></button></main></html>'});
    if(req.url()==='https://starlight.test/'+mediaPath){
      count++;
      const bits=req.headers().range?.match(/bytes=(\d+)-(\d*)/);
      const from=bits?Number(bits[1]):0,to=bits&&bits[2]?Math.min(audio.length-1,Number(bits[2])):audio.length-1;
      let headers={'accept-ranges':'bytes','content-length':String(to-from+1)};
      if(bits)headers['content-range']='bytes '+from+'-'+to+'/'+audio.length;
      return route.fulfill({status:bits?206:200,contentType:'audio/mpeg',headers,body:audio.subarray(from,to+1)});
    }
    unknown.push(req.url());return route.abort();
  });
  await pg.goto('https://starlight.test/');
  await pg.addStyleTag({path:path.join(BASE,'styles/teacher-run-semester-v1.css')});
  for(const f of ['teacher-run-cast-v2','teacher-run-semester-v1','teacher-run-stars-v1'])await pg.addScriptTag({path:path.join(BASE,'js/'+f+'.js')});
  await pg.evaluate(()=>{
   const AudioCtor=window.Audio;
   window.tracks=[]; window.legacy=[];
   window.Audio=function(){const a=new AudioCtor();tracks.push(a);return a;};
   const E=TeacherSemester;
   window.TeacherSemester={...E,create(tier){const g=E.create(tier);window.s=g.s;return g;}};
  });
  await pg.addScriptTag({path:path.join(ROOT,'js/teacher-run-semester-ui-v1.js')});
  await pg.evaluate(()=>{
    const gate=document.querySelector('main');
    window.session=TeacherSemesterUI.open({stage:document.querySelector('.stage'),gate,full:document.getElementById('full'),
       school:{difficulty:'hard'},leave(){window.finished=true;},music:(active,n)=>{if(active)legacy.push(n);}});
    window.pump=t=>{if(!window.finished){session.frame(t);requestAnimationFrame(pump);}};
    requestAnimationFrame(pump);
  });
  const btn=id=>pg.locator('#semester [data-id="'+id+'"]');
  assert.equal(count,0);
  await btn('go').tap();
  await pg.waitForFunction(()=>tracks[0]?.currentTime>.24||legacy.length,null,{timeout:8500});
  let live=await pg.evaluate(()=>[tracks[0].duration,tracks[0].currentTime,tracks[0].readyState,tracks[0].error?.message,legacy.length,tracks[0].paused]);
  console.log('actual MP3 duration / time / state / error / legacy / paused',live);
  assert.ok(Math.abs(live[0]-190)<.1 && live[1]>.2 && live[2]>=2 && live[4]===0 && !live[5]);
  await btn('pause').tap();
  let t=await pg.evaluate(()=>tracks[0].currentTime);
  await pg.waitForTimeout(240);
  assert(await pg.evaluate(t=>tracks[0].paused&&Math.abs(tracks[0].currentTime-t)<.04,t));
  await btn('go').tap();await pg.waitForFunction(t=>tracks[0].currentTime>t+.15,t,{timeout:6000});
  await btn('sound').tap();assert(await pg.evaluate(()=>tracks[0].paused));
  await pg.waitForTimeout(450);
  await btn('sound').tap();
  await pg.waitForFunction(()=>!tracks[0].paused&&Math.abs(tracks[0].currentTime-s.time)<.35,null,{timeout:6000});
  await btn('pause').tap();await btn('back').tap();
  assert(await pg.evaluate(()=>finished&&tracks.length===1&&tracks[0].paused&&!tracks[0].getAttribute('src')&&legacy.length===0));
  assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);
  console.log('PASS real MP3 play, pause, resume, mute, resync and teardown, no external loads');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
