"""Optional Chromium UI regression; real app/shell/lifecycle, synthetic data/router modules.
Run: python tests/beagu-v3-mobile-shell.py (Python playwright + Chromium required).
No network, operating server, account, real school data or AI provider is contacted.
"""
import os
import shutil
from pathlib import Path
import base64
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1] / 'preview' / 'beagu-v3'
STUBS = {
    'core.mjs': '''export const routes={home:{title:'기존 검색',href:'../../index.html'},research:{title:'기존 연구',href:'../../research.html'},guide:{title:'활용법',href:'../../faq.html'},compare:{title:'비교',href:'../../statistics.html'}};
export const navigationGroups=[{title:'탐색',keys:['home','research','guide','compare']}];
export const topics={culture:'교직문화'};
export function classify(q){return q?{kind:'route',key:'guide',text:'합성 안내 '+q}:{kind:'empty'}};
export function publicDirectory(){return []};export function lookupSchools(){return {total:0,items:[]}};export function schoolLink(){return '../../index.html'};
export function pickFeed(){return Array.from({length:24},(_,i)=>({id:'guide',title:'합성 콘텐츠 '+i,note:'테스트용'}))};
export function createInterests(){let enabled=false,revision=0;const snapshot=()=>({enabled,revision,selected:[]});return {snapshot,setConsent(v){enabled=v===true;revision++;return snapshot()},toggle:snapshot,reset:snapshot,add:snapshot}};
export function interestTopic(){return null};''',
    'query.mjs': '''export function parseNatural(){return null};export function exactSchoolCandidates(){return []};export function comparisonLink(){return '../../statistics.html'};export function sourceDate(){return '합성 날짜'};''',
    'research.mjs': '''window.__pendingResearch=[];
export const RESEARCH_SOURCE='../../data/research-stories-v1.json';
export function researchIntent(q){return q.startsWith('연구 요청')?{kind:'research',year:2026}:null};
export function loadResearch(fetcher,signal){return new Promise(resolve=>window.__pendingResearch.push({resolve,signal}))};
export function researchCards(d){return {scope:'합성 응답 '+d,asOf:'2026-12-11',cards:[{title:'합성 연구',summary:'테스트 내용 '.repeat(120),stat:{label:'합성',value:'0',unit:'건'},evidence:{kind:'합성',period:'2026',sample:'합성 표본',source:'합성 출처',analysisId:'fixture',method:'합성',limitations:['실제 자료 아님']}}]}};''',
    'directory-handoff.mjs': '''export function assertDirectoryFreshness(){};export class DirectoryFreshnessError extends Error{};export function lookupHandoff(){return {href:'../../index.html',label:'검색',note:'합성'}};''',
    'public-json.mjs': '''export async function readPublicJson(){throw Error('not used in UI fixture')};''',
}
checks = 0

def check(condition, label):
    global checks
    assert condition, label
    checks += 1


def local_html():
    # Inline the exact HTML/CSS/app sources; replace only module import specifiers
    # with data URLs. This needs no localhost listener or external navigation.
    def module_url(source):
        return 'data:text/javascript;base64,' + base64.b64encode(source.encode('utf-8')).decode('ascii')
    html = (ROOT / 'index.html').read_text(encoding='utf-8')
    for name in ('style.css','mobile-shell.css'):
        html = html.replace('<link rel="stylesheet" href="./'+name+'">', '<style>'+ (ROOT / name).read_text(encoding='utf-8') + '</style>')
    modules = {name:module_url(source) for name,source in STUBS.items()}
    for name in ('mobile-shell.mjs','chat-lifecycle.mjs'):
        modules[name] = module_url((ROOT / name).read_text(encoding='utf-8'))
    for name in ('withdrawal-protocol.mjs','preference-contract.mjs','withdrawal-journal.mjs','preference-client.mjs','preference-panel.mjs','preference-session.mjs','preference-bridge.mjs'):
        source = (ROOT / name).read_text(encoding='utf-8')
        for dep,url in modules.items():
            source = source.replace('"./'+dep+'"','"'+url+'"').replace("'./"+dep+"'","'"+url+"'")
        modules[name] = module_url(source)
    app = (ROOT / 'app.mjs').read_text(encoding='utf-8')
    for name,url in modules.items():
        app = app.replace('"./'+name+'"','"'+url+'"')
    app += '\nimport {viewportLayout} from "'+modules['mobile-shell.mjs']+'";window.__viewportLayout=viewportLayout;'
    return html.replace('<script type="module" src="./app.mjs"></script>','<script type="module">'+app+'</script>')


def visible_within(page, selector):
    return page.locator(selector).evaluate('e=>{const r=e.getBoundingClientRect(),v=window.visualViewport;return r.top>=-1&&r.left>=-1&&r.bottom<=v.height+1&&r.right<=v.width+1&&r.height>0}')


def submit(page, text):
    page.locator('#question').fill(text)
    page.locator('#send').click()


