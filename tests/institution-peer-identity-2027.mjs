import {makePeerBenchmarks} from '../scripts/build-institution-reports.mjs';
// #592: targeted synthetic regressions; no private inputs, no live calls.
const school=(i,office="A",type="공립")=>({id:String(i),region:"강원",office,type,students:100,teachers:10,years:[2025]});
const records=Array.from({length:12},(_,i)=>school(i));
const pct={publication_status:"LV0_EXISTING_PUBLIC_SCOPE",years:[2023,2024,2025],rows:records.map(s=>({school_id:s.id,percentiles:[50,50,50],statuses:Array(3).fill("EXISTING_PUBLIC_VALUE_PRESERVED")}))};
const bench=makePeerBenchmarks(records,pct);
let checks=0;
const check=(condition,message)=>{checks++;if(!condition)throw Error(message)};
const throws=(fn,expected)=>{try{fn();return false}catch(e){return e.message===expected}};
check(bench.school(records[0]).kind==="group-comparison","valid peers");
check(bench.school({...records[0],type:null}).kind==="unavailable","unknown type");
check(bench.school({...records[0],teachers:10.5}).kind==="unavailable","invalid staff");
check(throws(()=>makePeerBenchmarks([...records,records[0]],pct),"PEER_DUPLICATE_OR_INVALID_SCHOOL"),"duplicate school");
const offices=new Map(Array.from({length:6},(_,i)=>[String(i),[school(i*2,"O"+i),school(i*2+1,"O"+i)]]));
const target=offices.get("0");
const normal=bench.office("강원","O0",target,offices);
check(normal.kind==="group-comparison","five independent offices");
check(JSON.stringify(normal)===JSON.stringify(bench.office("강원","O0",[...target],offices)),"cloned target excluded");
check(throws(()=>bench.office("강원","O0",target,new Map([...offices,["alias",[...target]]])),"PEER_OFFICE_GROUP_INVALID"),"duplicate office");
check(throws(()=>bench.office("강원","O0",target,new Map([...offices,["other",target.map(s=>({...s,office:"OTHER"}))]])),"PEER_OFFICE_SCHOOL_DUPLICATE"),"cross-office duplicate school");
check(throws(()=>bench.office("강원","wrong",target,offices),"PEER_OFFICE_TARGET_INVALID"),"target identity mismatch");
const fewer=new Map([...offices].slice(0,5));
check(bench.office("강원","O0",[...target],fewer).kind==="insufficient","four other offices not five");

console.log(`peer identity: ${checks} checks passed`);
