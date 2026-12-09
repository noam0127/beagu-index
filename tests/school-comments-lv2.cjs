/* Run: node tests/school-comments-lv2.cjs. Mock DOM/transport; no network or production data. */
'use strict';
const fs=require('node:fs'), assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
const ui=read('js/beagu-school-comments-v1.js'), page=read('school-report.html');
const edge=read('supabase/functions/beagu-postit-api-v1/index.ts');
const sql=read('supabase/migrations/20261209153000_beagu_school_comments.sql');
const checks=[
 ['hidden default',page.includes('id="schoolCommentsPanel" class="year-overview school-comments-panel" aria-label="우리 학교 이야기" hidden')],
 ['no persisted draft',!ui.includes('localStorage.setItem')],
 ['literal text only',!ui.includes('innerHTML')&&ui.includes('n.textContent=text')],
 ['server proof', ['s.access_level=2','s.expires_at>clock_timestamp()','d.device_secret_sha256=p_device_hash','r.disabled=false','for share of s,d,r'].every(x=>sql.includes(x))],
 ['legacy rollback isolation',sql.includes("status in ('school_published','school_hidden','school_removed')")&&sql.includes("set school_comment_scope=true,status='school_published'")&&edge.includes('.eq("school_comment_scope",false).eq("status","published")')],
 ['private RPC',sql.includes('from public,anon,authenticated')&&sql.includes('to service_role')],
 ['no-store',edge.includes('"Cache-Control":"no-store"')],
 ['owner check',sql.includes('v_target.author_uid<>v_actor')],
 ['scope check',sql.includes('p.school_id=p_school_id and p.status')],
 ['report hide',sql.includes('v_reports>=3')&&sql.includes("status='school_hidden'")],
 ['atomic nonce reuse',sql.includes('beagu_postit_create_post_v2')&&sql.includes('REQUEST_CONFLICT')]
];
for(const [label,ok] of checks)assert.ok(ok,label);
class N {
 constructor(tag){this.tag=tag;this.children=[];this.handlers={};this.hidden=false;this.textContent='';this.value='';this.attrs={}}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(k,v){this.handlers[k]=v}
 querySelectorAll(tag){return this.children.flatMap(n=>[...(n.tag===tag?[n]:[]),...n.querySelectorAll(tag)])}
 fire(k,event={preventDefault(){}}){return this.handlers[k]?.(event)}
}
(async()=>{
 let c={schoolId:'A123456',level:0,session:'a'.repeat(64),demo:false};
 const store={'beagu-level-session-v1':c.session,'beagu-referral-device-secret-v1':'b'.repeat(64)};
 const win=new N('window'),doc=new N('document'),host=new N('section');doc.createElement=t=>new N(t);host.hidden=true;
 const calls=[],pending=[];let uuid=0;
 const mockFetch=(url,opts)=>new Promise(resolve=>{calls.push(JSON.parse(opts.body));pending.push(resolve)});
 new Function('window','document','localStorage','fetch','AbortController','crypto','setTimeout','clearTimeout','setInterval','clearInterval','confirm',ui)(
 win,doc,{getItem:k=>store[k]},mockFetch,class{constructor(){this.signal={}}abort(){this.signal.aborted=true}},
 {randomUUID:()=>String(++uuid)},()=>1,()=>{},()=>1,()=>{},()=>true);
 const ctrl=win.BeaguSchoolComments.create(host,()=>c,'https://example.invalid');
 const flush=async()=>{for(let i=0;i<10;i++)await Promise.resolve()};
 const resolve=(answer,ok=true,status=200)=>pending.shift()({ok,status,json:async()=>answer});
 let passed=0;const test=(ok,label)=>{assert.ok(ok,label);passed++};
 ctrl.sync();test(host.hidden&&calls.length===0,'Lv0 hidden/no request');
 c.level=1;ctrl.sync();test(host.hidden&&calls.length===0,'Lv1 hidden/no request');
 c.level=2;ctrl.sync();test(!host.hidden&&calls.length===0,'Lv2 lazy');
 host.querySelectorAll('button')[0].fire('click');
 test(calls.at(-1).operation==='list'&&calls.at(-1).school_id===c.schoolId,'scoped list');
 resolve({school_id:c.schoolId,count:1,comments:[{id:'id',body:'<img onerror=bad>',mine:false,likes:0,liked:false,created_at:'2026-12-09'}]});await flush();
 test(host.querySelectorAll('p').some(n=>n.textContent==='<img onerror=bad>'),'literal text rendering');
 let input=host.querySelectorAll('textarea')[0],form=host.querySelectorAll('form')[0];
 input.value='test';input.fire('input');form.fire('submit');let id=calls.at(-1).request_id;
 resolve({error:'TEMPORARY_ERROR'},false,503);await flush();form.fire('submit');
 test(calls.at(-1).request_id===id,'retry uses same nonce');
 resolve({id:'ok'});await flush();test(calls.at(-1).operation==='list','refresh after mutation');
 c.schoolId='B123456';ctrl.sync();resolve({school_id:'A123456',count:1,comments:[{body:'old'}]});await flush();
 test(host.querySelectorAll('p').every(n=>n.textContent!=='old'),'stale school response blocked');
 host.querySelectorAll('button')[0].fire('click');resolve({error:'LEVEL2_DEVICE_REQUIRED'},false,403);await flush();
 test(host.hidden&&host.children.length===0,'403 purges DOM');
 ctrl.sync();host.querySelectorAll('button')[0].fire('click');win.fire('beagu:participation-logged-out');
 resolve({school_id:'B123456',count:1,comments:[{body:'secret'}]});await flush();
 test(host.hidden&&host.children.length===0,'logout blocks late response');
 delete store['beagu-referral-device-secret-v1'];ctrl.sync();test(host.hidden,'missing original device proof');
 console.log('school-comments: '+checks.length+' static assertions + '+passed+' mock behavior cases passed');
})().catch(e=>{console.error(e);process.exitCode=1});
