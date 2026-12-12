"""Actual checkout ESM modules, offline intercepted Chromium regression."""
from pathlib import Path
from urllib.parse import urlsplit
import json
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
HOST='https://v3-fixture.invalid'
PREFIX='/preview/beagu-v3/'
DATA={'/data/public-compare-school-directory-v1.json','/data/research-stories-v1.json'}
stamp=json.loads((ROOT/'data/public-compare-school-directory-v1.json').read_text(encoding='utf-8'))['generated_at']
def setup(browser,width,height,days):
    page=browser.new_page(viewport={'width':width,'height':height},is_mobile=width<768,has_touch=width<768,service_workers='block')
    errors=[]; blocked=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def route(r):
        u=urlsplit(r.request.url); path=u.path
        if u.scheme=='https' and u.netloc=='v3-fixture.invalid' and not u.query and (path in DATA or (path.startswith(PREFIX) and '/' not in path[len(PREFIX):] and Path(path).suffix in {'.mjs','.css','.html'})):
            file=ROOT/path.lstrip('/')
            if file.is_file():
                r.fulfill(status=200,body=file.read_bytes(),content_type={'.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'}[file.suffix]);return
        if path!='/favicon.ico': blocked.append(r.request.url)
        r.abort()
    page.route('**/*',route)
    page.add_init_script('Date.now=()=>Date.parse('+json.dumps(stamp)+')+'+str(days*86400000+1)+';')
    page.goto(HOST+PREFIX+'index.html')
    expect(page.locator('#existingNav a')).to_have_count(17)
    return page,errors,blocked
def submit(p,q):
    p.locator('#question').fill(q);p.locator('#send').click()
    expect(p.locator('#send')).to_be_enabled()
def fits(p,s):
    return p.locator(s).evaluate('e=>{const r=e.getBoundingClientRect(),v=window.visualViewport;return r.top>=-1&&r.left>=-1&&r.bottom<=v.height+1&&r.right<=v.width+1&&r.height>0}')
def finish(p,e,b):
    assert not e, e
    assert not b, b
    p.close()
