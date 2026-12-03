/* Read a selected native Google Sheet as displayed. Never store or forward Google tokens. */
(()=>{
"use strict";
const SCOPE="https://www.googleapis.com/auth/spreadsheets.readonly";
const validClientId=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,200}\.apps\.googleusercontent\.com$/.test(s);
function source(link){
 let u;try{u=new URL(String(link).trim());}catch{throw Error("Google 스프레드시트 링크를 입력하세요.");}
 const m=/^\/spreadsheets\/d\/([A-Za-z0-9_-]{20,160})(?:\/(?:edit|view|preview))?\/?$/.exec(u.pathname);
 if(u.origin!=="https://docs.google.com"||u.username||u.password||!m)throw Error("Google 스프레드시트 원본 링크만 사용할 수 있습니다.");
 const g=u.searchParams.get("gid"),h=new URLSearchParams(u.hash.slice(1)).get("gid");
 if(g!==null&&h!==null&&g!==h)throw Error("시트 링크가 올바르지 않습니다.");
 const gid=g??h;if(gid!==null&&(!/^\d{1,10}$/.test(gid)||Number(gid)>2147483647))throw Error("시트 번호가 올바르지 않습니다.");
 return {id:m[1],gid:gid===null?null:Number(gid)};
}
let loading;
function prepare(){
 if(window.google?.accounts?.oauth2?.initTokenClient)return Promise.resolve();
 if(loading)return loading;
 loading=new Promise((resolve,reject)=>{
  const s=document.createElement("script");s.src="https://accounts.google.com/gsi/client";s.async=true;s.referrerPolicy="no-referrer";
  s.onload=()=>window.google?.accounts?.oauth2?.initTokenClient?resolve():reject(Error("Google 인증을 불러오지 못했습니다."));
  s.onerror=()=>{loading=null;s.remove();reject(Error("Google 인증을 불러오지 못했습니다."));};document.head.append(s);
 });return loading;
}
function authorize(clientId){
 if(!validClientId(clientId)||!window.google?.accounts?.oauth2?.initTokenClient)return Promise.reject(Error("Google 웹 OAuth 클라이언트 ID와 인증 준비를 확인하세요."));
 return new Promise((resolve,reject)=>{
  const client=window.google.accounts.oauth2.initTokenClient({
   client_id:clientId,scope:SCOPE,include_granted_scopes:false,
   callback:r=>{if(r?.error||typeof r?.access_token!=="string"||!String(r.scope||"").split(/\s+/).includes(SCOPE))reject(Error("Google 스프레드시트 읽기 권한이 필요합니다."));else resolve(r.access_token);},
   error_callback:()=>reject(Error("Google 인증이 취소되었거나 팝업이 차단되었습니다."))
  });
  // Must be invoked directly from the administrator's click.
  client.requestAccessToken({prompt:""});
 });
}
async function get(url,token){
 const r=await fetch(url,{method:"GET",headers:{Authorization:"Bearer "+token},cache:"no-store",credentials:"omit",redirect:"error"});
 if(!r.ok)throw Error(r.status===401||r.status===403?"Google 계정의 읽기 권한 또는 Sheets API 설정을 확인하세요.":r.status===404?"스프레드시트 또는 시트를 찾을 수 없습니다.":"Google 스프레드시트 조회 실패: "+r.status);
 // Request compact JSON first; allow bounded grid overhead without changing the publish-body limit.
 const max=32000000;
 if(Number(r.headers.get("content-length")||0)>max)throw Error("편집본이 너무 큽니다.");
 const reader=r.body?.getReader();if(!reader)throw Error("Google 응답 없음");
 const d=new TextDecoder();let total=0,s="";
 while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw Error("편집본이 너무 큽니다.");}s+=d.decode(value,{stream:true});}
 return JSON.parse(s+d.decode());
}
async function read(ref,token,includeComparisons=false){
 const base=new URL("https://sheets.googleapis.com/v4/spreadsheets/"+encodeURIComponent(ref.id));
 const names=includeComparisons?["등록검증","등록정보","2026 전국평균","2026 지역평균"]:["등록검증","등록정보"];
 for(const name of names)base.searchParams.append("ranges","'"+name+"'");
 base.searchParams.set("prettyPrint","false");
 base.searchParams.set("fields","spreadsheetId,sheets(properties(title,sheetType,gridProperties(rowCount,columnCount)),data(startRow,startColumn,rowData(values(userEnteredValue))))");
 const payload=await get(base.toString(),token);
 if(payload.spreadsheetId!==ref.id||!Array.isArray(payload.sheets)||payload.sheets.length!==names.length)throw Error("등록 탭이 올바르지 않습니다.");
 return names.map((name,k)=>{
  const width=[79,2,16,16][k],maxRows=[10001,100,250,4250][k];
  const matches=payload.sheets.filter(s=>s.properties?.title===name),s=matches[0],p=s?.properties;
  if(matches.length!==1||p.sheetType!=="GRID"||p.gridProperties?.columnCount!==width||p.gridProperties?.rowCount>maxRows||s.data?.length!==1)throw Error("등록 탭 구조를 확인하세요.");
  const grid=s.data[0];if((grid.startRow??0)!==0||(grid.startColumn??0)!==0||!Array.isArray(grid.rowData)||grid.rowData.length>maxRows)throw Error("등록 탭 구조를 확인하세요.");
  const rows=grid.rowData.map(r=>{if(!Array.isArray(r.values??[])||(r.values??[]).length>width)throw Error("등록 셀 구조 오류");
   return Array.from({length:width},(_,i)=>{const v=r.values?.[i]?.userEnteredValue;
    if(!v||Object.keys(v).length===0)return null;
    if(Object.keys(v).length!==1||Object.hasOwn(v,"formulaValue"))throw Error("편집본에는 수식이 아닌 확정값만 사용하세요.");
    if(typeof v.stringValue==="string"&&v.stringValue.length<=40000)return v.stringValue;
    if(typeof v.numberValue==="number"&&Number.isFinite(v.numberValue))return v.numberValue;
    throw Error("등록 셀 형식 오류");
   });
  });
  while(rows.length&&rows.at(-1).every(v=>v===null||v===""))rows.pop();
  if(rows.length<2||rows.some(r=>r.every(v=>v===null||v==="")))throw Error("빈 등록 행이 있습니다.");
  return rows;
 });
}
window.BeaguEditedSheet={source,prepare,authorize,read,validClientId};
})();
