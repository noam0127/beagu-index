"""Actual checkout ESM modules, offline intercepted Chromium regression."""
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
import json
import subprocess
import tempfile
import select
import os
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
HOST='https://v3-fixture.invalid'
PREFIX='/preview/beagu-v3/'
DATA={'/data/public-compare-school-directory-v1.json','/data/research-stories-v1.json'}
stamp=json.loads((ROOT/'data/public-compare-school-directory-v1.json').read_text(encoding='utf-8'))['generated_at']
def setup(browser,width,height,days,*,frontend=HOST,api=None):
    page=browser.new_page(viewport={'width':width,'height':height},is_mobile=width<768,has_touch=width<768,service_workers='block',ignore_https_errors=api is not None)
    errors=[]; blocked=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def route(r):
        u=urlsplit(r.request.url); path=u.path
        if api and u.scheme=='https' and u.netloc==urlsplit(api).netloc and path in {'/v3/intelligence','/v3/bedubase/watch'} and not u.query and r.request.method in {'POST','OPTIONS'}:
            r.continue_();return
        if u.scheme=='https' and u.netloc==urlsplit(frontend).netloc and not u.query and (path in DATA or (path.startswith(PREFIX) and '/' not in path[len(PREFIX):] and Path(path).suffix in {'.mjs','.css','.html'})):
            file=ROOT/path.lstrip('/')
            if file.is_file():
                r.fulfill(status=200,body=file.read_bytes(),content_type={'.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'}[file.suffix]);return
        if path!='/favicon.ico': blocked.append(r.request.url)
        r.abort()
    page.route('**/*',route)
    if api is None:
        page.add_init_script('Date.now=()=>Date.parse('+json.dumps(stamp)+')+'+str(days*86400000+1)+';')
    page.goto(frontend+PREFIX+'index.html')
    expect(page.locator('#existingNav a')).to_have_count(19)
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

