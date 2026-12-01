// Local VM contract: not a browser or a deployment test. No real network calls.
const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'../js/beagu-release-info-v1.js'),'utf8');
const base={schema:1,version:'v1.2.0',name:'정돈',environment:'candidate',commit:null,builtAt:null,deployedAt:null,changes:['UI 개선','<img src=x onerror=alert(1)>']};
class Element{constructor(tag){this.tag=tag;this.children=[];this.textContent='';this.className='';this.classList={contains:()=>false}}append(...kids){this.children.push(...kids)}}
async function run({meta=base,host='baeguindex.com',path='/',game=false,embedded=false,status=200,commonFooter=false}){
 const body=new Element('body');body.classList.contains=x=>game&&x==='arcade-body';
 const common=commonFooter?new Element('footer'):null;if(common){common.className='beagu-common-footer';body.append(common);common.before=node=>body.children.splice(body.children.indexOf(common),0,node);}
 const document={body,querySelector:selector=>{assert.equal(selector,'.beagu-common-footer');return common;},currentScript:{src:'https://'+host+path+'js/beagu-release-info-v1.js'},createElement:t=>new Element(t)};
 const win={};win.self=win;win.top=embedded?{}:win;let fetchCount=0;
 vm.runInNewContext(code,{window:win,document,location:{hostname:host,pathname:path},URL,fetch:async(url,opts)=>{fetchCount++;assert.equal(url.origin,'https://'+host);assert.equal(opts.credentials,'same-origin');return {ok:status===200,json:async()=>meta}}});
 await new Promise(r=>setImmediate(r));return {body,fetchCount,summary:body.children.at(-1)?.hidden||body.children.at(-1)?.children[0]?.hidden?undefined:body.children.at(-1)?.children[0]?.textContent};
}
(async()=>{const prod={...base,environment:'production',commit:'a'.repeat(40),builtAt:'2026-11-24T00:00:00Z',deployedAt:'2026-11-24T00:10:00Z'};
 const cases=[{args:{},expected:'미배포 · v1.2.0 · 정돈'},{args:{meta:prod},expected:'v1.2.0 · 정돈'},{args:{meta:prod,host:'www.baeguindex.com'},expected:'v1.2.0 · 정돈'},{args:{meta:prod,path:'/_preview/'},expected:'미배포 · v1.2.0 · 정돈'},{args:{meta:prod,host:'example.test'},expected:'미배포 · v1.2.0 · 정돈'},{args:{meta:{...prod,commit:'bad'}},expected:'미배포 · v1.2.0 · 정돈'},{args:{meta:{...prod,version:'bad'}},expected:undefined},{args:{status:404},expected:undefined},{args:{game:true},expected:undefined},{args:{embedded:true},expected:undefined}];
 for(const t of cases){const r=await run(t.args);assert.equal(r.summary,t.expected);if(t.args.game||t.args.embedded)assert.equal(r.fetchCount,0)}
 for(const version of ['v1.11.13.1','v1.11.14']){const r=await run({meta:{...prod,version}});assert.equal(r.summary,version+' · 정돈');}
 for(const version of ['v1.11.13.1.2','v1.11.13.','v1.11.13.bad'])assert.equal((await run({meta:{...prod,version}})).summary,undefined);
 const positioned=await run({meta:prod,commonFooter:true});assert.equal(positioned.body.children[1].className,'beagu-release-footer');assert.equal(positioned.body.children[0].className,'beagu-common-footer');assert.equal(positioned.summary,'v1.2.0 · 정돈');
 const r=await run({meta:prod});assert.equal(r.body.children.at(-1).children.length,1);assert.equal(r.body.children.at(-1).children[0].tag,'span');assert.doesNotMatch(JSON.stringify(r.body),/aaaaaaaaaaaa|빌드 커밋|배포 날짜|빌드 시각/);assert.doesNotMatch(JSON.stringify(r.body),/UI 개선|onerror=alert/);console.log('PASS: version metadata 13 groups; mock DOM, no network');
})().catch(e=>{console.error(e);process.exitCode=1});
