import {makePeerBenchmarks} from '../scripts/build-institution-reports.mjs';
// #592: targeted synthetic regressions; no private inputs, no live calls.
const school=(i,office="A",type="공립")=>({id:String(i),region:"강원",office,type,students:100,teachers:10,years:[2023,2024,2025]});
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


// Public annual record and approval must agree before constructing any overlapping peer report.
const copy=()=>JSON.parse(JSON.stringify(pct));
let bad=copy();bad.rows[0].school_id="unknown";
check(throws(()=>makePeerBenchmarks(records,bad),"PEER_PUBLIC_PERCENTILES_INVALID"),"unknown percentile code");
bad=copy();bad.rows[0].percentiles.push(1);
check(throws(()=>makePeerBenchmarks(records,bad),"PEER_PUBLIC_PERCENTILES_INVALID"),"extra year");
bad=copy();bad.rows[0].statuses.pop();
check(throws(()=>makePeerBenchmarks(records,bad),"PEER_PUBLIC_PERCENTILES_INVALID"),"missing status");
bad=copy();bad.rows[0].percentiles[0]=null;
check(throws(()=>makePeerBenchmarks(records,bad),"PEER_PUBLIC_PERCENTILES_INVALID"),"approved null");
bad=copy();bad.rows[0].percentiles[0]=101;
check(throws(()=>makePeerBenchmarks(records,bad),"PEER_PUBLIC_PERCENTILES_INVALID"),"approved out of range");
check(throws(()=>makePeerBenchmarks(records.map((s,i)=>i===0?{...s,years:[2024,2025]}:s),pct),"PEER_PUBLIC_YEAR_RECORD_MISMATCH"),"approved value absent public year");
const pending=copy();pending.rows[0].statuses[0]="REVIEW_PENDING";pending.rows[0].percentiles[0]=0;
const changed=copy();changed.rows[0].statuses[0]="REVIEW_PENDING";changed.rows[0].percentiles[0]=100;
const a=makePeerBenchmarks(records,pending),z=makePeerBenchmarks(records,changed);
check(records.every(s=>JSON.stringify(a.school(s))===JSON.stringify(z.school(s))),"pending mutation cannot affect any school");
check([...offices.values()].every(g=>JSON.stringify(a.office("강원",g[0].office,g,offices))===JSON.stringify(z.office("강원",g[0].office,g,offices))),"pending mutation cannot affect any office");
check(JSON.stringify(a.approvedYears(records[0]))===JSON.stringify([2024,2025]),"pending not an approved year");

console.log(`peer identity: ${checks} checks passed`);