# Actual Chromium fetch + TLS loopback + real route candidate, with synthetic
# approval authority and verifier. Self-signed cert is ignored only in this test.
NODE_FIXTURE=r"""import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createServer} from 'node:https';
import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {createBedubaseRouteCandidate} from './preview/beagu-v3/bedubase-routes.mjs';
import {CONNECTION_AUDIT_SQL} from './preview/beagu-v3/bedubase-connection.mjs';
import {bedubaseExportProof} from './preview/beagu-v3/bedubase-approved.mjs';
const [key,cert,frontend]=process.argv.slice(1);
const now=Date.now(),expiry=now+60000;
const projection={room:'07',metric:'survey_response_count',year:2026,basisOn:'2026-01-01',publishedOn:null,observedOn:new Date(now).toISOString().slice(0,10),sourceUrl:'https://www.data.go.kr/data/12345678/fileData.do',edition:1,value:123,unit:'responses',sampleSize:123};
const row={...projection,id:'bd_'+'1'.repeat(32),minimumLevel:2,status:'verified',aiApproved:true,privacy:'national_aggregate'};
let exportHead={revision:1,checkedAt:now,rows:[row]};
let proof=await bedubaseExportProof(exportHead,now);
function db(kind,pid){
 const client=new EventEmitter(),role='bd_'+kind;
 client.query=async(sql,values)=>{
  assert.deepEqual(values,[]);
  if(sql===CONNECTION_AUDIT_SQL)return {rows:[{login:role,role,database:'isolated',pid,safe:true,canReadExport:kind==='search'}]};
  if(sql==='LISTEN bedubase_approval_changed'){assert.equal(kind,'watch');return {rows:[]}}
  if(sql.includes('checked_at AS "checkedAt"'))return {rows:[{revision:String(exportHead.revision),digest:proof.digest,checkedAt:String(now)}]};
  assert.equal(kind,'search');assert.match(sql,/approved_export AS "approvedExport"/);
  return {rows:[{revision:String(exportHead.revision),digest:proof.digest,approvedExport:exportHead}]};
 };
 return client;
}
const unexpected=async()=>{throw Error('unexpected source')};
let host,origin;
const server=createServer({key:readFileSync(key),cert:readFileSync(cert)},async(req,res)=>{
 const abort=new AbortController();res.on('close',()=>abort.abort());
 let reader;
 try{
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  const body=Buffer.concat(chunks);
  const response=await host.handle(new Request(origin+req.url,{method:req.method,headers:req.headers,signal:abort.signal,...(body.length?{body}:{})}));
  res.writeHead(response.status,Object.fromEntries(response.headers));res.flushHeaders();
  if(response.body){
   reader=response.body.getReader();
   while(!abort.signal.aborted){
    const {done,value}=await reader.read();if(done||abort.signal.aborted)break;
    res.write(value);
   }
  }
  if(!res.destroyed)res.end();
 }catch{if(!res.headersSent)res.writeHead(500);if(!res.destroyed)res.end()}
 finally{if(reader){await reader.cancel().catch(()=>{});reader.releaseLock()}}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
origin='https://127.0.0.1:'+server.address().port;
host=await createBedubaseRouteCandidate({endpointOrigin:origin,
 searchClient:db('search',101),notificationClient:db('watch',102),searchRole:'bd_search',watchRole:'bd_watch',database:'isolated',
 origins:[frontend],clock:()=>now,watchRecheckMs:50,
 checkSession:async()=>({access_level:2,expires_at:new Date(expiry).toISOString(),identity_visitor_id:'synthetic',identity_campaign:null}),
 digestToken:async()=> 'b'.repeat(64),readPublic:unexpected,readReferences:unexpected,
 reserveQuota:async()=>true,reserveWatch:async()=>true,callSchoolApi:unexpected});
console.log(JSON.stringify({origin,expiry:new Date(expiry).toISOString()}));
const input=createInterface({input:process.stdin});
for await(const command of input){
 if(command!=='withdraw')break;
 const withdrawn={revision:2,checkedAt:now,rows:[{...row,status:'withdrawn',aiApproved:false}]};
 const nextProof=await bedubaseExportProof(withdrawn,now);exportHead=withdrawn;proof=nextProof;
 console.log('withdrawn');
}
host.close();server.closeAllConnections();await new Promise(r=>server.close(r));
"""
def read_control(proc):
    if not select.select([proc.stdout],[],[],15)[0]:
        raise AssertionError('local fixture control timeout')
    line=proc.stdout.readline()
    assert line, 'local fixture exited'
    return line.strip()
