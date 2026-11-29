// Fixed-origin read-only Google Sheets import. Called only after owner MFA.
// No Google credentials, raw cell values, or source URL are logged or returned.
import {parseEditedSheetUrl} from './edited-snapshot-v1.mjs';
const TOKEN='https://oauth2.googleapis.com/token';
const SCOPE='https://www.googleapis.com/auth/spreadsheets.readonly';
const encode=v=>new TextEncoder().encode(v);
const b64=v=>{let s='';for(const x of v)s+=String.fromCharCode(x);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
async function boundedJson(response,max){
 if(!response.ok)throw Error(response.status===401||response.status===403?'GOOGLE_READ_PERMISSION':'GOOGLE_READ_FAILED');
 if(Number(response.headers.get('content-length')||0)>max||!response.body)throw Error('GOOGLE_RESPONSE_LIMIT');
 const reader=response.body.getReader(),decoder=new TextDecoder();let total=0,body='';
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>max)throw Error('GOOGLE_RESPONSE_LIMIT');body+=decoder.decode(value,{stream:true});}return JSON.parse(body+decoder.decode());}
 finally{await reader.cancel().catch(()=>{});}
}
export async function serviceAccountToken(raw,fetcher=fetch,now=Math.floor(Date.now()/1000)){
 if(typeof raw!=='string'||raw.length>20000||!raw)throw Error('GOOGLE_SERVICE_ACCOUNT_NOT_CONFIGURED');
 let config;try{config=JSON.parse(raw)}catch{throw Error('GOOGLE_SERVICE_ACCOUNT_INVALID')}
 if(config?.type!=='service_account'||typeof config.client_email!=='string'||!/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.gserviceaccount\.com$/.test(config.client_email)||typeof config.private_key!=='string')throw Error('GOOGLE_SERVICE_ACCOUNT_INVALID');
 const pem=/^-----BEGIN PRIVATE KEY-----\s*([A-Za-z0-9+/=\s]+)-----END PRIVATE KEY-----\s*$/.exec(config.private_key);
 if(!pem)throw Error('GOOGLE_SERVICE_ACCOUNT_INVALID');
 let key;try{key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem[1].replace(/\s/g,'')),x=>x.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);}catch{throw Error('GOOGLE_SERVICE_ACCOUNT_INVALID')}
 const body=b64(encode(JSON.stringify({alg:'RS256',typ:'JWT'})))+'.'+b64(encode(JSON.stringify({iss:config.client_email,scope:SCOPE,aud:TOKEN,iat:now,exp:now+600})));
 const assertion=body+'.'+b64(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,encode(body))));
 const result=await boundedJson(await fetcher(TOKEN,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})}),65536);
 if(typeof result.access_token!=='string'||!result.access_token||result.access_token.length>8192)throw Error('GOOGLE_AUTH_FAILED');
 return result.access_token;
}
const specs=[{name:'등록검증',width:79,maxRows:10001},{name:'등록정보',width:2,maxRows:100}];
export function decodeSnapshotGrid(payload){
 if(!Array.isArray(payload?.sheets)||payload.sheets.length!==2)throw Error('GOOGLE_TABS_INVALID');
 return specs.map(({name,width,maxRows})=>{
  const matches=payload.sheets.filter(s=>s.properties?.title===name);
  if(matches.length!==1)throw Error('GOOGLE_TABS_INVALID');
  const s=matches[0],p=s.properties;
  if(p.sheetType!=='GRID'||p.gridProperties?.columnCount!==width||!Number.isSafeInteger(p.gridProperties?.rowCount)||p.gridProperties.rowCount>maxRows||p.gridProperties.rowCount<2||!Array.isArray(s.data)||s.data.length!==1)throw Error('GOOGLE_GRID_INVALID');
  const grid=s.data[0];if((grid.startRow??0)!==0||(grid.startColumn??0)!==0||!Array.isArray(grid.rowData)||grid.rowData.length>maxRows)throw Error('GOOGLE_GRID_INVALID');
  const rows=grid.rowData.map(r=>{
   if(!r||!Array.isArray(r.values??[])||(r.values??[]).length>width)throw Error('GOOGLE_GRID_INVALID');
   return Array.from({length:width},(_,i)=>{
    const cell=r.values?.[i],v=cell?.userEnteredValue;
    if(!v||Object.keys(v).length===0)return null;
    if(Object.keys(v).length!==1||('formulaValue' in v))throw Error('GOOGLE_FORMULA_REJECTED');
    if(typeof v.stringValue==='string'&&v.stringValue.length<=40000)return v.stringValue;
    if(typeof v.numberValue==='number'&&Number.isFinite(v.numberValue))return v.numberValue;
    throw Error('GOOGLE_CELL_TYPE');
   });
  });
  while(rows.length&&rows.at(-1).every(v=>v===null||v===''))rows.pop();
  if(rows.some(r=>r.every(v=>v===null||v==='')))throw Error('GOOGLE_EMPTY_INTERIOR_ROW');
  return rows;
 });
}
export async function readEditedSnapshot(link,credentials,fetcher=fetch){
 const id=parseEditedSheetUrl(link),token=await serviceAccountToken(credentials,fetcher);
 const url=new URL('https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(id));
 url.searchParams.append('ranges',"'등록검증'");
 url.searchParams.append('ranges',"'등록정보'");
 url.searchParams.set('fields','spreadsheetId,sheets(properties(title,sheetType,gridProperties(rowCount,columnCount)),data(startRow,startColumn,rowData(values(userEnteredValue))) )'.replace(/ /g,''));
 const result=await boundedJson(await fetcher(url,{method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)}),32000000);
 if(result.spreadsheetId!==id)throw Error('GOOGLE_SHEET_ID_MISMATCH');
 const [matrix,metadata]=decodeSnapshotGrid(result);
 return {matrix,metadata};
}
