import {makeLobbyRoute,makeBrowserLobby} from './gateway-http.mjs';
import {makeSheetGateway} from '../r24/gateway.mjs';
async function verify({makeLobbyRoute,makeBrowserLobby,makeGateway}){
 let n=0;const check=v=>{if(!v)throw Error("R27 assertion "+(n+1));n++;};
 let calls=[],clears=0,seq=0,config={enabled:true,origin:"https://baeguindex.com",endpoint:"https://script.google.com/macros/s/fixture123456/exec",secret:"s".repeat(32),resolveSchool:async id=>({eligible:true,school_id:id,school_name:"정식학교"}),makeGateway,randomHex:n=>(++seq).toString(16).padStart(n*2,"0"),sign:async(secret,payload)=>{check(secret.length===32&&!payload.includes(secret));return "a".repeat(64);},fetcher:async(url,opt)=>{calls.push({url,opt});if(opt.method==="POST")return {status:302,ok:false,headers:{get:()=> "https://script.googleusercontent.com/macros/echo?fixture=1"}};return {status:200,ok:true,data:{ok:true,schoolName:"정식학교"}};},makeTimeout:()=>({signal:{},clear:()=>clears++}),readJson:async x=>x.data};
 const token="a".repeat(64),req={method:"POST",headers:{get:()=>config.origin},data:{action:"school",body:{schoolId:"A123456",schoolName:"임의"},token}};
 check((await makeLobbyRoute({...config,enabled:false})(req)).code==="unavailable"&&calls.length===0);
 check((await makeLobbyRoute({...config,endpoint:"https://bad.example/exec"})(req)).code==="unavailable"&&calls.length===0);
 check((await makeLobbyRoute(config)({...req,headers:{get:()=> "https://bad.example"}})).code==="request_denied"&&calls.length===0);
 check((await makeLobbyRoute(config)(req)).schoolName==="정식학교");check(calls.length===2&&clears===1);
 const packet=JSON.parse(JSON.parse(calls[0].opt.body).payload);check(packet.body.schoolName==="정식학교"&&packet.body.schoolId==="A123456");
 check(calls[0].opt.redirect==="manual"&&calls[1].opt.method==="GET"&&!calls[1].opt.body&&!calls[1].opt.headers);
 calls=[];const badRedirect=async(url,opt)=>{calls.push(url);return {status:302,ok:false,headers:{get:()=>"https://evil.example/secret"}};};
 check((await makeLobbyRoute({...config,fetcher:badRedirect})(req)).code==="unavailable"&&calls.length===1);
 const browserEndpoint="https://fixture.supabase.co/functions/v1/arcade-leaderboard?duel_lobby=1";
 let sent;const browser=makeBrowserLobby({endpoint:browserEndpoint,fetcher:async(url,opt)=>{sent={url,opt};return {ok:true,status:200,data:{ok:true,room:null}};},makeTimeout:config.makeTimeout,readJson:config.readJson});
 check((await browser("resume",{},token)).ok);check(sent.url===browserEndpoint&&JSON.parse(sent.opt.body).token===token&&sent.opt.redirect==="error"&&!sent.opt.headers.Authorization);
 check((await makeBrowserLobby({endpoint:browserEndpoint,fetcher:async()=>({ok:false,status:429}),makeTimeout:config.makeTimeout,readJson:config.readJson})("resume")).code==="rate_limited");
 check((await makeBrowserLobby({endpoint:browserEndpoint,fetcher:async()=>{throw Error("network")},makeTimeout:config.makeTimeout,readJson:config.readJson})("resume")).code==="unavailable");
 let denied=false;try{makeBrowserLobby({endpoint:"https://script.google.com/macros/s/foo/exec"});}catch{denied=true;}check(denied);return n;
}
console.log('R27',await verify({makeLobbyRoute,makeBrowserLobby,makeGateway:makeSheetGateway}));