def browser_http(browser):
    frontend='https://127.0.0.1:18443'
    with tempfile.TemporaryDirectory() as directory:
        key=Path(directory)/'key.pem';cert=Path(directory)/'cert.pem'
        subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-days','1',
            '-subj','/CN=127.0.0.1','-keyout',str(key),'-out',str(cert)],
            check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        proc=subprocess.Popen(['node','--input-type=module','-e',NODE_FIXTURE,str(key),str(cert),frontend],
            cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1)
        p=None
        try:
            config=json.loads(read_control(proc))
            p,e,b=setup(browser,390,844,0,frontend=frontend,api=config['origin'])
            seen=[]
            p.on('request',lambda req:seen.append((urlsplit(req.url).path,req.method)) if req.url.startswith(config['origin']+'/') else None)
            p.locator('#intelligencePanel summary').first.click()
            bd=p.locator('[data-bedubase-panel]')
            expect(bd.locator('[data-bd-run]')).to_be_disabled()
            p.evaluate("""async config=>{
                const app=await import('/preview/beagu-v3/app.mjs');
                window.fixtureBridge=app.connectVerifiedIntelligenceHttp({
                    endpointOrigin:config.origin,readToken:()=> 'a'.repeat(64),
                    verify:async()=>new Response(JSON.stringify({level:2,provisional:false,expires_at:config.expiry}),{headers:{'Content-Type':'application/json'}}),
                    fetcher:(url,options)=>fetch(url,options)
                });
            }""",config)
            assert not seen,seen
            p.locator('#intelligenceAuthenticate').click()
            p.wait_for_function("!document.querySelector('[data-bd-mode] option[value=\"2\"]').disabled")
            bd.locator('[data-bd-mode]').select_option('2')
            bd.locator('[data-bd-room]').select_option('07')
            bd.locator('[data-bd-metric]').select_option('survey_response_count')
            bd.locator('[data-bd-run]').click()
            result=bd.locator('[data-bd-results]')
            expect(result).to_contain_text('123건')
            expect(result).to_contain_text('기준일: 2026-01-01')
            expect(result).to_contain_text('표본')
            expect(result.locator('a')).to_have_attribute('href','https://www.data.go.kr/data/12345678/fileData.do')
            assert 'bd_'+'1'*32 not in result.inner_html()
            assert p.evaluate('document.documentElement.scrollWidth<=390')
            assert ('/v3/bedubase/watch','POST') in seen and ('/v3/intelligence','POST') in seen,seen
            # Change the authoritative head without NOTIFY; no page event or
            # manually injected invalidation. Real stream must remove DOM.
            proc.stdin.write('withdraw\n');proc.stdin.flush()
            assert read_control(proc)=='withdrawn'
            expect(result.locator('article')).to_have_count(0,timeout=5000)
            expect(bd.locator('[data-bd-status]')).to_contain_text('승인 자료 변경')
            bd.locator('[data-bd-run]').click()
            expect(bd.locator('[data-bd-status]')).to_contain_text('수치를 추정하지 않습니다')
            expect(result.locator('article')).to_have_count(0)
            p.evaluate('window.fixtureBridge.dispose();delete window.fixtureBridge')
            expect(bd.locator('[data-bd-run]')).to_be_disabled()
            finish(p,e,b);p=None
        finally:
            if p is not None:p.close()
            if proc.poll() is None:
                proc.terminate()
                try:proc.wait(timeout=5)
                except subprocess.TimeoutExpired:proc.kill();proc.wait()
            proc.stdin.close();proc.stdout.close()
    print('PASS 390px Chromium native fetch + cross-origin TLS loopback route + silent withdrawal DOM removal + reread denial (synthetic authority; self-signed test cert)')

