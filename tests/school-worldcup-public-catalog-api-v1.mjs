import {collectCatalog,requestParams,checkedOptions} from "../lib/school-worldcup-public-catalog-api-v1.mjs";
async function testCases(collectCatalog,requestParams,checkedOptions){
  let n=0; const ok=(v,m)=>{if(!v)throw Error(m);n++};
  async function reject(fn,m){let rejected=false;try{await fn()}catch{rejected=true}ok(rejected,m)}
  const mk=(id,org="1342000",deleted="N")=>({id,title:"dataset "+id,org_nm:"교육부",org_cd:org,list_type:"DATA",is_deleted:deleted,page_url:"https://www.data.go.kr/data/15000000/fileData.do"});
  const payload=(page,data,total=3,perPage=2)=>({page,perPage,totalCount:total,currentCount:data.length,data});
  const a=payload(1,[mk("01"),mk(2)]),b=payload(2,[mk("03","1342000","Y")]);
  const opts={perPage:2,maxPages:3,orgCode:"1342000"};
  const scanned=[];const r=await collectCatalog(async(p,q)=>{ok(q["cond[org_cd::EQ]"]==="1342000","exact filter");return p===1?a:b},opts,async(p)=>{scanned.push(p)});
  ok(r.totalCount===3,"total");ok(r.pageCount===2,"page count");ok(r.rows[0].id==="01","leading zero");ok(r.rows[2].deleted,"deletion preserved");ok(r.rows.every(x=>x.stage==="metadata_only"),"metadata only");ok(r.scopeComplete===false,"not full coverage");ok(r.rawDatasetAcquired===0,"no raw claim");ok(scanned.join(",")==="1,2","ordered checkpoint");ok(r.snapshotRowAuditPassed,"row audit");
  const z=await collectCatalog(async()=>payload(1,[],0),opts);ok(z.totalCount===0&&z.pageCount===1,"empty authoritative result");
  await reject(()=>collectCatalog(async()=>a,{...opts,maxPages:1}),"page budget");
  await reject(()=>collectCatalog(async(p)=>p===1?a:payload(2,[mk(3)],4),opts),"changed total");
  await reject(()=>collectCatalog(async(p)=>p===1?a:payload(2,[mk("01")]),opts),"duplicate");
  await reject(()=>collectCatalog(async(p)=>p===1?a:payload(2,[mk(3,"999")]),opts),"wrong provider");
  await reject(()=>collectCatalog(async(p)=>p===1?a:payload(2,[]),opts),"missing row");
  await reject(()=>collectCatalog(async(p)=>p===1?a:payload(1,[mk(3)]),opts),"wrong page");
  await reject(()=>collectCatalog(async(p)=>p===1?a:{...b,currentCount:2},opts),"wrong currentCount");
  await reject(()=>collectCatalog(async()=>({error:"unauthorized"}),opts),"error payload");
  await reject(()=>collectCatalog(async()=>payload(1,[mk(1,"1342000","?")],1),opts),"unknown deletion");
  await reject(()=>collectCatalog(async()=>payload(1,[{...mk(1),title:""}],1),opts),"missing title");
  await reject(()=>collectCatalog(async()=>payload(1,[mk(null)],1),opts),"invalid id");
  await reject(()=>collectCatalog(async()=>a,opts,async()=>{throw Error("disk failure")}),"checkpoint failure");
  await reject(()=>Promise.resolve(requestParams(0,opts)),"invalid page");
  await reject(()=>Promise.resolve(checkedOptions({...opts,orgCode:"a&b"})),"invalid code");
  ok(!Object.hasOwn(requestParams(1,{perPage:2,maxPages:3}),"cond[org_cd::EQ]"),"unfiltered explicit");
  ok(!Object.keys(requestParams(1,opts)).some(k=>/key/i.test(k)),"key omitted");
  return n;
}
console.log("PASS",await testCases(collectCatalog,requestParams,checkedOptions));
