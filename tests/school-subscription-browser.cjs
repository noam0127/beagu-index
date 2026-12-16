// Run from the repository root with Playwright, html2canvas and PGlite installed.
// Only test identities are used. The real subscription handler and SQL run offline.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),root=process.cwd()+'/';
const {PGlite}=require('@electric-sql/pglite'),{pgcrypto}=require('@electric-sql/pglite/contrib/pgcrypto');
const {initialize,migration,hash,adapter}=require(root+'tests/helpers/member-stage2-db.cjs');
const {school,origin,serveFixture,fixtureApi,settle}=require(root+'tests/desktop-service-menu-browser.cjs').fixture;
const schoolId='7441058',sample={...school,school_id:schoolId,school_name:'대전대흥초등학교',sido:'대전',sido_standard:'대전',support_office:'대전광역시동부교육지원청',address:'대전광역시 중구 대흥길 3'};
let db,browser,errors=[];
async function run(){
 const {createParticipationAuth}=await import(root+'supabase/functions/_shared/participation-auth-v2.mjs');
 const {createSchoolSubscription}=await import(root+'supabase/functions/_shared/school-subscription-v1.mjs');
 db=new PGlite({extensions:{pgcrypto}});
 await initialize({query:(sql,params)=>params?db.query(sql,params):db.exec(sql)});
 await db.exec(fs.readFileSync(migration,'utf8'));
 await db.exec("create table public.schools(school_id text primary key,school_name text not null);insert into public.schools values('7441058','대전대흥초등학교');");
 await db.exec(fs.readFileSync('supabase/migrations/20261216010000_school_subscriptions_v1.sql','utf8'));
 const auth=createParticipationAuth({admin:adapter(db),allowLevel3:false});
 const backend=createSchoolSubscription({hash,admin:{rpc:async(name,p)=>{
  assert.equal(name,'beagu_school_subscription_v1');
  return db.transaction(async tx=>{await tx.exec('set local role service_role');
    return {data:(await tx.query('select public.beagu_school_subscription_v1($1,$2,$3) as result',[p.p_action,p.p_token_hash,p.p_school_id])).rows[0].result};
  });
 }}});
 browser=await chromium.launch({executablePath:process.env.BEAGU_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 async function open(mobile){
  const sign=await auth({action:'login',code:'BG26-AAAA-BBBB-CCCC-DDDD-EEEE'});assert.equal(sign.status,200);
  const page=await browser.newPage({viewport:{width:mobile?390:1440,height:mobile?844:960},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
  page.setDefaultTimeout(6300);
  page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
  await page.route('**/*',r=>serveFixture(r,sample));
  await page.exposeFunction('testCall',async(body,t)=>{
   const res=body.action==='verify'?await auth(body,t):await backend(body,t);
   if(body.action!=='verify')console.log(mobile?'390':'1440',body.action,res.status,res.body.schools?.length);
   return res;
  });
  await page.addInitScript(fixtureApi,sample);
  await page.addInitScript(t=>{
    localStorage.setItem('beagu-level-session-v1',t);
    const base=window.fetch;
    window.fetch=async(input,opt)=>{
     const b=typeof opt?.body==='string'&&opt.body.startsWith('{')?JSON.parse(opt.body):{};
     if(b.action?.startsWith('school_subscription_')||b.action==='verify'){
       const r=await window.testCall(b,new Headers(opt.headers).get('x-beagu-session')||'');return Response.json(r.body,{status:r.status});
     }
     return base.call(window,input,opt);
    };
  },sign.body.token);
  const report=origin+'/school-report.html?school_id='+schoolId;
  await page.goto(report);const b=page.locator('#reportSchoolBasics .school-subscribe');await b.waitFor();await settle(page);
  const toggle=page.locator(mobile?'#beagu-pocket-toggle':'#beaguHomeSidebarToggle');
  const nav=page.locator(mobile?'#beaguPocketDrawer nav':'#beagu-primary-nav');
  async function menu(){
   if(mobile){if(!await nav.isVisible())await toggle.tap();}
   else if((await toggle.getAttribute('aria-expanded'))!=='true')await toggle.click();
   await nav.locator('.beagu-subscription-section').waitFor();await settle(page);
  }
  const press=async()=>mobile?b.tap():b.click();
  const wait=async active=>page.waitForFunction(x=>document.querySelector('#reportSchoolBasics .school-subscribe')?.getAttribute('aria-pressed')===String(x),active);
  const link=nav.locator('.beagu-subscription-section a');
  const check=async()=>{await settle(page);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));};
  return {page,b,menu,press,wait,link,nav,check};
 }
 const pc=await open(false);await pc.wait(false);await pc.press();await pc.wait(true);await pc.menu();await pc.link.waitFor();await pc.check();
 assert.equal(await pc.link.textContent(),sample.school_name);

 const mob=await open(true);await mob.wait(true);await mob.menu();await mob.link.waitFor();await mob.check();
 assert.equal(await mob.link.getAttribute('href'),'school-report.html?school_id='+schoolId);

 await mob.link.tap();await mob.b.waitFor();await mob.wait(true);await mob.press();await mob.wait(false);
 await mob.menu();await mob.nav.getByText('구독한 학교가 없습니다.').waitFor();
 await pc.page.reload();await pc.wait(false);await pc.menu();await pc.nav.getByText('구독한 학교가 없습니다.').waitFor();
 await pc.check();assert.equal((await db.query('select count(*) n from beagu_private.school_subscriptions_v1')).rows[0].n,0);
 assert.deepEqual(errors,[]);console.log('PASS desktop subscribe, mobile restore, link, unsubscribe, desktop reload, empty DB');
}
run().catch(async e=>{console.error(String(e.stack).slice(0,630),errors);for(const c of browser?.contexts()||[])for(const p of c.pages())console.log(await p.evaluate(()=>[location.pathname,document.querySelector('#schoolSubscriptionNotice')?.textContent,document.querySelector('.school-subscribe')?.textContent,document.querySelector('.beagu-subscription-section')?.innerText,!!localStorage.getItem('beagu-level-session-v1')]));process.exitCode=1}).finally(async()=>{await browser?.close();await db?.close()});
