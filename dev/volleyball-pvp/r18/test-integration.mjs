import {composeDuel} from './integration.mjs';
import {lobbyUI as U} from '../r15/ui.mjs';
import {officialDuel as A} from '../r16/duel-api.mjs';
import {officialStats as S} from '../r15/contract.mjs';
async function verify({composeDuel,U,A,S}){
 let n=0;const check=x=>{if(!x)throw Error("R18 assertion "+(n+1));n++;};
 const school={school_id:"A123456",school_name:"가람초",eligible:true};
 const snap={phase:"finished",leftScore:25,rightScore:24,activeTenths:850,effects:{power:[{side:"left",itemScore:0}]},itemEvents:{left:[]}};
 let data=null,room=null,netOpts,gameCount=0,gameConnects=0,finished=false,startedResolve,results=[],requests=[],locks=[],notices=[];
 const picker={get:()=>school,setLocked:x=>locks.push(x),resetForChange(){this.onChange(null);}};
 const storage={getItem:()=>null,setItem(){},removeItem(){}};
 const ranking={request:async(method,p)=>{if(this===ranking){}requests.push(p);if(p.action==="start")return new Promise(resolve=>{startedResolve=()=>resolve({school,session:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",duelTicket:"a".repeat(64)});});return {score:3280,recorded:true,duelMultiplier:2};}};
 const requestLobby=async(a,b)=>{if(a==="session")return {ok:true,token:"session"};if(a==="school"){data={ok:true,schoolName:school.school_name};return data;}if(a==="random"){room={ok:true,roomId:"room1",role:"host",status:"paired",mode:"random",revision:1,mySchool:school.school_name,opponentSchool:"푸른초"};return room;}if(a==="home"||a==="cancel"){room=null;return {ok:true,room:null,schoolName:school.school_name};}if(a==="resume")return room||{ok:true,room:null,schoolName:school.school_name};if(a==="signal_poll")return {ok:true,messages:[]};throw Error(a);};
 const opts={picker,ranking,requestLobby,storage,makePC:()=>({}),makeTransport:o=>{netOpts=o;return {start:async()=>{},accept:async()=>true,send:()=>true,close(){}};},makeMatch:o=>{gameCount++;return {connected(){gameConnects++;},tick(){},draw(){},state:()=>({phase:finished?"finished":"playing",snapshot:snap,canSettle:false}),receive(){},disconnect(){},close(){}};},makeOfficial:A,makeStats:S,makeController:U,onResult:r=>results.push(r),onNotice:r=>notices.push(r),confirmChange:()=>true};
 let disabled=false;try{composeDuel(opts);}catch(e){disabled=e.message==="duel_gateway_not_enabled";}check(disabled);
 const c=composeDuel({...opts,enabled:true});
 check(!await c.controller.run("random"));check(!await c.choose({...school,eligible:false}));check(c.controller.state().school===null);
 check(await c.choose(school));check(c.controller.state().selectedSchool===school.school_id);
 check(await c.controller.run("random"));check(gameCount===1&&locks.at(-1)===true);
 netOpts.onState("connected");await Promise.resolve();check(requests.length===1&&gameConnects===0);netOpts.onState("connected");check(requests.length===1);
 startedResolve();for(let i=0;i<8;i++)await Promise.resolve();check(gameConnects===1);
 finished=true;c.frame({});c.frame({});for(let i=0;i<10;i++)await Promise.resolve();
 check(requests.filter(x=>x.action==="submit").length===1);check(results.length===1&&results[0].confirmed&&results[0].result.score===3280);
 check(await c.controller.run("home"));check(locks.at(-1)===false);
 finished=false;check(await c.choose(school));check(await c.controller.run("random"));netOpts.onState("connected");await Promise.resolve();check(requests.filter(x=>x.action==="start").length===2);
 check(await c.controller.run("home"));startedResolve();for(let i=0;i<8;i++)await Promise.resolve();check(gameConnects===1&&requests.filter(x=>x.action==="submit").length===1);
 c.dispose();check(picker.onChange===null&&locks.at(-1)===false);return n;
}
console.log('R18 integration checks:',await verify({composeDuel,U,A,S}));
