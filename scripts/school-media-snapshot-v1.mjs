// DEV #771. Offline pure aggregation; no fetch, write, publication, or real data.
// Inputs must come from separately reviewed licensed records. No automatic inference of identity or rights.
export function schoolMediaSnapshot({directory,sources=[],articles=[],links=[],coverage=[],asOf}) {
  const okId=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,120}$/.test(v);
  const schoolId=v=>typeof v==="string"&&/^[A-Z0-9]{7}$/.test(v);
  const nonempty=v=>typeof v==="string"&&v.trim().length>0;
  const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
  const host=v=>typeof v==="string"&&/^[a-z0-9]+(?:[.-][a-z0-9]+)+$/.test(v);
  const urlHost=v=>{if(typeof v!=="string"||/[\x00-\x20\x7f\\#]/.test(v))return null;const m=/^https:\/\/([a-z0-9]+(?:[.-][a-z0-9]+)+)(?:\/[^\s]*)?$/.exec(v);return m?m[1]:null;};
  const categories=new Set(["education","facilities","culture","safety","achievement","policy","community","other"]);
  if(!date(asOf))throw Error("INVALID_AS_OF");
  if(directory?.schema_version!==2||!Array.isArray(directory.rows)||directory.count!==directory.rows.length)throw Error("INVALID_DIRECTORY");
  const schools=new Map();
  for(const row of directory.rows){
    if(!Array.isArray(row)||!schoolId(row[0])||!nonempty(row[1])||!nonempty(row[2])||schools.has(row[0]))throw Error("INVALID_DIRECTORY_ROW");
    schools.set(row[0],{name:row[1],region:row[2]});
  }
  const sourceMap=new Map(), articleMap=new Map(), urlOwners=new Map(), coverageMap=new Map(), schoolLinks=new Map();
  const rejected={source:0,article:0,link:0,coverage:0};
  const seenCoverage=new Set();
  for(const s of sources){
    if(!okId(s?.source_id)||sourceMap.has(s.source_id))throw Error("INVALID_OR_DUPLICATE_SOURCE");
    const eligible=s.status==="approved"&&s.rights?.persist===true&&s.rights?.aggregate===true&&s.rights?.displayMetadata===true&&nonempty(s.rights?.evidence)&&date(s.rights?.verified_on)&&s.rights.verified_on<=asOf&&date(s.rights?.valid_through)&&s.rights.valid_through>=asOf&&okId(s.outlet_id)&&nonempty(s.outlet)&&Array.isArray(s.hosts)&&s.hosts.length>0&&s.hosts.every(host);
    sourceMap.set(s.source_id,eligible?s:null);
    if(!eligible)rejected.source++;
  }
  for(const a of articles){
    if(!okId(a?.article_id)||articleMap.has(a.article_id))throw Error("INVALID_OR_DUPLICATE_ARTICLE");
    const s=sourceMap.get(a.source_id);
    const h=urlHost(a.canonical_url);
    const eligible=s&&h&&s.hosts.includes(h)&&a.status==="active"&&a.editorial_kind==="independent"&&a.synthetic===false&&a.public_review==="approved"&&date(a.published_on)&&a.published_on<=asOf&&date(a.verified_on)&&a.verified_on>=a.published_on&&a.verified_on<=asOf&&nonempty(a.title)&&a.title.length<=300&&categories.has(a.category);
    if(!eligible){articleMap.set(a.article_id,null);rejected.article++;continue;}
    if(urlOwners.has(a.canonical_url))throw Error("DUPLICATE_CANONICAL_URL");
    urlOwners.set(a.canonical_url,a.article_id);
    articleMap.set(a.article_id,{article_id:a.article_id,source_id:a.source_id,outlet_id:s.outlet_id,outlet:s.outlet,canonical_url:a.canonical_url,published_on:a.published_on,title:a.title.trim(),category:a.category,story_id:okId(a.story_id)?a.story_id:null,summary:s.rights.displaySummary===true&&a.summary_review==="approved"&&nonempty(a.summary)&&a.summary.length<=400?a.summary.trim():null});
  }
  for(const l of links){
    const school=schools.get(l?.school_code),a=articleMap.get(l?.article_id);
    if(!school||!a||l.status!=="verified"||l.major_subject!==true||l.school_name!==school.name||l.region!==school.region||!nonempty(l.match_evidence)||!["address","official_school_identifier","official_school_confirmation","historical_identity_verified"].includes(l.match_method)){rejected.link++;continue;}
    if(!schoolLinks.has(l.school_code))schoolLinks.set(l.school_code,new Map());
    schoolLinks.get(l.school_code).set(a.article_id,a);
  }
  for(const c of coverage){
    if(!schools.has(c?.school_code)||seenCoverage.has(c.school_code))throw Error("INVALID_OR_DUPLICATE_COVERAGE");
    seenCoverage.add(c.school_code);
    const eligible=["partial","checked"].includes(c.state)&&date(c.start)&&date(c.end)&&date(c.checked_on)&&c.start<=c.end&&c.end<=c.checked_on&&c.checked_on<=asOf&&Array.isArray(c.source_ids)&&c.source_ids.length>0&&c.source_ids.every(id=>!!sourceMap.get(id))&&nonempty(c.audit_evidence);
    if(eligible)coverageMap.set(c.school_code,{state:c.state,start:c.start,end:c.end,checked_on:c.checked_on,source_ids:[...new Set(c.source_ids)].sort()});
    else rejected.coverage++;
  }
  const summaries=Object.create(null),details=Object.create(null);
  for(const id of [...schools.keys()].sort()){
    const found=[...(schoolLinks.get(id)?.values()||[])].sort((a,b)=>b.published_on.localeCompare(a.published_on)||a.article_id.localeCompare(b.article_id));
    const c=coverageMap.get(id);
    const count=(found.length>0||c?.state==="checked")?found.length:null;
    const years=Object.create(null);
    for(const a of found){const y=a.published_on.slice(0,4);years[y]=(years[y]||0)+1;}
    summaries[id]={coverage_state:c?.state||(found.length?"partial":"unsearched"),coverage:c||null,verified_article_count:count,distinct_story_count:count===null||found.some(a=>!a.story_id)?null:new Set(found.map(a=>a.story_id)).size,verified_outlet_count:count===null?null:new Set(found.map(a=>a.outlet_id)).size,year_counts:years,latest_published_date:found[0]?.published_on||null};
    if(found.length)details[id]=found.map(({story_id,...a})=>a);
  }
  return {schema_version:1,as_of:asOf,school_count:schools.size,summaries,details,rejected};
}
