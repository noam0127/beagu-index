'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
(async()=>{
 const src=fs.readFileSync('js/beagu-2026-edited-admin-v1.js','utf8');
 const panel=src.slice(src.indexOf('function domain50Panel('),src.indexOf('function mount(role)'));
 const browser=await chromium.launch(fs.existsSync('/usr/bin/chromium')?{executablePath:'/usr/bin/chromium'}:{});
 try{
 const page=await browser.newPage();
 await page.route('**/*',r=>r.abort());
 await page.setContent('<main></main>');
 await page.addScriptTag({content:`let generation=0,owner=false;const el=(t,s)=>{const n=document.createElement(t);n.textContent=s||'';return n;};
 const supabaseClient={auth:{getSession:async()=>({data:{session:{access_token:'fixture'}}})}},SUPABASE_URL='https://fixture.invalid';
 window.ops=[];let state='READY';
 window.fetch=async(_,o)=>{const b=JSON.parse(o.body);window.ops.push(b);
  if(b.step==='register')state='PENDING';if(b.step==='retract')state='RETRACTED';
  return {ok:true,json:async()=>({state,schools:2,items:4,digest:'a'.repeat(64),unexpected:'MASK_ME'})}};
 ${panel}
 const p=domain50Panel(0);document.querySelector('main').append(p);p.open=true;
 window.asOwner=()=>owner=true;window.expire=()=>generation++;`});
 const button=i=>page.locator('button').nth(i);
 const ops=()=>page.evaluate(()=>window.ops.map(x=>x.step));
 await button(0).click();assert.deepEqual(await ops(),[]);
 await page.evaluate(()=>window.asOwner());await button(0).click();
 assert.deepEqual(await ops(),['preview']);assert.ok(await button(1).isVisible());
 page.once('dialog',d=>d.dismiss());await button(1).click();assert.deepEqual(await ops(),['preview']);
 page.on('dialog',d=>d.accept());await button(1).click();assert.ok(await button(2).isVisible());
 await button(2).click();await page.evaluate(()=>window.expire());await button(0).click();
 assert.deepEqual(await ops(),['preview','register','retract']);
 assert.doesNotMatch(await page.locator('body').innerText(),/MASK_ME|aaaaaaaa/);
 console.log('PASS masked controls, cancel, explicit pending action, retraction, expired owner');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
