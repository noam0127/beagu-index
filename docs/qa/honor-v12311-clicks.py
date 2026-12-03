"""Offline click and return-state regression; existing Chromium/Playwright only.
Navigation is intentionally canceled after the candidate capture handler.
This does not claim full-page navigation or native Back/BFCache verification.
"""
from pathlib import Path
import json, sys, html
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[2]
def js(name): return '<script>'+ (root/'js'/name).read_text(encoding='utf-8')+'</script>'
common=''.join(js(n) for n in ['beagu-honor-core-v12310.js','beagu-game-medals-v12304.js','beagu-honor-ui-v12311.js','beagu-honor-return-v12311.js'])
header='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}a{display:inline-block;padding:12px}svg{width:24px;height:29px}button{padding:8px}</style>'
setup='''<script>
const ret=BeaguHonorReturn;
const filters={surface:'search',mode:'region',q:'가상',region:'서울',office:'중부',sort:'address',direction:'desc',page:3,token:'not-to-store'};
ret.bind(()=>filters);
const awards=document.getElementById('awards');
awards.append(BeaguHonorUI.medal({count:4,full:true,label:'전회 참여'},'AAAAAAA'));
awards.append(BeaguGameMedals.linkAward('AAAAAAA',{key:'total',rank:1},BeaguHonorCore.href('AAAAAAA','total')));
window.cardClicks=0;document.getElementById('card').addEventListener('click',e=>{if(!e.target.closest('a,button'))cardClicks++});
window.clicked=null;document.addEventListener('click',e=>{const a=e.target.closest('a');if(a){window.clicked={href:a.getAttribute('href'),target:a.target};e.preventDefault();}});
</script>'''
source=header+'<div style="height:760px">격리 검색</div><div id="card"><div id="awards"></div><button id="like">좋아요</button></div><div style="height:1100px"></div>'+common+setup
child=header+'<div id="card"><div id="awards"></div></div>'+common+setup
parent=source+'<iframe id="embedded" title="게임순위" srcdoc="'+html.escape(child,quote=True)+'"></iframe>'
results=[]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=sys.argv[1],headless=True,args=['--no-sandbox'])
    for width in (390,1280):
        ctx=browser.new_context(viewport={'width':width,'height':844},service_workers='block'); requests=[]; errors=[]
        def deny(r): requests.append(r.request.url);r.abort()
        ctx.route('**/*',deny); page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(source)
        checks={}
        for cls,kind in [('beagu-honor-medal','participation'),('beagu-game-medal','total')]:
            page.evaluate('window.scrollTo(0,500)');page.wait_for_function('scrollY===500');page.locator('a.'+cls).click()
            checks[kind+'_click_address']=page.evaluate('clicked.href')=='honor-hall.html?school_id=AAAAAAA&kind='+kind
            checks[kind+'_history_state']=page.evaluate('''() => {const v=ret.read('search');return v.mode==='region'&&v.region==='서울'&&v.office==='중부'&&v.sort==='address'&&v.direction==='desc'&&v.page===3&&v.scrollY===500&&!('token' in v)}''')
            page.evaluate("window.saved=ret.consume('search');scrollTo(0,0);ret.restoreScroll(saved)");page.wait_for_function('scrollY===500');checks[kind+'_restore_scroll']=page.evaluate("ret.read('search')===null&&scrollY===500")
        checks['card_click_not_triggered']=page.evaluate('cardClicks===0')
        page.close();page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(parent);frame=page.frame_locator('#embedded');frame.locator('a.beagu-game-medal').click()
        child_frame=page.locator('#embedded').element_handle().content_frame()
        checks['embedded_target_top']=child_frame.evaluate("clicked.target==='_top'&&clicked.href==='honor-hall.html?school_id=AAAAAAA&kind=total'")
        checks['parent_return_saved']=page.evaluate("ret.read('search')?.page===3")
        checks['no_external_requests']=not requests;checks['no_page_errors']=not errors
        results.append({'width':width,'checks':checks,'errors':errors});ctx.close()
    browser.close()
print(json.dumps(results,ensure_ascii=False,indent=2));assert all(all(r['checks'].values()) for r in results)
