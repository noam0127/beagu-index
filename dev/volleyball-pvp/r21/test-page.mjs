import {inviteFromHash,resultPresenter,throttleSettle,mountDuelPage} from './page.mjs';
async function verify({inviteFromHash,resultPresenter,throttleSettle,mountDuelPage}){
 let n=0;const check=x=>{if(!x)throw Error("R21 "+(n+1));n++};
 check(inviteFromHash("#invite="+"a".repeat(48))==="a".repeat(48));check(inviteFromHash("#invite=invalid")===null);check(inviteFromHash("#invite="+"b".repeat(48)+"&x=1")===null);
 const painted=[],drawn=[],p=resultPresenter({paint:s=>painted.push(s),draw:s=>drawn.push(s)});
 p.select("new");check(!p.accept({roomId:"old",confirmed:true,result:{score:1}}));check(drawn.length===0);
 check(p.accept({roomId:"new",confirmed:true,result:{score:3280,duelMultiplier:2,recorded:true},snapshot:{phase:"finished"}}));check(painted.at(-1).includes("2배")&&painted.at(-1).includes("공식 기록 저장"));
 p.select("next");check(painted.at(-1)===""&&!p.accept({roomId:"new",confirmed:true,result:{score:99}}));
 check(p.accept({roomId:"next",confirmed:false,result:null,snapshot:{}}));check(painted.at(-1).includes("확인 불가"));
 let time=0,calls=0,resolve;const g=throttleSettle({settle:()=>{calls++;return new Promise(r=>resolve=r);}},()=>time);
 const a=g.settle(),b=g.settle();check(a===b);await Promise.resolve();check(calls===1);resolve(false);await a;check(!await g.settle()&&calls===1);time=5000;const c=g.settle();await Promise.resolve();check(calls===2);resolve(true);check(await c);
 let disabled=false;try{mountDuelPage({enabled:false});}catch(e){disabled=e.message==="duel_gateway_not_enabled";}check(disabled);
 let badPath=false;try{mountDuelPage({enabled:true,requestLobby:()=>{},invitePath:"//evil.example/a.html"});}catch(e){badPath=e.message==="invalid_invite_path";}check(badPath);
 return n;
}
console.log('R21',await verify({inviteFromHash,resultPresenter,throttleSettle,mountDuelPage}));
