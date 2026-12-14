// Candidate host: only a verified release gate may enable mounting; never expose session tokens to DOM.
import {mountSchoolWorldCupDetailCTA} from "./school-worldcup-detail-cta-v1.mjs";
import {createSchoolWorldCupTransport} from "./school-worldcup-transport-v1.mjs";

function mountReportWorldCupHost(root,{readContext,readReleaseReady,fetchImpl,mountCTA=mountSchoolWorldCupDetailCTA,makeTransport=createSchoolWorldCupTransport}={}){
  if(!root||typeof readContext!=="function"||typeof readReleaseReady!=="function"||typeof fetchImpl!=="function")throw Error("INVALID_REPORT_WORLDCUP_HOST");
  let mounted=null,active=null,epoch=0,deniedToken=null,disposed=false;
  function read(){
    try{
      if(disposed||readReleaseReady()!==true)return null;
      const c=readContext();
      if(!c||c.hidden||c.demo||typeof c.schoolId!=="string"||!/^[A-Z0-9]{7}$/.test(c.schoolId)||![0,1,2].includes(c.level))return null;
      const token=c.level===2&&typeof c.token==="string"&&/^[a-f0-9]{64}$/.test(c.token)&&c.token!==deniedToken?c.token:null;
      return {schoolId:c.schoolId,level:token?2:Math.min(c.level,1),token};
    }catch(_){return null}
  }
  function same(a,b){return !!a&&!!b&&a.schoolId===b.schoolId&&a.level===b.level&&a.token===b.token}
  function clear(){
    active=null;epoch++;
    if(mounted){mounted.destroy();mounted=null}
    root.replaceChildren();root.hidden=true;
  }
  function getSession(){
    const now=read();
    return same(active,now)&&active.level===2?{level:2,token:active.token,epoch:String(epoch)}:null;
  }
  function sync(){
    if(disposed)return;
    const next=read();
    if(!next){clear();return}
    if(same(active,next)&&mounted)return;
    clear();
    active=next;
    try{
      const mountEpoch=epoch;
      const transport=makeTransport({getSession:()=>epoch===mountEpoch?getSession():null,fetchImpl,onAccessDenied:()=>{
        if(epoch!==mountEpoch)return;
        const current=active;if(current?.token)deniedToken=current.token;clear();
      }});
      mounted=mountCTA(root,{transport});
      mounted.setContext({schoolId:next.schoolId,level:next.level,epoch:next.token?String(epoch):null,releaseReady:true});
      root.hidden=false;
    }catch(_){clear()}
  }
  function destroy(){if(disposed)return;disposed=true;clear();deniedToken=null}
  clear();
  return Object.freeze({sync,clear,destroy});
}

export {mountReportWorldCupHost};
