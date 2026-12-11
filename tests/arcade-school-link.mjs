import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script,runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const backend=read('supabase/functions/arcade-leaderboard/index.ts');
const board=read('js/arcade-leaderboard-v1.js');
const history=read('js/arcade-history-v1.js');
const rankPage=read('js/arcade-school-rank-page-v1.js'),rankPanel=read('js/beagu-game-rank-panel-v12304.js');
const lv1=read('js/level-search.js');
const route=read('school-link.html');
const shell=read('arcade-history.html');
for(const src of [board,history,lv1,rankPage,rankPanel])assert.doesNotThrow(()=>new Script(src));
assert.match(backend,/select:"score,created_at,school_id,school_name,difficulty"/);
assert.match(backend,/select:"id,score,created_at,school_id,school_name,difficulty/);
assert.match(backend,/schoolId:record\.school_id\?\?null/);
assert.match(backend,/session_id:"in\.\("\+sessions\.join\(","\)\+"\)"/);
assert.match(board,/function schoolLink\(entry\)/);
assert.match(board,/schoolLink\(entry\)/);
assert.match(board,/link\.target="_top"/);
assert.match(history,/function schoolHeading\(row\)/);
assert.match(history,/school-link\.html\?school_id=/);
assert.match(route,/school-report\.html/);
assert.doesNotMatch(route,/search-lv1\.html|fetch\s*\(|sessionStorage|action:"verify"/);
assert.doesNotMatch(route,/service_role|supabase_secret/i);
assert.match(lv1,/String\(school\.school_id\)!==arcadeTargetId/);
assert.match(lv1,/String\(item\.school_id\)===arcadeTargetId/);
assert.match(lv1,/\.glory-detail-trigger/);
assert.match(shell,/history-school-link/);
for(const school of ['teacher-volleyball.html','teacher-run.html']){
 const page=read(school);
 assert.match(page,/js\/arcade-leaderboard-v1\.js\?v=(?:1119|11115-outcome)/);
}
assert.match(read('index.html'),/href="games.html"/);
if(/href="teacher-volleyball-duel\.html">(?:게임 시작|▶️ PLAY)/.test(read('games.html'))){assert.match(read('games.html'),/href="teacher-volleyball-duel\.html">(?:게임 시작|▶️ PLAY)/);assert.match(read('teacher-volleyball-duel.html'),/href="teacher-volleyball\.html"/);}else assert.match(read('games.html'),/href="teacher-volleyball\.html"/);
assert.match(read('games.html'),/href="teacher-run.html"/);
assert.match(shell,/js\/arcade-school-rank-page-v1\.js\?v=20261211-top100/);
assert.match(rankPage,/BeaguGameRankPanel\.mount/);
assert.match(rankPanel,/school-link\.html\?school_id=/);
assert.match(rankPanel,/name\.target="_top"/);
assert.doesNotMatch(shell,/id="(?:difficulty|tabVolley|tabRun|recordList|older|newer|pageInfo)"/);
assert.match(shell,/id="historyTitle">게임기록/);
await import('./dev0723-ranking.mjs');
assert.match(read('styles/arcade-cabinet-v1.css'),/arcade-rank-school-link::after/);
const script=route.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script);
assert.doesNotThrow(()=>new Script(script));
function verifyRoute(schoolId='A123456',year='2026'){
 let target='';
 const search='?school_id='+encodeURIComponent(schoolId)+'&year='+encodeURIComponent(year);
 runInNewContext(script,{location:{search,href:'https://baeguindex.com/school-link.html'+search,replace:value=>{target=value}},URL,URLSearchParams,fetch:()=>{throw Error('redirect must not perform network access')}});
 return target;
}
assert.equal(verifyRoute(),'https://baeguindex.com/school-report.html?school_id=A123456&year=2026');
assert.equal(verifyRoute('A123456','bad'),'https://baeguindex.com/school-report.html?school_id=A123456');
assert.equal(verifyRoute('../../admin'),'https://baeguindex.com/search.html');
console.log('PASS ranking school links and direct detail route; invalid school rejected, no authentication request');

// Recruitment controls: one-click issue/copy, existing invite reuse, and external lounge link.
if(read('teacher-volleyball-duel.html').includes('boot.mjs?v=1290706b')){
 const {mountLobby}=await import('../js/volleyball-pvp/r21/lobby.mjs');
 const nodes=[];const doc={createElement(tag){return {tag,attrs:{},children:[],append(...items){this.children.push(...items)},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,fn){this[k]=fn}}}};
 const root={ownerDocument:doc,append(...items){nodes.push(...items)}};
 const token='a'.repeat(48);let state={school:'검증초',room:{roomId:'r1',mode:'random',role:'host',status:'waiting'},canRecruit:true,invite:null,busy:false};let calls=0,copied=[];
 const controller={state:()=>state,run:async action=>{assert.equal(action,'recruit');calls++;state={...state,invite:token};return true}};
 const lobby=mountLobby({root,controller,copy:async v=>copied.push(await v),gameOrigin:'https://baeguindex.com'});
 const left=nodes.find(n=>'data-recruit-copy' in n.attrs),right=nodes.find(n=>'data-recruit-lounge' in n.attrs);
 assert.equal(left.textContent,'📋 모집글 복사');assert.equal(left.children[0].textContent,'🔗 초대 링크 포함');assert.equal(left.attrs['aria-label'],'모집글 복사 · 초대 링크 포함');assert.equal(right.textContent,'📣 인디스쿨에서 모집');assert.equal(right.href,'https://indischool.com/tweets/channels/lounge');assert.equal(right.target,'_blank');assert.equal(right.rel,'noopener noreferrer');assert.equal(left.hidden,false);assert.equal(right.hidden,false);
 await left.click();assert.equal(calls,1);assert.match(copied[0],/선생님 배구/);assert.ok(copied[0].endsWith('https://baeguindex.com/teacher-volleyball-duel.html#invite='+token));
 await left.click();assert.equal(calls,1);assert.equal(copied[1],copied[0]);
 state={...state,room:{...state.room,mode:'friend'},canRecruit:false};lobby.render();assert.equal(left.hidden,true);assert.equal(right.hidden,true);const share=nodes.find(n=>n.textContent==='초대 링크 복사');assert.equal(share.hidden,false);await share.click();assert.equal(copied[2],'https://baeguindex.com/teacher-volleyball-duel.html#invite='+token);
 state={...state,room:{...state.room,status:'paired'},invite:null};lobby.render();assert.equal(share.hidden,true);assert.equal(right.hidden,true);
 console.log('PASS one-click recruitment copy and separate lounge navigation');
}

