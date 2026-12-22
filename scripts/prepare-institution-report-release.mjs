// Central integration helper: prepare a reviewed Git candidate, NEVER deploy or commit.
// Run only in the central integration worktree after #587/#583 are selectively integrated.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {stage} from './stage-institution-reports.mjs';

const base='https://baeguindex.com/agents/institution-reports/';
const rel='agents/institution-reports';
const paths=['culture-reports.html','agents/index.json','llms.txt','sitemap.xml','robots.txt'];
const must=(ok,err)=>{if(!ok)throw Error(err)};
export function discoveryFiles(input){
 const result={...input};
 const h=input['culture-reports.html'];
 const anchor='<div class="culture-toolrow" id="culture-toolbar">';
 must(typeof h==='string'&&h.includes('id="culture-main-title"')&&h.includes('id="culture-list-original"')&&h.includes('id="culture-list-reading"')&&h.split(anchor).length===2,'HUMAN_MAGAZINE_587_REQUIRED');
 must(!h.includes('id="institution-reports-2027"'),'DISCOVERY_ALREADY_PRESENT');
 result['culture-reports.html']=h.replace(anchor,'<section class="culture-hero" id="institution-reports-2027" aria-labelledby="institution-reports-title"><p class="culture-eyebrow">2027 · 우리 학교의 내일</p><h2 id="institution-reports-title">우리 학교와 지역의 2027학년도 교직문화 개선 보고서</h2><p class="culture-lead">공개 기록과 학교 여건을 살펴 더 나은 교직문화를 위한 실천을 제안합니다. 배구지수 자체 발행의 비공식 개선 제안이며 학교평가가 아닙니다.</p><p><a href="/agents/institution-reports/index.html">학교·교육지원청·지역별 보고서 찾기 →</a></p></section>\n'+anchor);
 const a=JSON.parse(input['agents/index.json']);
 must(a.schema==='beagu.public-content-index.v1'&&a.live_collections?.editorials?.list_url==='https://baeguindex.com/agents/editorials/index.json'&&!a.live_collections.institution_reports,'AGENT_INDEX_INCOMPATIBLE');
 a.live_collections.institution_reports={human_url:base+'index.html',list_url:base+'index.json',scope:'2027학년도 배구지수 자체 발행 공개 개선 제안. 직접 기록과 유사 집단 참고를 구분하며 학교평가가 아님. 보호 자료 제외.'};
 result['agents/index.json']=JSON.stringify(a,null,2)+'\n';
 const llms=input['llms.txt'];
 must(typeof llms==='string'&&!llms.includes(base)&&llms.includes('/agents/index.json'),'LLMS_INDEX_INCOMPATIBLE');
 result['llms.txt']=llms.trimEnd()+'\n\n## 2027학년도 교직문화 개선 보고서\n- [인간용 공개 목록]('+base+'index.html) · [동일 내용의 구조화 목록]('+base+'index.json). 학교·지원청·지역·교육부·국가 개선 제안이며 공식 평가가 아닙니다. 직접 관측·유사 집단·실행안을 구분하여 인용하고 보호자료를 추정하지 마세요. 기존 데이터 접근권한 및 학습 정책은 변경하지 않습니다.\n';
 const xml=input['sitemap.xml'];
 must(typeof xml==='string'&&xml.split('</urlset>').length===2&&!xml.includes(base)&&xml.includes('https://baeguindex.com/culture-reports.html'),'ROOT_SITEMAP_INCOMPATIBLE');
 result['sitemap.xml']=xml.replace('</urlset>','<url><loc>'+base+'index.html</loc></url>\n</urlset>');
 const robots=input['robots.txt'];
 must(typeof robots==='string'&&robots.includes('Sitemap: https://baeguindex.com/sitemap.xml')&&robots.includes('Allow: /agents/')&&!robots.includes(base),'ROBOTS_INCOMPATIBLE');
 result['robots.txt']=robots.trimEnd()+'\nSitemap: '+base+'sitemap.xml\n';
 return result;
}
function git(root,...args){
 const r=spawnSync('git',args,{cwd:root,encoding:'utf8',timeout:30000});
 must(!r.error&&r.status===0,'GIT_CHECK_FAILED '+args[0]);return r.stdout.trim();
}
export async function prepare({root,expectedSha,asOf,stageFiles=stage}){
 root=path.resolve(root);
 must(/^[a-f0-9]{40}$/.test(expectedSha),'EXPECTED_INTEGRATED_SHA_REQUIRED');
 must(git(root,'rev-parse','--show-toplevel')===root,'GIT_ROOT_REQUIRED');
 must(git(root,'rev-parse','HEAD')===expectedSha,'INTEGRATED_SHA_CHANGED');
 const branch=git(root,'branch','--show-current');
 must(branch&&branch!=='main'&&branch!=='master'&&/^(release|integration)\//.test(branch),'CENTRAL_INTEGRATION_BRANCH_REQUIRED');
 must(!git(root,'status','--porcelain','--untracked-files=all'),'CLEAN_WORKTREE_REQUIRED');
 const target=path.join(root,rel);
 try{await fs.lstat(target);throw Error('EXISTING_REPORT_TREE_REVIEW_REQUIRED')}catch(e){if(e.code!=='ENOENT')throw e}
 const input=Object.fromEntries(await Promise.all(paths.map(async p=>[p,await fs.readFile(path.join(root,p),'utf8')])));
 const patched=discoveryFiles(input);
 // Preserve the entire existing agent editorial collection. Its three #583 entries must be present.
 const editorials=await fs.readFile(path.join(root,'agents/editorials/index.json'),'utf8');
 for(const slug of ['study-2026-safe-voice','study-2026-actual-rest','study-2026-satisfaction-staying']){
  must(editorials.includes(slug),'AI_EDITORIAL_583_REQUIRED '+slug);
  await fs.access(path.join(root,'agents/editorials',slug+'.json'));
 }
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'beagu-central-reports-'));
 const out=path.join(temp,'reports');let created=false;const changed=[];
 try{
  const audit=await stageFiles({root,out,asOf});
  must(audit.status==='candidate-not-published'&&Number.isSafeInteger(audit.reportCount)&&audit.reportCount>0&&/^[a-f0-9]{32}$/.test(audit.sourceRevision),'CANDIDATE_STAGE_INVALID');
  must(audit.reportCount===audit.htmlFiles&&audit.reportCount===audit.jsonFiles&&audit.brokenInternalLinks===0&&audit.sitemapUrls===audit.reportCount+1,'CANDIDATE_STAGE_INVALID');
  await fs.access(path.join(out,'links.json'));
  const sourceAudit=JSON.parse(await fs.readFile(path.join(out,'candidate-source-audit.json'),'utf8'));
  must(sourceAudit.status==='candidate-not-published'&&sourceAudit.sourceRevision===audit.sourceRevision&&sourceAudit.reportCount===audit.reportCount&&sourceAudit.asOf===asOf,'STAGED_SOURCE_AUDIT_MISMATCH');
  must(git(root,'rev-parse','HEAD')===expectedSha&&!git(root,'status','--porcelain','--untracked-files=all'),'WORKTREE_CHANGED_DURING_BUILD');
  for(const p of paths)must(await fs.readFile(path.join(root,p),'utf8')===input[p],'DISCOVERY_SOURCE_CHANGED '+p);
  // Reserve the destination exclusively, then copy its children. Node fs.cp with
  // errorOnExist rejects copying the source directory onto the reserved directory itself.
  await fs.mkdir(target);created=true;
  for(const name of await fs.readdir(out))await fs.cp(path.join(out,name),path.join(target,name),{recursive:true,force:false,errorOnExist:true});
  for(const p of paths){changed.push(p);await fs.writeFile(path.join(root,p),patched[p],'utf8')}
  return {status:'prepared-for-review-not-committed-not-published',expectedSha,branch,reportCount:audit.reportCount,sourceUpdatedAt:audit.sourceUpdatedAt,participation2026:audit.participation2026,discoveryFiles:paths,reportTree:rel};
 }catch(e){
  for(const p of changed)await fs.writeFile(path.join(root,p),input[p],'utf8');
  if(created)await fs.rm(target,{recursive:true,force:true});
  throw e;
 }finally{await fs.rm(temp,{recursive:true,force:true})}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const arg=n=>process.argv.includes(n)?process.argv[process.argv.indexOf(n)+1]:null;
 const root=arg('--root'),expectedSha=arg('--expected-sha'),asOf=arg('--as-of');
 must(root&&expectedSha&&asOf,'Usage: node scripts/prepare-institution-report-release.mjs --root <clean integration worktree> --expected-sha <integrated commit> --as-of YYYY-MM-DD');
 console.log(JSON.stringify(await prepare({root,expectedSha,asOf})));
}
