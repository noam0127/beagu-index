// DEV-WC-01: offline catalog snapshot audit; no school classification or public release.
export function parseCsv(input){
 if(typeof input!=="string"||!input.trim())throw Error("empty CSV");
 const s=input.replace(/^\uFEFF/,"");const rows=[];let row=[],field="",state=0;
 const pushField=()=>{row.push(field);field="";state=0};
 const pushRow=()=>{pushField();rows.push(row);row=[]};
 for(let i=0;i<s.length;i++){
  const c=s[i];
  if(state===2){if(c==='"'){if(s[i+1]==='"'){field+='"';i++}else state=3;}else field+=c;continue;}
  if(c===","){pushField();continue}
  if(c==="\r"||c==="\n"){if(c==="\r"&&s[i+1]==="\n")i++;pushRow();continue}
  if(state===3)throw Error("unexpected char after quote");
  if(c==='"'){if(state!==0||field!=="")throw Error("unexpected quote");state=2;continue;}
  state=1;field+=c;
 }
 if(state===2)throw Error("unterminated quoted field");
 if(row.length||field!==""||state!==0)pushRow();
 if(rows.length===0)throw Error("missing header");
 const headers=rows.shift().map(x=>x.trim());
 if(headers.some(x=>!x)||new Set(headers).size!==headers.length)throw Error("invalid header");
 if(rows.some(x=>x.length!==headers.length))throw Error("row width mismatch");
 return {headers,rows};
}

export function inspectCatalog(csv,options){
 const {sourceId,expectedRows,groups}=options??{};
 if(!["15062804","15121937"].includes(sourceId))throw Error("unsupported source");
 if(expectedRows!==null&&(!Number.isSafeInteger(expectedRows)||expectedRows<0))throw Error("invalid expectedRows");
 const {headers,rows}=parseCsv(csv),col=(name)=>{const i=headers.indexOf(name);if(i<0)throw Error("missing column "+name);return i};
 const k=col("목록키"),n=col("목록명"),o=col(sourceId==="15062804"?"제공기관":"제공기관명"),c=col("제공기관코드"),t=col("목록유형");
 const lookup=new Map(), counts={};for(const g of groups){if(typeof g.id!=="string"||!g.id||Object.hasOwn(counts,g.id))throw Error("duplicate group");counts[g.id]=0;for(const name of g.names){if(typeof name!=="string"||!name.trim()||lookup.has(name.trim()))throw Error("duplicate or empty alias");lookup.set(name.trim(),g.id);}}
 const seen=new Set(), selected=[], other=new Map(), duplicateKeys=[], incompleteRows=[];
 for(let i=0;i<rows.length;i++){
  const r=rows[i],id=r[k].trim(),title=r[n].trim(),provider=r[o].trim(),code=r[c].trim(),type=r[t].trim();
  if(!id||!title||!provider||!code||!type){incompleteRows.push(i+2);continue;}
  const key=JSON.stringify([id,type]);if(seen.has(key)){duplicateKeys.push(key);continue;}seen.add(key);
  const group=lookup.get(provider);
  if(group){counts[group]++;selected.push({id,title,provider,providerCode:code,type,group,stage:"metadata_only"});}
  else other.set(provider,(other.get(provider)||0)+1);
 }
 const countMatched=expectedRows===null?null:rows.length===expectedRows;
 return {sourceId,reportedExpectedRows:expectedRows,observedRows:rows.length,countMatched,uniqueRows:seen.size,duplicateKeys,incompleteRows,
 snapshotRowAuditPassed:countMatched===true&&duplicateKeys.length===0&&incompleteRows.length===0,
 scopeComplete:false,reason:"기관 범위·스냅샷 출처/무결성·개별 원자료 접근/검증/반영은 별도 검증",
 selectedCount:selected.length,counts,selected,unmappedProviders:[...other.entries()].map(([provider,count])=>({provider,count})).sort((a,b)=>b.count-a.count||a.provider.localeCompare(b.provider,"ko"))};
}

export function validateSeed(seed){
 if(seed.complete!==false)throw Error("seed cannot be complete");
 const ids=new Set();
 for(const e of seed.entries){
  if(ids.has(e.id)||!/^\d+$/.test(e.id)||e.stage!=="metadata_only"||e.rawAcquired!==false||e.verified!==false||e.applied!==false)throw Error("invalid seed state");
  if(!e.url.startsWith("https://www.data.go.kr/data/"+e.id+"/"))throw Error("invalid source URL");
  ids.add(e.id);
 }
 return {metadataConfirmed:ids.size,rawAcquired:0,verified:0,applied:0,coverage:null};
}
