import {queueModel} from './queue-model.mjs';
function test(queueModel){
 let t=1000,i=0,n=0;const check=x=>{if(!x)throw Error("assert "+(n+1));n++};const q=queueModel({schools:new Map([["1",{name:"가람초",eligible:true}],["2",{name:"푸른초",eligible:true}],["3",{name:"미조사초",eligible:false}]]),now:()=>t,token:()=>String(++i).padStart(48,"0")});const a=(id,op,d)=>q.act(id,op,d);
 check(a("A","random").code==="school_required");check(a("A","school",{schoolId:"3"}).code==="school_unavailable");
 for(const id of "ABCDEFGHIJ")check(a(id,"school",{schoolId:id==="A"?"1":"2",name:"spoof"}).ok);
 const r=a("A","random");check(r.mySchool==="가람초"&&r.status==="waiting"&&r.target===25);check(a("A","recruit",{roomId:r.id}).code==="invalid_transition");t+=15000;
 const l=a("A","recruit",{roomId:r.id});check(l.invite.length===48);check(a("A","join",{invite:l.invite}).code==="self_invite");
 const b=a("B","join",{invite:l.invite});check(b.id===r.id&&b.opponentSchool==="가람초");check(a("A","resume").opponentSchool==="푸른초");
 const c=a("C","join",{invite:l.invite}),d=a("D","join",{invite:l.invite});check(c.id!==r.id&&c.status==="waiting");check(d.id===c.id&&d.status==="paired");
 const e=a("E","join",{invite:l.invite}),f=a("F","random");check(f.id===e.id&&f.id!==c.id);check(a("F","random").id===f.id);check(a("A","school",{schoolId:"2"}).code==="school_locked");
 check(a("G","cancel",{roomId:r.id}).code==="room_unavailable");check(a("A","cancel",{roomId:r.id}).status==="cancelled");check(a("G","join",{invite:l.invite}).status==="waiting");
 const h=a("H","friend");check(a("I","join",{invite:h.invite}).id===h.id);check(a("J","join",{invite:h.invite}).code==="invite_unavailable");t+=600000;check(a("J","join",{invite:l.invite}).code==="invite_unavailable");check(a("G","resume").room===null);return n;
}
console.log('PASS '+test(queueModel)+' new assertions');