with sync_playwright() as w:
    browser=w.chromium.launch()
    p,e,b=setup(browser,390,844,0)
    assert p.evaluate('document.documentElement.clientWidth===390&&document.documentElement.scrollWidth<=390')
    assert fits(p,'#chatComposer') and fits(p,'.tabs')
    assert p.locator('#question').evaluate('e=>getComputedStyle(e).fontSize')=='16px'
    assert p.locator('#clearChat').bounding_box()['height']>=44
    submit(p,'강원 유천초 찾아줘')
    expect(p.locator('#conversation')).to_contain_text('유천초등학교')
    expect(p.locator('#conversation')).to_contain_text('출처:')
    submit(p,'강원 유천초와 강릉초 비교해줘')
    expect(p.locator('#conversation a[href*="compare="]')).to_have_count(4)
    # The research snapshot is newer than the directory; advance only after search.
    research_date=json.loads((ROOT/'data/research-stories-v1.json').read_text(encoding='utf-8'))['asOf']
    p.evaluate('stamp=>{Date.now=()=>Date.parse(stamp)+1}',research_date)
    submit(p,'2026년 교직문화 연구')
    expect(p.locator('#conversation .research-card').first).to_be_visible()
    expect(p.locator('#conversation')).to_contain_text('표본:')
    expect(p.locator('#conversation')).to_contain_text('출처:')
    assert p.locator('#conversation [data-history-offer]').count()==0
    p.locator('#intelligencePanel summary').first.click()
    expect(p.locator('[data-intelligence-modes] button')).to_have_count(4)
    assert p.locator('[data-intelligence-modes] button:disabled').count()==3
    bd=p.locator('[data-bedubase-panel]')
    expect(bd.locator('[data-bd-run]')).to_be_disabled()
    expect(bd.locator('[data-bd-status]')).to_contain_text('서버 미연결')
    assert bd.locator('[data-bd-room] option').count()==8
    # Explicit trusted host double only; no network calls or real approved data.
    p.evaluate("""async ()=>{
      const app=await import('/preview/beagu-v3/app.mjs');
      const lease=Object.freeze({});
      let denied=false;
      try{app.connectVerifiedIntelligence({isCurrent:l=>l===lease,request:async()=>{}})}catch{denied=true}
      if(!denied)throw Error('watch required');
      const host=app.connectVerifiedIntelligence({isCurrent:l=>l===lease,watch:async()=>true,request:async req=>{
        const q=req.queries[0];
        return {ok:true,mode:req.mode,depth:['guide','explore','research'][req.mode],results:[{
          source:q.source,scope:'national_aggregate',state:'available',items:[{
            room:'07',metric:'survey_response_count',year:2026,basisOn:'2026-01-01',
            publishedOn:null,observedOn:'2026-01-02',sourceUrl:'https://www.data.go.kr/data/12345678/fileData.do',
            edition:1,value:123,unit:'responses',sampleSize:123}]}]};
      }});
      if(!host.attach({level:2,expiresAt:Date.now()+60000,lease}))throw Error('fixture attach failed');
    }""")
    bd.locator('[data-bd-mode]').select_option('2')
    bd.locator('[data-bd-room]').select_option('07')
    bd.locator('[data-bd-metric]').select_option('survey_response_count')
    bd.locator('[data-bd-run]').click()
    expect(bd.locator('[data-bd-results]')).to_contain_text('123건')
    expect(bd.locator('[data-bd-results]')).to_contain_text('기준일: 2026-01-01')
    expect(bd.locator('[data-bd-results]')).to_contain_text('발표일: 미확인')
    expect(bd.locator('[data-bd-results] a')).to_have_attribute('href','https://www.data.go.kr/data/12345678/fileData.do')
    assert p.evaluate('document.documentElement.scrollWidth<=390')
    p.evaluate('window.dispatchEvent(new Event("beagu:challenge-access-revoked"))')
    expect(bd.locator('[data-bd-results] article')).to_have_count(0)
    expect(bd.locator('[data-bd-mode]')).to_have_value('0')
    # Playwright's is_disabled uses actionability semantics; check actual HTML option state.
    options=bd.locator('[data-bd-mode]').evaluate('e=>Array.from(e.options,o=>({value:o.value,disabled:o.disabled}))')
    assert options==[{'value':'0','disabled':False},{'value':'1','disabled':True},{'value':'2','disabled':True}], options
    p.locator('#interestSettings').click()
    expect(p.locator('#browse')).to_be_visible()
    assert p.locator('#accountHistory').is_hidden() and p.locator('#accountPreferences').is_hidden()
    assert p.locator('#topics button:enabled').count()==0
    p.locator('#interestConsent').check()
    p.locator('#topics button').first.click()
    expect(p.locator('#topics button[aria-pressed=true]')).to_have_count(1)
    p.locator('#resetTopics').click()
    expect(p.locator('#topics button[aria-pressed=true]')).to_have_count(0)
    p.locator('[data-tab=chat]').click()
    assert p.locator('#conversation .message.user').count()==3
    p.set_viewport_size({'width':390,'height':420})
    p.wait_for_function('document.documentElement.style.getPropertyValue("--v3-visual-height")==="420px"')
    assert fits(p,'#chatComposer') and fits(p,'.tabs')
    p.set_viewport_size({'width':320,'height':640})
    p.wait_for_function('document.documentElement.clientWidth===320')
    assert p.evaluate('document.documentElement.scrollWidth<=320')
    p.locator('#clearChat').click()
    expect(p.locator('#conversation .message')).to_have_count(0)
    p.locator('#interestSettings').click()
    p.evaluate('window.dispatchEvent(new Event("pagehide"))')
    assert not p.locator('#interestConsent').is_checked()
    finish(p,e,b)
    p,e,b=setup(browser,390,844,8)
    submit(p,'강원 유천초 찾아줘')
    expect(p.locator('#conversation')).to_contain_text('7일이 지나')
    expect(p.locator('#conversation')).not_to_contain_text('유천초등학교')
    finish(p,e,b)
    p,e,b=setup(browser,1024,768,0)
    assert p.evaluate('document.documentElement.scrollWidth<=1024')
    assert p.locator('.tabs').evaluate('e=>getComputedStyle(e).position')=='fixed'
    finish(p,e,b)
    browser.close()
print('PASS actual-module 390/320/1024px, research, search, consent, stale directory; emulation only')
