// Temporary v18 read probe. Called exclusively from the existing owner + active
// MFA manual status check with no active job. Never returns GitHub response data.
import {createDispatchDiagnostic} from './pages-general-dispatch-diagnostic-candidate.mjs';
export async function readHostedAccess(token,fetcher=globalThis.fetch){
 const workflow=await createDispatchDiagnostic({token,fetcher})();
 if(workflow.workflow!=='workflow_readable_active')return workflow;
 const base='https://api.github.com/repos/noam0127/beagu-index';
 const head='4229336bba2133dcd5afc2011dd3f5c5c8320602';
 const paths={
  contents:'/contents/.github/workflows/beagu-release-controller.yml?ref='+head,
  deployments:'/deployments?sha='+head+'&environment=github-pages&per_page=100',
  pages:'/pages',pages_status:'/pages/deployments/'+head
 };
 const checks=await Promise.all(Object.entries(paths).map(async([name,path])=>{
  try{
   const r=await fetcher(base+path,{method:'GET',redirect:'error',cache:'no-store',
    headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'beagu-hosted-read-v1'},
    signal:AbortSignal.timeout(7000)});
   await r.body?.cancel().catch(()=>{});
   return [name,Number.isInteger(r.status)&&r.status>=100&&r.status<=599?r.status:null];
  }catch{return [name,null];}
 }));
 return {...workflow,...Object.fromEntries(checks)};
}
