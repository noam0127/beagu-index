// Read-only public HTTP contract; no database, authentication or external calls.
export function createHttpHandler(search){
 return function handle({method,url,headers={}}){
  const result=(status,body)=>({status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff",...(status===405?{"allow":"GET"}:{})},body});
  if(method!=="GET")return result(405,{error:"READ_ONLY"});
  if(typeof url!=="string"||url.length>2048||!url.startsWith("/")||url.startsWith("//")||url.includes("#"))return result(400,{error:"INVALID_URL"});
  if(Object.keys(headers).some(k=>["authorization","x-beagu-session","cookie","apikey","x-api-key"].includes(k.toLowerCase())))return result(403,{error:"CREDENTIALS_NOT_ACCEPTED"});
  const [path,...rest]=url.split("?");if(path!=="/api/v1/schools/search")return result(404,{error:"NOT_FOUND"});
  const params=new Map();const decode=s=>decodeURIComponent(s.replace(/\+/g," "));
  try{if(rest.length)for(const pair of rest.join("?").split("&")){const index=pair.indexOf("=");if(index<0)return result(400,{error:"INVALID_PARAMETERS"});const key=decode(pair.slice(0,index));if(!["q","limit","scope"].includes(key)||params.has(key))return result(400,{error:"INVALID_PARAMETERS"});params.set(key,decode(pair.slice(index+1)));}}catch{return result(400,{error:"INVALID_PARAMETERS"})}
  const raw=params.get("limit");
  if(raw!==undefined&&!/^(?:[1-9]|1[0-9]|20)$/.test(raw))return result(400,{error:"INVALID_LIMIT"});
  try{const out=search({query:params.get("q"),limit:raw===undefined?10:Number(raw),scope:params.get("scope")??"public"});return result(out.status,out.body)}catch{return result(503,{error:"DIRECTORY_UNAVAILABLE"})}
 };
}
