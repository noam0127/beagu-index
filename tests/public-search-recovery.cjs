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
          return route.fulfill({contentType:'text/html',body:'<h1>상세</h1>'});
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
