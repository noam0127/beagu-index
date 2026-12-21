import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const src=await readFile(new URL('../js/beagu-school-subscription-v1.js',import.meta.url),'utf8');
const fixture={id:'1234567',name:'시험초등학교'},store=new Map(),data=new Map(),token='a'.repeat(64),token2='b'.repeat(64);
const key='beagu-level-session-v1';store.set(key,token);
const calls=[];const win=new EventTarget();const doc=new EventTarget();
const subEvents=[];win.addEventListener('beagu:school-subscription',e=>subEvents.push([...e.detail.ids]));
class Element{constructor(tag){this.tagName=tag;this.children=[];this.attrs={};this.isConnected=true} append(...nodes){this.children.push(...nodes)} replaceChildren(){this.children=[]}setAttribute(k,v){this.attrs[k]=v}}
Object.assign(doc,{createElement:tag=>new Element(tag),visibilityState:'visible'});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
vm.runInNewContext(src,{window:win,document:doc,CustomEvent,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},AbortSignal,queueMicrotask,fetch:async(_,q)=>{
 const t=q.headers['X-Beagu-Session'];const {action,schoolId}=JSON.parse(q.body);const list=data.get(t)||[];assert.equal(q.cache,'no-store');calls.push(action);
 if(t==='c'.repeat(64))return {ok:false,status:403,json:async()=>({error:'FORBIDDEN'})};
 if(action.endsWith('add')){assert.equal(schoolId,fixture.id);data.set(t,[fixture]);}
 if(action.endsWith('remove'))data.set(t,[]);
 return {ok:true,status:200,json:async()=>({schools:data.get(t)||list})};
}});
const button=new Element('button'),sidebar=new Element('div');win.BeaguSchoolSubscription.bind(button,fixture.id,fixture.name);win.BeaguSchoolSubscription.mount(sidebar);
await tick();
assert.equal(calls.filter(x=>x==='school_subscription_list').length,1);
assert.equal(button.attrs['aria-pressed'],'false');
assert.deepEqual([...win.BeaguSchoolSubscription.ids()],[],'empty personal list yields no signal ids');
// Empty-to-empty is suppressed by the shipped v2.00.34 signal deduplication.
assert.equal(subEvents.length,0,'initial empty list does not trigger duplicate feed rendering');
assert.equal(sidebar.children[1].href,'index.html');
assert.equal(sidebar.children[1].textContent,'학교 찾기');
assert.equal(await win.BeaguSchoolSubscription.toggle(fixture.id),'학교를 구독했어요.');
assert.equal(button.attrs['aria-pressed'],'true');
assert.equal(sidebar.children[0].children[0].children[0].textContent,fixture.name);
assert.deepEqual([...win.BeaguSchoolSubscription.ids()],[fixture.id],'subscribed id exposed as recommendation signal');
assert.deepEqual(subEvents.at(-1),[fixture.id],'subscribe emits updated ids');
assert.ok(![...store.values()].some(v=>String(v).includes(fixture.id)),'subscription list never persisted to localStorage');
store.set(key,token2);win.dispatchEvent(new Event('beagu:level-state-change'));await tick();
assert.deepEqual([...win.BeaguSchoolSubscription.ids()],[],'account switch clears signal ids');
assert.deepEqual(subEvents.at(-1),[],'reset/load emits cleared ids');
assert.equal(button.attrs['aria-pressed'],'false');
assert.equal(sidebar.children[0].textContent,'구독한 학교가 없습니다.');
store.set(key,token);win.dispatchEvent(new Event('beagu:level-state-change'));await tick();
assert.deepEqual([...win.BeaguSchoolSubscription.ids()],[fixture.id],'returning account reloads its own ids');
assert.equal(await win.BeaguSchoolSubscription.toggle(fixture.id),'구독을 해제했어요.');
assert.deepEqual([...win.BeaguSchoolSubscription.ids()],[],'unsubscribe clears signal ids');
assert.deepEqual(subEvents.at(-1),[],'unsubscribe emits updated ids');
store.delete(key);win.dispatchEvent(new Event('beagu:participation-logged-out'));
assert.deepEqual([...win.BeaguSchoolSubscription.ids()],[],'signed-out state yields no signal ids');
assert.deepEqual(subEvents.at(-1),[],'logout reset emits empty ids');
assert.equal(button.attrs['aria-pressed'],'false');
assert.match(sidebar.children[0].textContent,/개인참여코드/);
assert.equal(sidebar.children[1].href,'levels.html');
assert.equal(sidebar.children[1].textContent,'레벨 안내 보기');
// My-records entry point: load()/state() expose no ids for locked accounts
// (common password / Lv.0), and the list is still never persisted.
store.set(key,'c'.repeat(64));win.dispatchEvent(new Event('beagu:level-state-change'));
await win.BeaguSchoolSubscription.load();await tick();
assert.equal(win.BeaguSchoolSubscription.state(),'locked');
assert.deepEqual([...win.BeaguSchoolSubscription.ids()],[],'locked account yields no ids');
assert.match(sidebar.children[0].textContent,/개인참여코드/);
assert.equal(sidebar.children[1].href,'levels.html');
assert.equal(sidebar.children[1].textContent,'레벨 안내 보기');
assert.ok(![...store.values()].some(v=>String(v).includes(fixture.id)),'locked list never persisted');
store.set(key,token);await win.BeaguSchoolSubscription.load(true);await tick();
assert.equal(win.BeaguSchoolSubscription.state(),'ok','personal account reloads via load()');
console.log('PASS: simulated UI, shared request, add/remove, account switch, logout, sidebar links, ids() signal events and load()/state() privacy');
