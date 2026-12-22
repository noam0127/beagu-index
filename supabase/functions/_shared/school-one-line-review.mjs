// Server-only adapter; session must come from existing check(req), never from body.
export async function handleSchoolOneLineBatch({session,schoolIds,enabled,loadRows}){
  const level=Number(session?.access_level);
  if(!session||!Number.isInteger(level)||level<1)return {status:401,body:{error:"AUTH_REQUIRED"}};
  if(level<2)return {status:403,body:{error:"ACCESS_DENIED"}};
  if(enabled!==true)return {status:503,body:{error:"REVIEW_UNAVAILABLE"}};
  if(!Array.isArray(schoolIds)||schoolIds.length<1||schoolIds.length>20||
     schoolIds.some(id=>typeof id!=="string"||!/^[A-Z0-9]{7}$/.test(id))||
     new Set(schoolIds).size!==schoolIds.length)return {status:400,body:{error:"INVALID_SCHOOLS"}};
  try{
    const rows=await loadRows(schoolIds);
    if(!Array.isArray(rows))throw Error("INVALID_ROWS");
    const reviews=Object.create(null),seen=new Set(),wanted=new Set(schoolIds);
    for(const row of rows){
      if(!row||!wanted.has(row.school_id)||seen.has(row.school_id)||
        row.status!=="approved"||typeof row.text!=="string"||
        [...row.text].length<12||[...row.text].length>80||/[\r\n<>]|https?:\/\//i.test(row.text)||
        !Number.isFinite(Date.parse(row.valid_until))||Date.parse(row.valid_until)<=Date.now())
        throw Error("INVALID_RELEASE_ROW");
      seen.add(row.school_id);reviews[row.school_id]={status:"approved",text:row.text};
    }
    return {status:200,body:{level,reviews}};
  }catch(_){return {status:503,body:{error:"REVIEW_UNAVAILABLE"}};}
}
