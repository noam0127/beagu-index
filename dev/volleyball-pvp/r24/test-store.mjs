/* Run in Node by loading MatchStore.gs as text with Function; no network. */
import fs from 'node:fs';
import {makeSheetGateway} from './gateway.mjs';
const h=new Function(fs.readFileSync(new URL('./MatchStore.gs',import.meta.url),'utf8')+'\nreturn {emptyState,dispatchSheet,parseTrustedRequest,sheetStore};')();
async function tests({emptyState,dispatchSheet,parseTrustedRequest,sheetStore,makeSheetGateway}){
 let n=0;const check=(v)=>{if(!v)throw Error("R24 test "+(n+1));n++;};
 let t=1000000,ix=0,held=false,failWrite=false,commits=0,stored=JSON.stringify(emptyState());
 const rand=n=>(++ix).toString(16).padStart(n*2,"0"),digest=x=>"hash:"+String(x).split("").reverse().join("")+":x";
 const lock={tryLock(){if(held)return false;held=true;return true;},releaseLock(){held=false;}};
 const store={read:()=>JSON.parse(stored),write(s){if(failWrite)throw Error("write");stored=JSON.stringify(s);commits++;}};
 const q=(a,b={},k=null)=>({action:a,body:b,token:k,ts:t,nonce:rand(24),random32:rand(32),random24:[rand(24),rand(24)]});
 const exec=q=>dispatchSheet({lock,store,clock:()=>t,digest,request:q});
 const call=(a,b,k)=>exec(q(a,b,k));
 const user=()=>{const x=call("session");check(x.ok);check(call("school",{schoolId:"A123456",schoolName:"테스트초"},x.token).ok);return x.token;};
 const users=Array.from({length:22},user);
 check(!stored.includes(users[0]));
 let first;
 for(let i=0;i<22;i+=2){const a=call("random",{},users[i]),b=call("random",{},users[i+1]);if(i===0)first=b.roomId;check(a.ok&&b.ok);check(b.status===(i<20?"paired":"queued"));}
 check(JSON.parse(stored).rooms.filter(([,r])=>r.status==="paired").length===10);
 check(call("resume",{},users[20]).queuePosition===1);
 check(call("finish",{roomId:first},users[0]).status==="finished");
 check(call("resume",{},users[20]).status==="paired");
 check(call("rematch",{roomId:first},users[0]).rematch.mine===true);
 const second=call("rematch",{roomId:first},users[1]);check(second.status==="queued"&&second.queuePosition===1);
 check(call("rematch",{roomId:first},users[0]).roomId===second.roomId);
 const signalRoom=call("resume",{},users[2]).roomId;
 check(call("signal_send",{roomId:signalRoom,message:{kind:"offer",description:{type:"offer",sdp:"fixture"}}},users[2]).id===1);
 check(call("signal_poll",{roomId:signalRoom,after:0},users[3]).messages.length===1);
 check(call("signal_poll",{roomId:signalRoom,after:1},users[3]).messages.length===0);
 check(call("signal_send",{roomId:signalRoom,message:{kind:"ice",candidate:{candidate:"fixture"}}},users[2]).id===2);
 check(call("signal_poll",{roomId:signalRoom,after:1},users[3]).messages[0].id===2);
 const before=stored;failWrite=true;check(call("home",{},users[2]).code==="unavailable"&&stored===before&&!held);failWrite=false;
 held=true;check(call("home",{},users[2]).code==="busy");held=false;
 const request=q("resume",{},users[2]);check(exec(request).ok);const count=commits;check(exec(request).code==="request_replayed"&&commits===count);
 t+=46000;check(call("resume",{},users[2]).status==="expired");check(JSON.parse(stored).rooms.every(([,r])=>r.status!=="paired"));
 const u=user(),v=user();const invite=call("friend",{},u);check(invite.ok&&!stored.includes(invite.invite));check(call("join",{invite:invite.invite},v).status==="paired");check(call("join",{invite:invite.invite},users[4]).code==="invite_unavailable");
 const newId=call("resume",{},u).roomId;call("finish",{roomId:newId},u);t+=31000;check(call("rematch",{roomId:newId},u).rematch.closed);
 let cells=Array(65).fill("");const sh=sheetStore({readCells:()=>cells,atomicWrite:v=>{cells=v;},encode:s=>s,decode:s=>s});
 let bad=false;try{sh.read();}catch{bad=true;}check(bad);sh.write(emptyState());check(sh.read().version===1&&cells.length===65);
 const big=emptyState();big.extra="x".repeat(40001);sh.write(big);check(sh.read().extra.length===40001&&cells[1].length===20000);
 const prior=cells;try{sh.write({...big,extra:"x".repeat(1280001)});}catch{}check(cells===prior);
 const msg=q("session");const mac="a".repeat(64),raw=JSON.stringify({payload:JSON.stringify(msg),mac});check(parseTrustedRequest(raw,{clock:()=>t,verify:(s,m)=>m===mac}).action==="session");bad=false;try{parseTrustedRequest(raw,{clock:()=>t,verify:()=>false});}catch{bad=true;}check(bad);
 let posted=0;const gateway=makeSheetGateway({origin:"https://baeguindex.com",resolveSchool:async id=>({eligible:true,school_id:id,school_name:"정식학교"}),randomHex:rand,clock:()=>t,sign:async()=>mac,post:async raw=>{posted++;const r=parseTrustedRequest(raw,{clock:()=>t,verify:()=>true});check(r.body.schoolName==="정식학교"&&r.body.schoolId==="A123456");return {ok:true};}});
 check((await gateway({requestOrigin:"https://other.example",action:"school",token:u,body:{schoolId:"A123456"}})).ok===false&&posted===0);
 check((await gateway({requestOrigin:"https://baeguindex.com",action:"school",token:u,body:{schoolId:"A123456",schoolName:"임의"}})).ok&&posted===1);
 return n;
}
console.log('R24',await tests({...h,makeSheetGateway}));
