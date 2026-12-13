// Offline-verified collector for public data catalog list endpoint, not school data.
// Official: https://www.data.go.kr/data/15077093/openapi.do
export function checkedOptions({perPage=100,maxPages=100,orgCode=null}={}){
  if(!Number.isSafeInteger(perPage)||perPage<1||perPage>1000)throw Error("invalid perPage");
  if(!Number.isSafeInteger(maxPages)||maxPages<1||maxPages>10000)throw Error("invalid maxPages");
  if(orgCode!==null&&(typeof orgCode!=="string"||! /^[A-Za-z0-9]{1,20}$/.test(orgCode)))throw Error("invalid orgCode");
  return {perPage,maxPages,orgCode};
}
export function requestParams(page,options){
  const o=checkedOptions(options);
  if(!Number.isSafeInteger(page)||page<1||page>o.maxPages)throw Error("invalid page");
  const q={page:String(page),perPage:String(o.perPage),returnType:"JSON"};
  if(o.orgCode!==null)q["cond[org_cd::EQ]"]=o.orgCode;
  return q;
}
function integer(value,label){
  if(typeof value==="string"&&/^(0|[1-9]\d*)$/.test(value))value=Number(value);
  if(!Number.isSafeInteger(value)||value<0)throw Error("invalid "+label);
  return value;
}
function nonempty(v){return typeof v==="string"&&v.trim().length>0;}
function rowId(v){
  if(typeof v==="number"&&Number.isSafeInteger(v)&&v>0)return String(v);
  if(typeof v==="string"&&v.trim()===v&&v.length>0&&v.length<=255)return v;
  throw Error("invalid dataset id");
}
export async function collectCatalog(fetchPage,options,onPage=async()=>{}){
  const o=checkedOptions(options);
  const seen=new Set(), rows=[], pages=[];
  let total=null, expectedPages=null;
  for(let page=1;page<=o.maxPages;page++){
    const payload=await fetchPage(page,requestParams(page,o));
    if(!payload||!Array.isArray(payload.data))throw Error("missing data array");
    if(integer(payload.page,"page")!==page||integer(payload.perPage,"perPage")!==o.perPage)throw Error("page mismatch");
    const count=integer(payload.currentCount,"currentCount"),t=integer(payload.totalCount,"totalCount");
    if(total===null){
      total=t;expectedPages=Math.max(1,Math.ceil(total/o.perPage));
      if(expectedPages>o.maxPages)throw Error("page budget insufficient");
    }
    if(t!==total)throw Error("totalCount changed during scan");
    const expected=Math.min(o.perPage,Math.max(0,total-(page-1)*o.perPage));
    if(count!==payload.data.length||count!==expected)throw Error("page row count mismatch");
    for(const r of payload.data){
      if(!r||typeof r!=="object")throw Error("invalid row");
      const id=rowId(r.id);
      if(seen.has(id))throw Error("duplicate dataset id");
      if(!nonempty(r.title)||!nonempty(r.org_nm)||!nonempty(r.org_cd)||!nonempty(r.list_type))throw Error("incomplete dataset row");
      if(o.orgCode!==null&&r.org_cd!==o.orgCode)throw Error("provider code mismatch");
      if(!["Y","N"].includes(r.is_deleted))throw Error("unknown deletion status");
      seen.add(id);
      rows.push({id,title:r.title,provider:r.org_nm,providerCode:r.org_cd,listType:r.list_type,deleted:r.is_deleted==="Y",pageUrl:nonempty(r.page_url)?r.page_url:null,stage:"metadata_only"});
    }
    await onPage(page,payload);
    pages.push({page,currentCount:count});
    if(page===expectedPages)break;
  }
  if(total===null||pages.length!==expectedPages||seen.size!==total)throw Error("incomplete snapshot");
  return {sourceId:"15077093",scope:o.orgCode===null?"unfiltered_catalog":"single_provider_code",orgCode:o.orgCode,totalCount:total,pageCount:pages.length,rows,pages,snapshotRowAuditPassed:true,scopeComplete:false,rawDatasetAcquired:0,verifiedDatasets:0,appliedDatasets:0,note:"Stable page counts and unique IDs are not proof of a transactionally consistent snapshot or complete education coverage. Review provider aliases, deleted records, editions and file/API child lists separately."};
}
