// Run with Node and Playwright. All traffic is intercepted, including third-party scripts.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

const origin = 'https://example.invalid';
const roster = {schema_version:2,source:'public.schools',count:3,rows:[
  ['1000001','테스트초등학교','강원','강릉교육지원청','공립'],
  ['1000002','테스트초등학교','경북','청도교육지원청','공립'],
  ['1000003','바다초등학교','부산','동래교육지원청','공립']
]};
module.exports = async function checkRecovery(browser) {
    await checkAdminRecovery(browser);
    await require('./admin-startup-recovery.cjs')(browser);

    await Promise.all([390,1366].map(async width => {
      const page = await browser.newPage({viewport:{width,height:815}});
      page.setDefaultTimeout(6800);
      let invalid=false,requests=0;
      const details = [];
      await page.route('**/*',async route => {
        const r=route.request(), u=new URL(r.url()), p=u.pathname.slice(1);
        if (u.origin!==origin || r.method()!=='GET') return route.abort();
        if (['index.html','search.html','admin-updates.html','js/public-search-recovery-v1.js'].includes(p) ||
            /^styles\/[a-z\d.-]+\.css$/.test(p) && fs.existsSync(p))
          return route.fulfill({path:p});
        if (p==='data/public-compare-school-directory-v1.json') {
          requests++;
          return route.fulfill({contentType:'application/json',body:invalid||requests===1?'':JSON.stringify(roster)});
        }
        if (p==='school-report.html') {
          details.push(u.search);
          return route.fulfill({path:p});
        }
        if (page.url().includes('/school-report.html?')) {
          if (p==='js/mbti-edited-adapter.js') return route.fulfill({contentType:'text/javascript',body:''});
          if (p==='js/supabase-config.js' && !u.search) return route.fulfill({contentType:'text/javascript',body:''});
          if (p==='js/supabase-config.js') return route.fulfill({contentType:'text/javascript',body:`
            const SUPABASE_URL=location.origin;
            const supabaseClient={from(table){return {
              select(){return this},eq(){return this},order(){return this},limit(){return this},
              async maybeSingle(){return {data:table==='schools'?{school_id:'1000003',school_name:'바다초등학교',sido:'부산',support_office:'동래교육지원청'}:null}},
              data:[]
            }}};`});
          if (/^js\/[a-zA-Z0-9_.-]+\.js$/.test(p) && fs.existsSync(p)) return route.fulfill({path:p});
          return route.fulfill({contentType:'application/json',body:'{}'});
        }
        return route.fulfill({contentType:p.endsWith('.js')?'text/javascript':'text/html',body:''});
      });
      await page.goto(origin+'/index.html');
      const q=page.locator('#homeSchoolSearch'), links=page.locator('[aria-label="공개 학교 명부"] a');
      await q.fill('테스트초');
      await links.nth(1).waitFor();
      assert.equal(requests,2);
      assert.match(await links.first().innerText(),/강릉/);
      await page.locator('.beagu-home-school-search button[type=submit]').click();
      await links.nth(1).waitFor();
      assert.equal(await links.count(),2);
      assert.ok(await links.first().evaluate(a=>a.getBoundingClientRect().top < innerHeight));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await q.fill('바다초'); await q.press('Enter');
      await links.first().waitFor(); assert.equal(await links.count(),1);
      await links.first().click(); await page.waitForURL('**/school-report.html?school_id=1000003');
      assert.deepEqual(details,['?school_id=1000003']);
      await page.locator('#schoolName').filter({hasText:'바다초등학교'}).waitFor({state:'attached'});
      assert.equal(await page.evaluate(()=>typeof window.BeaguMBTIEditedAdapterCandidate),'undefined');
      assert.equal(await page.evaluate(()=>typeof window.BeaguRegisteredMBTI?.detailController),'function');
      assert.doesNotMatch(await page.locator('#searchHelp').textContent(),/초기화 중 오류/);
      console.log('PASS school name without MBTI adapter',width);
      await page.goto(origin+'/search.html?q='+encodeURIComponent('강릉'));
      await links.first().waitFor();
      assert.equal(await links.first().getAttribute('href'),'school-report.html?school_id=1000001');
      await page.locator('#searchInput').fill('바다초');
      await page.locator('#searchInput').press('Enter');
      await links.first().waitFor();assert.match(await links.first().innerText(),/바다초/);
      await page.goto(origin+'/index.html');
      await page.evaluate(()=>{
        const form = document.querySelector('.beagu-home-school-search');
        form.addEventListener('submit',e=>{
          e.preventDefault();
          const frame = document.getElementById('homeSchoolProtected');
          frame.hidden=false; frame.srcdoc='<main>지역 검색</main>';
        },true);
      });
      await q.fill('테스트초');await q.press('Enter');await links.nth(1).waitFor();
      await page.evaluate(()=>document.getElementById('homeSchoolProtected').contentDocument.body.innerHTML='<div id="results"><div class="school-card"></div></div>');
      await links.first().waitFor({state:'detached'});
      await page.reload(); invalid=true;
      await q.fill('바다초'); await q.press('Enter');
      await page.getByRole('link',{name:'학교 비교에서 찾기'}).waitFor();
      invalid=false;await page.getByRole('button',{name:'다시 시도'}).click();
      await links.first().waitFor();
      await page.goto(origin+'/admin-updates.html');
      await page.getByRole('link',{name:'관리 화면 다시 열기'}).waitFor();
      assert.equal(await page.locator('#releaseDashboard').isVisible(),false);
      console.log('PASS',width,'preview, button, Enter, details, region, empty frame, late primary result, retry, admin');
      await page.close();
    }));
};

