import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const src=await readFile(new URL('../js/beagu-school-subscription-v1.js',import.meta.url),'utf8');
const fixture={id:'1234567',name:'시험초등학교'},store=new Map(),data=new Map(),token='a'.repeat(64),token2='b'.repeat(64);
const key='beagu-level-session-v1';store.set(key,token);
const calls=[];const win=new EventTarget();const doc=new EventTarget();
class Element{constructor(tag){this.tagName=tag;this.children=[];this.attrs={};this.isConnected=true} append(...nodes){this.children.push(...nodes)} replaceChildren(){this.children=[]}setAttribute(k,v){this.attrs[k]=v}}
Object.assign(doc,{createElement:tag=>new Element(tag),visibilityState:'visible'});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
vm.runInNewContext(src,{window:win,document:doc,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},AbortSignal,queueMicrotask,fetch:async(_,q)=>{
 const t=q.headers['X-Beagu-Session'];const {action,schoolId}=JSON.parse(q.body);const list=data.get(t)||[];assert.equal(q.cache,'no-store');calls.push(action);
 if(action.endsWith('add')){assert.equal(schoolId,fixture.id);data.set(t,[fixture]);}
 if(action.endsWith('remove'))data.set(t,[]);
 return {ok:true,status:200,json:async()=>({schools:data.get(t)||list})};
}});
const button=new Element('button'),sidebar=new Element('div');win.BeaguSchoolSubscription.bind(button,fixture.id,fixture.name);win.BeaguSchoolSubscription.mount(sidebar);
await tick();
assert.equal(calls.filter(x=>x==='school_subscription_list').length,1);
assert.equal(button.attrs['aria-pressed'],'false');
assert.equal(await win.BeaguSchoolSubscription.toggle(fixture.id),'학교를 구독했어요.');
assert.equal(button.attrs['aria-pressed'],'true');
assert.equal(sidebar.children[0].children[0].children[0].textContent,fixture.name);
store.set(key,token2);win.dispatchEvent(new Event('beagu:level-state-change'));await tick();
assert.equal(button.attrs['aria-pressed'],'false');
assert.equal(sidebar.children[0].textContent,'구독한 학교가 없습니다.');
store.set(key,token);win.dispatchEvent(new Event('beagu:level-state-change'));await tick();
assert.equal(await win.BeaguSchoolSubscription.toggle(fixture.id),'구독을 해제했어요.');
store.delete(key);win.dispatchEvent(new Event('beagu:participation-logged-out'));
assert.equal(button.attrs['aria-pressed'],'false');
assert.match(sidebar.children[0].textContent,/개인 참여코드/);
console.log('PASS: simulated UI, shared request, add/remove, account switch, logout and sidebar links');
