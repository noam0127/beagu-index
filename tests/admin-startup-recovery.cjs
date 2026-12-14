// Exercise the real admin documents and optional modules with no external traffic.
'use strict';
const assert = require('node:assert/strict');
const origin = 'https://admin-recovery.invalid';
const sdk = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.58.0/dist/umd/supabase.js';

module.exports = async function checkAdminStartup(browser) {
  await Promise.all(['admin.html','admin-updates.html'].map(async path => {
    const updates = path === 'admin-updates.html';
    const page = await browser.newPage({viewport:{width:updates ? 390 : 1366,height:850}});
    page.setDefaultTimeout(6000);
    await page.clock.install();
    const login = page.locator(updates ? '#releaseLogin' : '#adminLogin');
    const dashboard = page.locator(updates ? '#releaseDashboard' : '#adminDashboard');
    const retry = page.getByRole('link',{name:'관리 화면 다시 열기'});
    const errors = [], actions = [];
    let mode, sdkCount, configCount, entryCount;
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url()), file = url.pathname.slice(1);
      const js = body => route.fulfill({contentType:'text/javascript',body});
      if (url.origin + url.pathname === sdk && req.method() === 'GET') {
        sdkCount++;
        if (mode === 'noSDK' || (mode === 'firstEmpty' && sdkCount === 1)) return js('');
        return js(`window.supabase={createClient(){return {auth:{getSession:async()=>{
          if ('${mode}' === 'reject') throw Error('SDK read failed');
          if ('${mode}' === 'delay') await new Promise(resolve=>window.finishRead=resolve);
          const session=['emptyResponse','delay'].includes('${mode}') ? {access_token:'fixture'} : null;
          return {data:{session}};
        }}}}};`);
      }
      if (url.origin !== origin) { errors.push('unexpected origin'); return route.abort(); }
      if (req.method() === 'POST') {
        const {action} = req.postDataJSON();
        actions.push(action);
        if (mode === 'emptyResponse' && action === (updates ? 'verify' : 'status'))
          return route.fulfill({status:200,contentType:'application/json',body:''});
        return route.abort();
      }
      if (req.method() !== 'GET') { errors.push('unexpected method'); return route.abort(); }
      if (file === path) return route.fulfill({path});
      if (file === 'js/supabase-config.js') {
        configCount++;
        if (mode === 'noConfig' || (mode === 'firstEmpty' && configCount === 1)) return js('');
        return js(`const SUPABASE_URL=location.origin, SUPABASE_PUBLISHABLE_KEY='fixture';
          const supabaseClient=window.supabase?.createClient?.() ?? null;`);
      }
      if (file === 'js/beagu-admin-updates-v1.js' || file === 'js/beagu-admin-access-v1.js') {
        entryCount++;
        if (mode === 'noEntry' || (mode === 'firstEmpty' && entryCount === 1)) return js('');
      }
      if (/^js\/[a-zA-Z0-9.-]+\.js$/.test(file)) return route.fulfill({path:file});
      if (file.endsWith('.css')) return route.fulfill({contentType:'text/css',body:''});
      return route.abort();
    });
    try {
      for (mode of ['firstEmpty','noConfig','noSDK','noEntry','reject','delay','emptyResponse']) {
        sdkCount = configCount = entryCount = actions.length = 0;
        await page.goto(origin+'/'+path);
        if (mode === 'delay') {
          await page.waitForFunction(()=>typeof window.finishRead === 'function');
          await page.clock.fastForward(13000);
          await login.waitFor();
          await page.evaluate(()=>window.finishRead());
          await page.clock.fastForward(5000);
        } else if (mode.startsWith('no')) {
          await retry.waitFor();
          const target = new URL(await retry.getAttribute('href'),origin);
          assert.equal(target.origin,origin);
          assert.equal(target.pathname,'/'+path.slice(0,-5));
        } else await login.waitFor();
        assert.equal(await dashboard.isVisible(),false);
        assert.equal(sdkCount, ['firstEmpty','noSDK'].includes(mode) ? 2 : 1);
        assert.equal(configCount, ['firstEmpty','noConfig'].includes(mode) ? 2 : 1);
        assert.equal(entryCount, ['firstEmpty','noEntry'].includes(mode) ? 2 : 1);
        assert.deepEqual(actions,mode === 'emptyResponse' ? [updates ? 'verify' : 'status'] : []);
        assert.deepEqual(errors,[]);
      }
      console.log('PASS',path,'SDK/config/entry retries, timeout, late session, empty response, access denied');
    } finally { await page.close(); }
  }));
};