async function checkAdminRecovery(browser) {
  const page=await browser.newPage();
  page.setDefaultTimeout(5500);
  const errors=[], actions=[];
  let missing=true, emptyEntry=true, denied=false, requests=0, entries=0;
  const prod='a'.repeat(40);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*', async route=>{
    const req=route.request(), url=new URL(req.url()), p=url.pathname.slice(1);
    if (url.origin!==origin) return route.abort();
    if (req.method()==='POST') {
      const {action}=req.postDataJSON();
      actions.push(action);
      if (action==='verify') return route.fulfill({json:{permitted:true,role:'owner',mfa_verified:!denied}});
      if (action==='status') return route.fulfill({json:{state:{production_sha:prod,production_version:'v2.00.16'},direct_release_v1:true}});
      return route.abort();
    }
    if (p==='release-info.json') return route.fulfill({json:{environment:'production',version:'v2.00.16',commit:prod}});
    if (p==='admin.html' || p==='admin-updates.html') return route.fulfill({path:p});
    const js=body=>route.fulfill({contentType:'text/javascript',body});
    if (p==='js/supabase-config.js') {
      requests++;
      if (missing && !url.search) return js('');
      return js(`
        const SUPABASE_URL=location.origin, SUPABASE_PUBLISHABLE_KEY='fixture';
        const supabaseClient={auth:{getSession:async()=>({data:{session:location.pathname==='/admin.html'?null:{access_token:'fixture'}}})}};`);
    }
    if (['js/beagu-admin-updates-v1.js','js/beagu-admin-access-v1.js'].includes(p)) {
      entries++;
      if (emptyEntry && !url.search.includes('recover-2001602')) return js('');
      return route.fulfill({path:p});
    }
    if(p.endsWith('.css'))return route.fulfill({contentType:'text/css',body:''});
    return js('');
  });
  try {
    await page.goto(origin+'/admin-updates.html');
    await page.locator('#releaseDashboard').waitFor();
    assert.equal(requests,2);assert.equal(entries,2);
    assert.deepEqual(actions,['verify','status']);
    assert.equal(await page.locator('#releaseQuickApply').isEnabled(),false);
    await page.goto(origin+'/admin.html');
    await page.locator('#adminLogin').waitFor();
    assert.equal(requests,4);assert.equal(entries,4);
    assert.deepEqual(actions,['verify','status']);
    missing=emptyEntry=false;denied=true;
    await page.goto(origin+'/admin-updates.html');
    await page.locator('#releaseLogin').waitFor();
    assert.equal(requests,5);assert.equal(entries,5);
    assert.equal(await page.locator('#releaseDashboard').isVisible(),false);
    assert.deepEqual(actions,['verify','status','verify']);
    assert.deepEqual(errors,[]);
    console.log('PASS missing config and admin entries, single verify/status, no writes, MFA denial');
  } finally { await page.close(); }
}
