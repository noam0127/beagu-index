import {lobbyUI} from '../../../js/volleyball-pvp/r15/ui.mjs';

// Regression for expired-room reconciliation and stale asynchronous signaling.
function assert(value,message){if(!value)throw Error(message);}
function setup(){
 const calls=[];let resolve,mode='expired',accepted=0;
 const peer={start:async()=>{},accept:async()=>{accepted++;return true;},close(){}};
 const room={ok:true,roomId:'room-a',status:'paired',role:'host',revision:1,mySchool:'Test A'};
 const ctl=lobbyUI({storage:{getItem:()=>'mock-token',setItem(){},removeItem(){}},request:async action=>{
  calls.push(action);
  if(action==='random')return room;
  if(action==='signal_poll'){
   if(mode==='expired')return {ok:false,code:'room_unavailable'};
   return new Promise(r=>resolve=r);
  }
  if(action==='resume')return {...room,status:'expired',revision:2};
  throw Error(action);
 },makeTransport:()=>peer});
 return {ctl,calls,setPending(){mode='pending';},resolve:x=>resolve(x),accepted:()=>accepted};
}
{
 const t=setup();await t.ctl.run('random');await t.ctl.tick();
 assert(t.ctl.state().room.status==='expired','expired room must reconcile immediately');
 assert(t.calls.join(',')==='random,signal_poll,resume','one reconciliation request only');
}
{
 const t=setup();await t.ctl.run('random');t.setPending();
 const pending=t.ctl.tick();t.ctl.dispose();
 t.resolve({ok:true,messages:[{id:1,message:{kind:'offer'}}]});await pending;
 assert(t.ctl.state().connection==='idle'&&t.ctl.state().error===''&&t.accepted()===0,'stale response must not mutate disposed connection');
}
console.log('PASS: expired-room reconciliation; disposed-peer stale response');
