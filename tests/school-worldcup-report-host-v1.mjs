import {mountReportWorldCupHost} from "../js/school-worldcup-report-host-v1.mjs";

function runHostTests(){
 let n=0;const assert=(v,l)=>{if(!v)throw Error(l);n++};
 const root={hidden:false,replaceChildren(){}};
 const a="a".repeat(64),b="b".repeat(64);
 let ready=false,ctx={schoolId:"A123456",level:2,token:a},opts,visibleContext,mounts=0,destroys=0,fetches=0;
 const host=mountReportWorldCupHost(root,{readContext:()=>ctx,readReleaseReady:()=>ready,fetchImpl:()=>fetches++,
 makeTransport:o=>{opts=o;return {}},mountCTA:()=>{mounts++;return {setContext:c=>visibleContext=c,destroy:()=>destroys++}}});
 assert(root.hidden,"initial hidden");host.sync();assert(mounts===0&&fetches===0,"closed release makes no calls");
 ready=true;host.sync();assert(!root.hidden&&mounts===1,"approved host shown");assert(visibleContext.schoolId==="A123456"&&visibleContext.level===2,"context passed");
 assert(!("token" in visibleContext)&&opts.getSession().token===a,"token stays transport-only");
 host.sync();assert(mounts===1,"same school/session stable");
 const stale=opts;
 ctx={...ctx,schoolId:"B123456"};assert(opts.getSession()===null,"old session fails before render");
 host.sync();assert(mounts===2&&destroys===1,"school change remounts");
 assert(stale.getSession()===null,"old adapter cannot use fresh context");stale.onAccessDenied();assert(!root.hidden,"stale denial cannot close current host");
 ctx={...ctx,token:b};assert(opts.getSession()===null,"token rotation invalidates");
 host.sync();assert(opts.getSession().token===b,"fresh token accepted");
 opts.onAccessDenied();assert(root.hidden&&opts.getSession()===null,"denial clears");
 host.sync();assert(visibleContext.level===1&&opts.getSession()===null,"denied token cannot resume");
 ctx={...ctx,token:a};host.sync();assert(visibleContext.level===2&&opts.getSession().token===a,"different verified token");
 ready=false;assert(opts.getSession()===null,"gate withdrawal prevents request");host.sync();assert(root.hidden,"gate withdrawal clears");
 ready=true;ctx={...ctx,hidden:true};host.sync();assert(root.hidden,"hidden page closed");
 ctx={...ctx,hidden:false,demo:true};host.sync();assert(root.hidden,"demo closed");
 ctx={...ctx,demo:false,schoolId:"bad"};host.sync();assert(root.hidden,"invalid school closed");
 ctx={...ctx,schoolId:1234567};host.sync();assert(root.hidden,"non-string school id closed");
 ctx={...ctx,schoolId:"C123456",level:0};host.sync();assert(!root.hidden&&visibleContext.level===0&&opts.getSession()===null,"locked school CTA no session");
 host.clear();assert(root.hidden,"explicit lifecycle clear");host.sync();assert(!root.hidden,"subsequent verified sync");
 host.destroy();host.sync();assert(root.hidden&&opts.getSession()===null,"destroy terminal");assert(fetches===0,"host does not make requests itself");
 return n;
}

console.log("Report World Cup host: "+runHostTests()+" assertions passed");