// The current entry surface exposes only solo and random; no invite or rematch actions.
if(/boot\.mjs\?v=(?:13209-queue|indischool-lounge1)/.test(read('teacher-volleyball-duel.html'))){
 const {mountLobby}=await import('../js/volleyball-pvp/r21/lobby.mjs');
 const nodes=[],doc={createElement(tag){return {tag,attrs:{},children:[],append(...items){this.children.push(...items)},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,fn){this[k]=fn}}}};
 const root={ownerDocument:doc,append(...items){nodes.push(...items)}};
 let state={school:null,room:null,busy:false},calls=[],solo=0,copied=[];
 const lobby=mountLobby({root,controller:{state:()=>state,run:async a=>{calls.push(a);return true}},onSolo:()=>solo++,copy:async value=>copied.push(value)});
 const b=nodes.filter(n=>n.tag==='button');assert.deepEqual(b.map(n=>n.attrs['data-duel-action']),['solo','random','cancel']);
 assert.equal(b[0].attrs['aria-label'],'컴퓨터와 대결 · 혼자서 즐기는 경기');assert.equal(b[1].attrs['aria-label'],'사람과 대결 · 전국 선생님 랜덤 매칭');assert.deepEqual(b[0].children.map(n=>n.textContent),['💻','컴퓨터와 대결','혼자서 즐기는 경기','▶ PLAY']);assert.deepEqual(b[1].children.map(n=>n.textContent),['👥','사람과 대결','전국 선생님 랜덤 매칭','▶ MATCH']);assert.ok(b.slice(0,2).every(n=>n.children.every(k=>k.tag!=='button')));assert.equal(b[1].disabled,true);assert.equal(b[2].hidden,true);
 state={school:'검증초',room:null,busy:false};lobby.render();assert.equal(b[1].disabled,false);await b[0].click();await b[1].click();assert.equal(solo,1);assert.deepEqual(calls,['random']);
 state={...state,lobbyCounts:{activeGames:3,waitingPlayers:2},room:{roomId:'r1',mode:'random',status:'waiting'}};lobby.render();const panel=nodes.find(n=>n.attrs.class==='duel-public-recruit'),counts=nodes.find(n=>n.attrs.class==='duel-live-counts');assert.equal(panel.hidden,false);assert.match(counts.textContent,/3경기.*2명/);await panel.children[0].click();assert.match(copied[0],/https:\/\/baeguindex\.com\/teacher-volleyball-duel\.html$/);assert.doesNotMatch(copied[0],/#invite=/);assert.equal(panel.children[1].textContent,'💬 인디스쿨 라운지');assert.equal(panel.children[1].href,'https://indischool.com/tweets/channels/lounge');assert.ok(b[0].hidden&&b[1].hidden&&!b[2].hidden);await b[2].click();assert.deepEqual(calls,['random','cancel']);
 state={...state,room:{roomId:'r1',mode:'random',status:'finished'}};lobby.render();assert.ok(!b[0].hidden&&!b[1].hidden&&b[2].hidden);
 assert.doesNotMatch(read('js/volleyball-pvp/r21/lobby.mjs'),/controller\.run\(["'](?:friend|join|recruit|rematch)["']/);
 console.log('PASS two accessible entry buttons, random only, waiting cancel, new random after finish');
}