def run(browser):
    page = browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=3)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.route('**/*',lambda route: route.abort())
    page.set_content(local_html())
    expect(page.locator('#existingNav a')).to_have_count(4)
    check(page.evaluate('document.documentElement.clientWidth')==390,'390 CSS px')
    check(page.evaluate('document.documentElement.scrollWidth<=390'),'no horizontal overflow')
    check(visible_within(page,'#chatComposer') and visible_within(page,'.tabs'),'composer and tabs visible initially')
    check(page.locator('#question').evaluate('e=>getComputedStyle(e).fontSize')=='16px','mobile input font')
    check(page.locator('#clearChat').bounding_box()['height']>=44,'44px clear action')
    for i in range(12):
        submit(page,'합성 질문 '+str(i)+'가'*80)
    check(page.locator('#conversation .message').count()==24,'actual app appended 12 turns')
    check(page.locator('#chatScroll').evaluate('e=>e.scrollHeight>e.clientHeight'),'chat content scrolls independently')
    page.locator('#chatScroll').evaluate('e=>e.scrollTop=0')
    check(visible_within(page,'#chatComposer') and visible_within(page,'.tabs'),'composer stays visible while reading history')
    page.locator('#question').focus()
    page.locator('#interestSettings').click()
    expect(page.locator('#browse')).to_be_visible()
    check(page.evaluate('document.activeElement.id')=='interestConsent','settings moves focus to consent')
    check(page.locator('#accountPreferences').is_hidden() and page.locator('#accountInterestAuthenticate').is_hidden(),'account auth requires explicit trusted activation')
    check(page.locator('#browse').evaluate('e=>e.scrollHeight>e.clientHeight'),'browse scrolls independently')
    page.locator('#browse').evaluate('e=>e.scrollTop=e.scrollHeight')
    check(visible_within(page,'.tabs'),'tabs stay visible in long browse feed')
    page.locator('[data-tab=chat]').click()
    expect(page.locator('#chat')).to_be_visible()
    check(page.locator('#conversation .message').count()==24,'tab return preserves conversation')
    page.set_viewport_size({'width':390,'height':420})
    expect(page.locator('#chatComposer')).to_be_visible()
    page.wait_for_function('document.documentElement.style.getPropertyValue("--v3-visual-height")==="420px"')
    check(visible_within(page,'#chatComposer') and visible_within(page,'.tabs'),'reduced visual viewport keeps controls visible')
    page.set_viewport_size({'width':320,'height':640})
    page.wait_for_function('document.documentElement.clientWidth===320')
    check(page.evaluate('document.documentElement.scrollWidth<=320'),'320px width no overflow')
    check(visible_within(page,'#chatComposer'),'320px composer visible')
    page.set_viewport_size({'width':390,'height':844})
    page.locator('#clearChat').click()
    expect(page.locator('#conversation .message')).to_have_count(0)
    submit(page,'연구 요청 오래된')
    expect(page.locator('#cancelLookup')).to_be_visible()
    check(page.locator('#send').is_disabled(),'pending disables send')
    page.locator('#cancelLookup').click()
    expect(page.locator('#conversation')).to_contain_text('조회를 취소했어요')
    check(page.locator('#conversation .message.user').count()==1,'cancel preserves question')
    check(page.evaluate('window.__pendingResearch[0].signal.aborted'),'cancel aborts actual request scope')
    check(page.locator('#send').is_enabled(),'cancel restores input')
    submit(page,'연구 요청 새로운')
    page.evaluate('window.__pendingResearch[0].resolve("오래된")')
    expect(page.locator('#cancelLookup')).to_be_visible()
    check(page.locator('#send').is_disabled() and '합성 응답 오래된' not in page.locator('#conversation').inner_text(),'late response cannot unlock or mutate new turn')
    page.evaluate('window.__pendingResearch[1].resolve("새로운")')
    expect(page.locator('#conversation')).to_contain_text('합성 응답 새로운')
    expect(page.locator('#cancelLookup')).to_be_hidden()
    check(page.locator('#send').is_enabled(),'new response completes')
    check(visible_within(page,'#chatComposer') and visible_within(page,'.tabs'),'long research response keeps controls reachable')
    page.locator('#interestSettings').click()
    page.locator('#interestConsent').check()
    page.evaluate('window.dispatchEvent(new Event("pagehide"))')
    check(not page.locator('#interestConsent').is_checked(),'pagehide resets consent')
    page.locator('[data-tab=chat]').click()
    check(page.locator('#conversation .message').count()==0,'pagehide clears chat')
    page.set_viewport_size({'width':390,'height':260})
    page.wait_for_function('document.documentElement.hasAttribute("data-v3-flow")')
    check(page.evaluate('getComputedStyle(document.body).overflowY')!='hidden','very short viewport uses ordinary document flow')
    page.locator('#send').scroll_into_view_if_needed()
    check(visible_within(page,'#send'),'short viewport send can be scrolled into view')
    check(page.evaluate('()=>window.__viewportLayout(390,500,1.5).flow&&window.__viewportLayout(390,500,1.5).height===null'),'pinch-zoom policy preserves flow')
    check(not errors,'no browser script errors: '+str(errors))
    page.close()
    desktop=browser.new_page(viewport={'width':1024,'height':768})
    desktop.route('**/*',lambda route: route.abort())
    desktop.set_content(local_html())
    expect(desktop.locator('#existingNav a')).to_have_count(4)
    check(desktop.locator('.tabs').evaluate('e=>getComputedStyle(e).position')=='fixed','desktop preview tab positioning unchanged')
    check(desktop.evaluate('document.documentElement.scrollWidth<=1024'),'desktop no horizontal overflow')
    desktop.close()


if __name__=='__main__':
    with sync_playwright() as p:
        executable=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium')
        browser=p.chromium.launch(headless=True,executable_path=executable,args=['--no-sandbox'])
        try:
            run(browser)
        finally:
            browser.close()
    print(f'PASS {checks} Chromium UI checks with real app/shell/lifecycle and synthetic data modules')
