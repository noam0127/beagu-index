import {localLobby} from './local-lobby.mjs';
import {reward,localRewards} from './reward.mjs';
async function verify(L,reward,localRewards){
 let n=0;const check=x=>{if(!x)throw Error("R14 "+(n+1));n++};let t=0,ix=0;
 const req=L({now:()=>t,token:n=>String(++ix).padStart(n*2,"0"),schools:new Map([["a","가람초"],["b","푸른초"]]),maxGames:1});
 const user=school=>{let k=req("session").token;req("school",{schoolId:school},k);return k};
 const a=user("a"),b=user("b"),c=user("a"),d=user("b");
 const old=req("random",{},a);req("random",{},b);const wait=req("random",{},c);check(req("random",{},d).status==="queued");
 check(req("finish",{roomId:old.roomId},a).status==="finished");check(req("resume",{},c).status==="paired");check(req("resume",{},b).rematch.mine===false);
 check(req("finish",{roomId:old.roomId},a).status==="finished");
 check(req("rematch",{roomId:old.roomId},a).rematch.mine);check(req("resume",{},b).rematch.other);
 check(req("rematch_withdraw",{roomId:old.roomId},a).rematch.mine===false);
 check(req("rematch",{roomId:old.roomId},a).rematch.mine);
 const newGame=req("rematch",{roomId:old.roomId},b);check(newGame.status==="queued"&&newGame.roomId!==old.roomId&&newGame.queuePosition===1);check(req("rematch",{roomId:old.roomId},a).roomId===newGame.roomId);
 check(req("resume",{},a).mySchool==="가람초");check(req("cancel",{roomId:wait.roomId},c).status==="cancelled");check(req("resume",{},a).status==="paired");check(req("finish",{roomId:old.roomId},a).code==="room_unavailable");
 req("finish",{roomId:newGame.roomId},a);req("home",{},b);check(req("resume",{},a).rematch.closed);check(req("rematch",{roomId:newGame.roomId},a).rematch.closed);
 const aa=req("friend",{},a);check(req("join",{invite:aa.invite},b).status==="paired");check(req("join",{invite:aa.invite},c).code==="invite_unavailable");req("finish",{roomId:aa.roomId},a);
 t=30001;check(req("resume",{},a).rematch.closed);check(req("rematch",{roomId:aa.roomId},b).rematch.closed);
 const next=req("random",{},c);check(req("random",{},d).status==="paired");t+=45001;check(req("resume",{},c).status==="expired");check(req("resume",{},d).status==="expired");
 const s={phase:"finished",leftScore:25,rightScore:24,activeTenths:850,effects:{power:[{side:"left",itemScore:0}]}},win=reward(s);check(win.normal===1640&&win.points===3280&&win.duelMultiplier===2);check(reward({...s,leftScore:24,rightScore:25}).points===1490);check(reward({...s,phase:"paused"})===null);check(reward({...s,rightScore:25})===null);
 check(reward({...s,rightScore:0,activeTenths:9000,effects:{power:[{side:"left",itemScore:100}]}}).points===37400);
 const ledger=localRewards(),first=ledger.record("match1",s);check(ledger.record("match1",{...s,activeTenths:999})===first);check(ledger.record("match2",{...s,phase:"paused"})===null);
 return n;
}
console.log('R14 new assertions:',await verify(localLobby,reward,localRewards));
