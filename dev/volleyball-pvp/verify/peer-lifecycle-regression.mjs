import {lobbyUI} from '../../../js/volleyball-pvp/r15/ui.mjs';
import {composeDuel} from '../../../js/volleyball-pvp/r18/integration.mjs';

// No network/DB: verify that async callbacks cannot resurrect a disposed or failed peer.
const assert=(v,m)=>{if(!v)throw Error(m);};
{
 let resolve,created=0,notifications=0;
 const ctl=lobbyUI({storage:{getItem:()=>'token',setItem(){},removeItem(){}},request:async()=>new Promise(r=>resolve=r),makeTransport:()=>{created++;return {start:async()=>{},close(){}};},onChange:()=>notifications++});
 const p=ctl.run('random');ctl.dispose();const n=notifications;
 resolve({ok:true,roomId:'room-a',status:'paired',role:'host',revision:1,mySchool:'A'});
 assert(await p===false&&created===0&&notifications===n&&ctl.state().connection==='idle','disposed lobby was resurrected');
}
{
 let resolve,calls=0;
 const ctl=lobbyUI({storage:{getItem:()=>null,setItem(){throw Error('stale token');},removeItem(){}},request:async()=>{calls++;return new Promise(r=>resolve=r);},makeTransport:()=>{throw Error('stale peer');}});
 const p=ctl.run('random');ctl.dispose();resolve({ok:true,token:'test'});
 assert(await p===false&&calls===1,'late session continued into matchmaking');
}
{
 let events=[],cancels=0,started=0,resolve,netArgs;
 const state={room:null,school:null,busy:false};
 const core=composeDuel({enabled:true,picker:{get(){},setLocked(){}},ranking:{request(){}},requestLobby(){},storage:{},makePC:()=>({}),makeTransport:a=>{netArgs=a;return {start:async()=>{},close(){},accept(){}};},makeMatch:()=>({state:()=>({phase:'connecting'}),disconnect(){},connected(){started++;},close(){}}),makeOfficial:()=>({start:()=>new Promise(r=>resolve=r),cancel(){cancels++;}}),makeStats(){},makeController:({makeTransport})=>({state:()=>state,async run(a){if(a==='school'){state.school='A';return true;}state.room={roomId:'room1',mySchool:'A',status:'paired'};makeTransport({role:'host',onState:s=>events.push(s),signal(){}});return true;},dispose(){}})});
 await core.choose({eligible:true,school_id:'AAAA001',school_name:'A'});
 await core.controller.run('random');netArgs.onState('connected');netArgs.onState('failed');resolve(true);
 for(let i=0;i<5;i++)await Promise.resolve();
 assert(started===0&&cancels===1&&events.join(',')==='failed','failed connection restarted after late official start');
}
console.log('PASS: 3 peer lifecycle races');
