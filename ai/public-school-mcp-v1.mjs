// v1.14.00 candidate: local legacy MCP adapter (2025-11-25), public directory only.
// No network listener, DB, user credentials, external AI or write tools.
const VERSION='2025-11-25';
const TOOL={name:'search_public_schools',description:'공개 학교명·지역·교육지원청·설립유형 검색. 설문 자료와 교직문화 평가, 추천은 제공하지 않습니다.',inputSchema:{type:'object',properties:{query:{type:'string',minLength:1,maxLength:120},limit:{type:'integer',minimum:1,maximum:20,default:10}},required:['query'],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const only=(x,keys)=>object(x)&&Object.keys(x).every(k=>keys.includes(k));
export function createMcpHandler(search){
 let state='new';
 return function handle(m){
  const id=object(m)&&Object.hasOwn(m,'id')&&(typeof m.id==='string'||Number.isSafeInteger(m.id))?m.id:null;
  const reply=result=>({jsonrpc:'2.0',id,result});
  const error=(code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
  if(!only(m,['jsonrpc','id','method','params'])||m.jsonrpc!=='2.0'||typeof m.method!=='string'||(Object.hasOwn(m,'id')&&id===null))return error(-32600,'Invalid Request');
  if(!Object.hasOwn(m,'id')){
   if(m.method==='notifications/initialized'&&state==='negotiated'&&(m.params===undefined||only(m.params,[])))state='ready';
   return null;
  }
  if(m.method==='initialize'){
   if(state!=='new'||!only(m.params,['protocolVersion','capabilities','clientInfo','_meta'])||typeof m.params.protocolVersion!=='string'||!object(m.params.capabilities)||!object(m.params.clientInfo)||typeof m.params.clientInfo.name!=='string'||typeof m.params.clientInfo.version!=='string')return error(-32602,'Invalid initialization');
   state='negotiated';return reply({protocolVersion:VERSION,capabilities:{tools:{listChanged:false}},serverInfo:{name:'beagu-public-school-directory',version:'1.14.0-candidate'},instructions:'Public directory only; no survey or personal data. No recommendations.'});
  }
  if(m.method==='ping'&&(m.params===undefined||only(m.params,[])))return reply({});
  if(state!=='ready')return error(-32000,'Not initialized');
  if(m.method==='tools/list'){
   if(m.params!==undefined&&!only(m.params,[]))return error(-32602,'Invalid parameters');
   return reply({tools:[TOOL]});
  }
  if(m.method!=='tools/call')return error(-32601,'Method not found');
  if(!only(m.params,['name','arguments'])||m.params.name!==TOOL.name)return error(-32602,'Unknown tool or parameters');
  const a=m.params.arguments;
  if(!only(a,['query','limit'])||typeof a.query!=='string'||a.query.length<1||a.query.length>120||(a.limit!==undefined&&(!Number.isInteger(a.limit)||a.limit<1||a.limit>20)))return error(-32602,'Invalid tool arguments');
  try{
   const out=search({query:a.query,limit:a.limit??10,scope:'public'});
   if(out.status!==200)return reply({isError:true,content:[{type:'text',text:'공개 학교명부 검색 범위 또는 입력 조건을 확인해 주세요.'}]});
   const b=out.body;
   if(b.scope!=='public'||b.survey_data_included!==false||!Array.isArray(b.results)||b.results.length>20)throw Error();
   // Explicit output projection; do not pass through arbitrary backend fields.
   const results=b.results.map(({id,name,region,office,type})=>({id,name,region,office,type}));
   return reply({content:[{type:'text',text:JSON.stringify({scope:'public',source:'public.schools',source_generated_at:b.source_generated_at,match_count:b.match_count,results,survey_data_included:false,notice:'공개 학교명부이며 교직문화 평가 또는 추천 자료가 아닙니다.'})}]});
  }catch{return reply({isError:true,content:[{type:'text',text:'공개 학교명부를 조회할 수 없습니다.'}]});}
 };
}
