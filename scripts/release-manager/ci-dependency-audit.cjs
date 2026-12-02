'use strict';
const fs=require('node:fs'),{execFileSync}=require('node:child_process');
const {validateCandidate}=require('../../tests/helpers/release-contract.cjs');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:64*1024*1024});
const info=validateCandidate();const base=JSON.parse(fs.readFileSync('development-roadmap.json','utf8')).versions.find(v=>v.version===info.version).baseline_sha;
const scoped=p=>/^(tests\/.*\.(?:mjs|cjs|js|py|sql)|\.github\/workflows\/.*\.ya?ml|scripts\/.*\.(?:mjs|cjs|js|py))$/.test(p);
function survey(ref){
 const paths=git('ls-tree','-r','--name-only',ref).trim().split('\n').filter(scoped);
 const result={files:paths.length,rollingVersionLists:0,branchConditions:0,exactVersionChecks:0,duplicateCommandsWithinWorkflow:0,findings:[]};
 for(const p of paths){
  const s=git('show',ref+':'+p); const matches=[];
  const lists=[...s.matchAll(/\[(?:\s*['"]v\d+(?:\.\d+)+['"]\s*,){1,}\s*['"]v\d+(?:\.\d+)+['"]\s*\]\.includes\(/g)];
  const branches=[...s.matchAll(/(?:github\.(?:head_ref|base_ref|ref)\s*==\s*['"][^'"]+['"])/g)];
  const exact=[...s.matchAll(/(?:assert\.equal\([^\n;]*?\.version\s*,\s*['"]v\d+(?:\.\d+)+['"]|\.version\s*===\s*['"]v\d+(?:\.\d+)+['"])/g)];
  const commands=p.startsWith('.github/')?s.split('\n').map(l=>l.trim()).filter(l=>/^(node --check |node (?:tests|scripts)\/)/.test(l)):[];
  const duplicates=commands.length-new Set(commands).size;
  result.rollingVersionLists+=lists.length;result.branchConditions+=branches.length;result.exactVersionChecks+=exact.length;result.duplicateCommandsWithinWorkflow+=duplicates;
  if(lists.length||branches.length||exact.length||duplicates)result.findings.push({path:p,rollingLists:lists.length,branchConditions:branches.length,exactVersionChecks:exact.length,duplicateCommands:duplicates});
 }return result;
}
const before=survey(base),after=survey('HEAD');
const report={baseline:base,before,after,notes:'Historical release-specific fixtures are counted separately from active inherited regression contracts. Cross-workflow repeated checks intentionally retained.'};
fs.writeFileSync(process.argv[2]||'/tmp/beagu-ci-audit.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({before:{...before,findings:undefined},after:{...after,findings:undefined}},null,2));console.log('Remaining findings:',JSON.stringify(after.findings));