with sync_playwright() as w:
    browser=w.chromium.launch()
    p,e,b=setup(browser,390,844,0)
    assert p.evaluate('document.documentElement.clientWidth===390&&document.documentElement.scrollWidth<=390')
    assert fits(p,'#chatComposer') and fits(p,'.tabs')
    assert p.locator('#question').evaluate('e=>getComputedStyle(e).fontSize')=='16px'
    assert p.locator('#clearChat').bounding_box()['height']>=44
    # Restored v2.00.15 supports only province/office; national must fail closed.
    for q,scope in [('지역 명예의 전당 보여줘','province'),('교육지원청 명예의 전당','office')]:
        href='https://baeguindex.com/region-honor-hall.html?scope='+scope
        expect(p.locator('#existingNav a[href="'+href+'"]')).to_have_count(1)
        submit(p,q)
        expect(p.locator('#conversation a[href="'+href+'"]')).to_be_visible()
    assert p.locator('#existingNav a[href*="scope=national"]').count()==0
    submit(p,'대한민국 명예의 전당')
    expect(p.locator('#conversation')).to_contain_text('현재 연결하지 않아요')
    expect(p.locator('#conversation a[href*="scope=national"]')).to_have_count(0)
    p.locator('#clearChat').click()
    expect(p.locator('#conversation .message')).to_have_count(0)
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
    for scope in ['province','office']:
        expect(p.locator('#feed a[href="https://baeguindex.com/region-honor-hall.html?scope='+scope+'"]')).to_have_count(1)
    expect(p.locator('#feed a[href*="scope=national"]')).to_have_count(0)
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
    submit(p,'유천초 찾아줘')
    expect(p.locator('#conversation')).to_contain_text('7일이 지나')
    expect(p.locator('#conversation')).not_to_contain_text('유천초등학교')
    expect(p.locator('#conversation a[href="../../index.html"]')).to_have_count(1)
    expect(p.locator('#conversation a[href*="?q="]')).to_have_count(0)
    finish(p,e,b)
    p,e,b=setup(browser,390,844,0)
    submit(p,'강릉초 찾아줘')
    expect(p.locator('#conversation a[href^="../../index.html?q="]')).to_have_count(1)
    assert p.locator('#conversation a[href^="../../index.html?q="]').get_attribute('href')=='../../index.html?q=%EA%B0%95%EB%A6%89%EC%B4%88%EB%93%B1%ED%95%99%EA%B5%90'
    submit(p,'유천초 찾아줘')
    expect(p.locator('#conversation a[href="../../index.html"]')).to_have_count(1)
    expect(p.locator('#conversation a[href^="../../index.html?q="]')).to_have_count(1)
    finish(p,e,b)
    # Verified region handoff to the existing participation story; destination intercepted.
    p,e,b=setup(browser,390,844,0)
    submit(p,'지역 검색: 부산 동래')
    story=p.get_by_role('link',name='부산 교직문화 이야기 열기')
    expect(story).to_be_visible()
    expect(p.locator('#conversation')).to_contain_text('시·도 단위 공개 조사 이야기')
    expect(p.locator('#conversation a[href="../../search.html"]')).to_have_count(1)
    p.route('**/survey.html?*',lambda route:route.fulfill(status=200,body='region story destination',content_type='text/plain'))
    story.click()
    assert urlsplit(p.url).path=='/survey.html'
    assert parse_qs(urlsplit(p.url).query)=={'region':['부산']}
    assert urlsplit(p.url).fragment=='tc-region-stories'
    finish(p,e,b)
    p,e,b=setup(browser,390,844,0)
    submit(p,'지역 검색: 부산 동래구')
    expect(p.locator('#conversation a[href*="tc-region-stories"]')).to_have_count(0)
    submit(p,'지역 검색: 부산')
    story=p.get_by_role('link',name='부산 교직문화 이야기 열기')
    expect(story).to_be_visible()
    p.evaluate('Date.now=()=>Date.parse('+json.dumps(stamp)+')+8*86400000')
    story.click()
    expect(p.locator('#conversation a[href*="tc-region-stories"]')).to_have_count(0)
    expect(p.locator('#conversation')).to_contain_text('지역 이야기 자동 연결을 중단')
    finish(p,e,b)
    # Real clicks into intercepted destination routes: never access live pages.
    rows=json.loads((ROOT/'data/public-compare-school-directory-v1.json').read_text(encoding='utf-8'))['rows']
    gangwon=next(r[0] for r in rows if r[1]=='유천초등학교' and r[2]=='강원')
    gangneung=next(r[0] for r in rows if r[1]=='강릉초등학교')
    p,e,b=setup(browser,390,844,0)
    submit(p,'유천초와 강릉초 비교해줘')
    c=p.get_by_role('button',name='선택한 학교 비교')
    expect(c).to_be_disabled()
    expect(p.locator('#conversation a[href*="compare="]')).to_have_count(0)
    choices=p.locator('[data-compare-choice="0"]')
    expect(choices).to_have_count(3)
    choices.filter(has_text='강원').click()
    expect(c).to_be_enabled()
    c.click()
    expect(p.locator('#conversation a[href*="compare="]')).to_have_count(4)
    expect(p.locator('#conversation')).to_contain_text('출처:')
    expect(p.locator('#conversation a[href*="school_id="]')).to_have_count(2)
    assert p.evaluate('document.documentElement.scrollWidth<=390')
    p.route('**/statistics.html?*',lambda route:route.fulfill(status=200,body='comparison destination',content_type='text/plain'))
    p.get_by_role('link',name='2025년 학교 비교 열기').click()
    assert urlsplit(p.url).path=='/statistics.html'
    assert parse_qs(urlsplit(p.url).query)=={'compare':[gangwon+':2025,'+gangneung+':2025']}
    finish(p,e,b)
    p,e,b=setup(browser,390,844,0)
    submit(p,'강원 유천초와 강릉초 비교해줘')
    p.route('**/school-report.html?*',lambda route:route.fulfill(status=200,body='detail destination',content_type='text/plain'))
    p.locator('#conversation a[href*="school_id="]').first.click()
    assert urlsplit(p.url).path=='/school-report.html'
    assert parse_qs(urlsplit(p.url).query)=={'school_id':[gangwon]}
    finish(p,e,b)
    p,e,b=setup(browser,390,844,0)
    submit(p,'유천초와 유천초 비교해줘')
    p.locator('[data-compare-choice="0"]').first.click()
    p.locator('[data-compare-choice="1"]').first.click()
    expect(p.get_by_role('button',name='선택한 학교 비교')).to_be_disabled()
    expect(p.locator('#conversation')).to_contain_text('서로 다른 학교')
    p.locator('[data-compare-choice="1"]').nth(1).click()
    expect(p.get_by_role('button',name='선택한 학교 비교')).to_be_enabled()
    p.evaluate('Date.now=()=>Date.parse('+json.dumps(stamp)+')+8*86400000')
    p.get_by_role('button',name='선택한 학교 비교').click()
    expect(p.locator('#conversation')).to_contain_text('공개 명부가 오래되어')
    expect(p.locator('#conversation a[href*="compare="]')).to_have_count(0)
    finish(p,e,b)
    p,e,b=setup(browser,1024,768,0)
    assert p.evaluate('document.documentElement.scrollWidth<=1024')
    assert p.locator('.tabs').evaluate('e=>getComputedStyle(e).position')=='fixed'
    finish(p,e,b)
    browser_http(browser)
    candidate_path=os.environ.get('V3_REVIEWED_HOME_CANDIDATE')
    if candidate_path:
        candidate=Path(candidate_path).read_bytes()
        for width in (390,1280):
            p,e,b=setup(browser,width,844,0)
            # Exact approved home HTML; production scripts and network access disabled.
            p.route('**/index.html?*',lambda route: route.fulfill(status=200,body=candidate,content_type='text/html',headers={'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'"}))
            p.goto(HOST+'/index.html?q=synthetic-search')
            for marker in ('#homeSchoolSearch','#beaguUnifiedToolbar','#beaguUnifiedDiscovery','#beagu-primary-nav','#beaguLevelState'):
                expect(p.locator(marker)).to_have_count(1)
            link=p.locator('#beaguV3Entry a')
            expect(link).to_be_visible()
            assert link.get_attribute('referrerpolicy')=='no-referrer'
            assert link.evaluate('e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.height>=44}')
            link.click()
            assert urlsplit(p.url).path==PREFIX+'index.html'
            assert not urlsplit(p.url).query
            assert p.evaluate('document.referrer')==''
            expect(p.locator('#chatTitle')).to_be_visible()
            expect(p.locator('#existingNav a')).to_have_count(19)
            finish(p,e,b)
        print('PASS exact reviewed 2.0 HTML entry 390/1280px (production scripts disabled)')
    # Execute the reviewed 2.0 discovery controller and its actual directory/history core.
    # Other production scripts, network, protected data and telemetry remain blocked.
    reviewed=os.environ.get('V3_REVIEWED_HOME_SOURCE')
    if candidate_path and reviewed:
        import hashlib
        approved=Path(reviewed)
        scripts={
            '/js/personal-discovery-v1.js':'35c0e89030d0a0bb8a1ded6c6e9648acdfcbde57',
            '/js/unified-discovery-v1.js':'a0a64efdb8944d7d2d2a8e908e3330177ba02859',
        }
        styles={'/styles/unified-discovery-v1.css':'46aec81e43510eea6d012e7a7b6c263c44502b1b'}
        bodies={}
        for path,sha in {**scripts,**styles}.items():
            body=(approved/path.lstrip('/')).read_bytes()
            assert hashlib.sha1(('blob '+str(len(body))).encode()+bytes([0])+body).hexdigest()==sha
            bodies[path]=body
        # Synthetic public directory only: no survey rows, real user history or credentials.
        fixture={'schema_version':2,'source':'public.schools','count':3,'generated_at':'2026-12-14T00:00:00Z','rows':[
            ['S000001','시험가초등학교','강원','강릉교육지원청','공립'],
            ['S000002','시험가초등학교','부산','동래교육지원청','공립'],
            ['S000003','시험나초등학교','부산','동래교육지원청','공립']]}
        for width in (390,1280):
            p=browser.new_page(viewport={'width':width,'height':844},service_workers='block')
            errors=[]
            p.on('pageerror',lambda error:errors.append(str(error)))
            served=set()
            def reviewed_route(route):
                u=urlsplit(route.request.url)
                if u.scheme=='https' and u.netloc==urlsplit(HOST).netloc and route.request.method=='GET':
                    if u.path=='/index.html' and not u.query:
                        route.fulfill(status=200,body=candidate,content_type='text/html',headers={'Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; form-action 'none'; base-uri 'none'"});return
                    if u.path in bodies:
                        served.add(u.path)
                        route.fulfill(status=200,body=bodies[u.path],content_type='text/css' if u.path in styles else 'text/javascript');return
                    if u.path=='/data/public-compare-school-directory-v1.json':
                        route.fulfill(status=200,body=json.dumps(fixture,ensure_ascii=False),content_type='application/json');return
                    if u.path.startswith(PREFIX) and '/' not in u.path[len(PREFIX):] and not u.query:
                        file=ROOT/u.path.lstrip('/')
                        if file.is_file() and file.suffix in {'.mjs','.css','.html'}:
                            route.fulfill(status=200,body=file.read_bytes(),content_type={'.mjs':'text/javascript','.css':'text/css','.html':'text/html'}[file.suffix]);return
                    if u.path=='/school-report.html' and parse_qs(u.query) in ({'school_id':['S000001']},{'school_id':['S000002']}):
                        route.fulfill(status=200,body='synthetic detail destination',content_type='text/plain');return
                route.abort()
            p.route('**/*',reviewed_route)
            p.goto(HOST+'/index.html')
            expect(p.locator('html')).to_have_attribute('data-unified-ready','1')
            expect(p.locator('#beaguUnifiedToolbar')).to_be_visible()
            assert served==set(scripts)|set(styles), served
            search=p.locator('#homeSchoolSearch')
            search.click()
            search.fill('시험가')
            suggestions=p.locator('#beaguUnifiedSuggestions button[data-kind=school]')
            # Restored v2.00.15 deduplicates suggestions by name; identity is chosen from actual search cards.
            expect(suggestions).to_have_count(1)
            expect(suggestions.first.locator('.unified-suggestion-name')).to_have_text('시험가초등학교')
            # The real controller closes suggestions on pointerdown outside the form.
            # Use its explicit Escape interaction first, avoiding layout shift in the isolated shell.
            search.press('Escape')
            expect(p.locator('#beaguUnifiedSuggestions')).to_be_hidden()
            expect(search).to_have_attribute('aria-expanded','false')
            p.locator('#beaguUnifiedToolbar [data-discovery-mode=region]').click()
            expect(p.locator('html')).to_have_attribute('data-unified-mode','region')
            expect(p.locator('#beaguUnifiedToolbar [data-discovery-mode=region]')).to_have_attribute('aria-pressed','true')
            search.click()
            search.fill('부산')
            expect(p.locator('#beaguUnifiedSuggestions button[data-kind=region]').first).to_be_visible()
            expect(suggestions).to_have_count(0)
            search.press('Escape')
            expect(p.locator('#beaguUnifiedSuggestions')).to_be_hidden()
            p.locator('#beaguUnifiedToolbar [data-discovery-mode=school]').click()
            expect(p.locator('html')).to_have_attribute('data-unified-mode','school')
            expect(p.locator('#beaguUnifiedToolbar [data-discovery-mode=school]')).to_have_attribute('aria-pressed','true')
            # Existing controller must retain independent feed lane ownership.
            assert p.evaluate("""()=>{const a=BeaguUnifiedDiscovery.lane('school'),b=BeaguUnifiedDiscovery.lane('region');const x=document.createElement('div'),y=document.createElement('div');a.append(x);b.append(y);a.replaceChildren();return !x.isConnected&&y.isConnected&&b.contains(y)}""")
            expect(p.locator('#beaguV3Entry a')).to_be_visible()
            p.locator('#beaguV3Entry a').click()
            expect(p.locator('#chatTitle')).to_be_visible()
            assert not urlsplit(p.url).query and p.evaluate('document.referrer')==''
            assert not errors,errors
            p.close()
        print('PASS reviewed 2.0 discovery controller + directory core + exact discovery CSS + 3.0 entry (v2.00.15 name suggestions) 390/1280px (synthetic public directory; other production scripts blocked)')

        # Real public search and school feed renderers; other APIs remain blocked.
        renderers={
            '/js/master-percentiles-v1.2.js':'c45a64276b1fd884bfae4c4641f3dc32e3d6c270',
            '/js/school-search-card-v1.js':'082fade500e444a7759d0bd702c5bf1762cf94b5',
            '/js/public-school-basics-2026-v1.js':'8b649a8b0a6dc81ac194f2885a60a1aa1ed27efd',
            '/js/beagu-home-school-search-v1.js':'5722b0e5fab736fadfb00096ba6eeed15b2de782',
            '/js/personal-discovery-ui-v1.js':'a69a072ec86d314b52f797eac3842608ab758888',
        }
        for path,sha in renderers.items():
            body=(approved/path.lstrip('/')).read_bytes()
            assert hashlib.sha1(('blob '+str(len(body))).encode()+bytes([0])+body).hexdigest()==sha
            bodies[path]=body
        # Parser requires 6,277 valid rows; all synthetic, filler IDs never in directory.
        basics={'version':'schoolinfo-2026-certified-v1','source_year':2026,'rows':[
            ['S000001',111,10,2,1],['S000002',222,20,4,2],['S000003',333,30,6,3]
        ]+[[f'T{i:06d}',0,1,0,0] for i in range(6274)]}
        public_pct={'data_version':'public-lv0-20261120-all-regions-verified-percentiles-v1.4',
            'publication_status':'LV0_EXISTING_PUBLIC_SCOPE','rows':[
                {'school_id':r[0],'percentiles':[None,None,None],
                 'statuses':['NO_PUBLISHED_VALUE']*3} for r in fixture['rows']]}
        for width in (390,1280):
            p=browser.new_page(viewport={'width':width,'height':844},service_workers='block')
            errors=[];served=set();protected_attempts=[]
            p.on('pageerror',lambda error:errors.append(str(error)))
            p.add_init_script("""window.BeaguHonorUI=Object.freeze({
                readPublicHistory:async()=>({schoolIdsByYear:{'2023':[],'2024':[],'2025':[]}}),
                historicalCard:()=>{}
            });""")
            def public_render_route(route):
                u=urlsplit(route.request.url)
                if u.scheme=='https' and u.netloc==urlsplit(HOST).netloc and route.request.method=='GET':
                    data={'/data/public-school-basics-2026-v1.json':basics,
                          '/data/public-lv0-percentiles-v1.2.json':public_pct}.get(u.path)
                    if data is not None:
                        served.add(u.path)
                        route.fulfill(status=200,body=json.dumps(data),content_type='application/json');return
                if '/functions/v1/' in u.path or u.path=='/search-lv1.html':
                    protected_attempts.append(u.path)
                reviewed_route(route)
            p.route('**/*',public_render_route)
            p.goto(HOST+'/index.html')
            expect(p.locator('html')).to_have_attribute('data-unified-ready','1')
            lane=p.locator('#beaguUnifiedCards')
            feed=lane.locator('[data-unified-source=school][data-feed-card=school]')
            expect(feed).to_have_count(3)
            expect(feed.locator('[data-fact-key=student_count]').first).to_contain_text('명')
            assert feed.evaluate_all("cards=>cards.every(c=>c.dataset.accessLevel==='0'&&c.querySelector('.beagu-mbti-text')?.textContent.includes('Lv.2'))")
            assert set(renderers).issubset(served),served
            search=p.locator('#homeSchoolSearch')
            # Native Chromium type=search Escape can clear the query; the controller
            # closes suggestions but does not prevent the native default. Exercise
            # the real submit button with the query intact, not a synthetic submit.
            search.fill('시험가')
            expect(search).to_have_value('시험가')
            p.locator('.beagu-home-school-search button[type=submit]').click()
            expect(search).to_have_value('시험가')
            expect(p.locator('html')).to_have_attribute('data-unified-school-search','1')
            expect(p.locator('#homeSchoolResultCount')).to_contain_text('검색 결과 2개')
            results=lane.locator('[data-unified-source=search].school-card')
            expect(results).to_have_count(2)
            expect(feed).to_have_count(0)
            for school_id,students in [('S000001','111명'),('S000002','222명')]:
                card=lane.locator('[data-unified-source=search].school-card[data-school-id="'+school_id+'"]')
                expect(card).to_have_count(1)
                expect(card).to_have_attribute('data-access-level','0')
                expect(card.locator('[data-fact-key=student_count]')).to_contain_text(students)
                expect(card.locator('.school-name-link')).to_have_attribute('href','school-report.html?school_id='+school_id)
            search.fill('')
            expect(results).to_have_count(0)
            expect(feed).to_have_count(3)
            assert len(set(feed.evaluate_all('cards=>cards.map(c=>c.dataset.schoolId)')))==3
            # The restored controller never chooses an identity from the name-only suggestion.
            # Verify actual result-card selection, not a mock navigation call.
            # Independently verify keyboard submission with no preceding Escape.
            search.fill('시험가')
            expect(search).to_have_value('시험가')
            search.press('Enter')
            expect(search).to_have_value('시험가')
            expect(p.locator('html')).to_have_attribute('data-unified-school-search','1')
            expect(results).to_have_count(2)
            lane.locator('[data-unified-source=search].school-card[data-school-id="S000001"] .school-name-link').click()
            assert urlsplit(p.url).path=='/school-report.html'
            assert parse_qs(urlsplit(p.url).query)=={'school_id':['S000001']}
            p.goto(HOST+'/index.html')
            expect(feed).to_have_count(3)
            assert not protected_attempts,protected_attempts
            assert not errors,errors
            p.locator('#beaguV3Entry a').click()
            expect(p.locator('#chatTitle')).to_be_visible()
            assert not urlsplit(p.url).query and p.evaluate('document.referrer')==''
            p.close()
        print('PASS actual Lv.0 2.0 search-card + school-feed renderers, public basics, clear/restore and 3.0 entry 390/1280px (synthetic data, honor adapter, protected API blocked)')
    browser.close()
print('PASS actual-module 390/320/1024px, research, search, consent, stale directory; emulation only')
