'use strict';
const PREFIX='qa/v12100-base';
function parse(id,s){
 const pos=s.indexOf('\njobs:\n');
 if(pos<0)throw Error('jobs not found: '+id);
 const top=s.slice(0,pos);
 const keys=top.split('\n').filter(x=>/^[a-zA-Z_-]+:/.test(x)).map(x=>x.split(':')[0]);
 if(keys.some(k=>!['name','on','permissions'].includes(k)))throw Error('unsupported top-level '+id+' '+keys);
 const perm=top.match(/(?:^|\n)permissions:\n((?:  [^\n]*\n?)+)/);
 if(perm&&perm[1].trim().split('\n').some(l=>!['contents: read','actions: read'].includes(l.trim())))throw Error('permissions not read only '+id);
 const body=s.slice(pos+7);
 const marks=[...body.matchAll(/^  ([a-zA-Z0-9_-]+):[ \t]*$/gm)];
 if(!marks.length)throw Error('empty jobs '+id);
 return marks.map((m,i)=>({origin:id,id:id+'__'+m[1],body:body.slice(m.index+m[0].length,marks[i+1]?.index??body.length).replace(/^\n/,'').trimEnd()+'\n'}));
}
function blocks(body){
 const p=body.indexOf('    steps:\n');
 if(p<0)throw Error('no steps');
 const header=body.slice(0,p),s=body.slice(p+11);
 const marks=[...s.matchAll(/^      - /gm)];
 if(!marks.length)throw Error('empty steps');
 return {header,steps:marks.map((m,i)=>s.slice(m.index,marks[i+1]?.index??s.length).trimEnd()+'\n')};
}
function simple(job){
 const {header,steps}=blocks(job.body);
 if(!/^    runs-on: ubuntu-latest\n(?:    (?:timeout-minutes: \d+|permissions:\n      contents: read)\n)*$/.test(header))return null;
 let checkout=false,setup=false,block=false,commands=[];
 for(const s of steps){
  if(s.includes('name: Block production Supabase for candidate validation')){block=true;continue}
  if(/^      - uses: actions\/checkout@v4\n(?:        with:\n          persist-credentials: false\n)?$/.test(s)){checkout=true;continue}
  if(/^      - uses: actions\/setup-node@v4\n        with:\n          node-version: ['"]22['"]\n$/.test(s)){setup=true;continue}
  const lines=s.trimEnd().split('\n');
  if(lines[0].startsWith('      - name: '))lines.shift();
  const first=lines.shift();
  if(!first||!/^ {6,8}(?:- )?run: /.test(first))return null;
  const v=first.replace(/^ {6,8}(?:- )?run: /,'');
  const cmds=v==='|'?lines.map(l=>l.trim()):[v];
  if(v!=='|'&&lines.length)return null;
  if(!cmds.length||cmds.some(l=>!/^node (?:--check )?(?:tests|scripts)\/[a-zA-Z0-9._/-]+\.(?:mjs|cjs|js)(?: [a-zA-Z0-9._/-]+)*$/.test(l)))return null;
  commands.push(...cmds);
 }
 return checkout&&setup&&block?commands:null;
}
function harden(body){
 // All QA runs use PR head, read-only token, and unconditional host blocking.
 let b=body.replace(/^        if: github\.event_name == 'pull_request' \|\| startsWith\(github\.ref, 'refs\/heads\/dev\/'\)\n/gm,'');
 b=b.replace(/(^      - uses: actions\/checkout@[^\n]+\n)(?:(        with:\n)((?:          [^\n]+\n)+))?/gm,(_,line,withLine,opts='')=>{
  const kept=opts.split('\n').filter(x=>x.trim()&&!/^\s+(ref|persist-credentials):/.test(x));
  return line+'        with:\n          ref: ${{ github.event.pull_request.head.sha }}\n          persist-credentials: false\n'+(kept.length?kept.join('\n')+'\n':'');
 });
 if(!b.includes('Block production Supabase for candidate validation'))throw Error('production guard missing');
 return b;
}
function build(group,sources,opts={}){
 const all=sources.flatMap(x=>parse(x.id,x.content));
 const merged=[],rest=[],seenBodies=new Map(),duplicates=[],commands=[];
 for(const job of all){
  const c=simple(job);
  if(c){merged.push(job);for(const cmd of c){if(commands.includes(cmd))duplicates.push({job:job.id,command:cmd});else commands.push(cmd)}}
  else {
   const key=job.body;
   // Identical jobs with artifact uploads are not interchangeable.
   if(seenBodies.has(key)&&!key.includes('upload-artifact'))duplicates.push({job:job.id,identicalJob:seenBodies.get(key)});
   else{seenBodies.set(key,job.id);rest.push(job)}
  }
 }
 let yaml='name: v1.21 QA '+group+'\non:\n  pull_request:\n    branches: ['+PREFIX+']\npermissions:\n  contents: read\njobs:\n';
 if(merged.length){
  const {steps}=blocks(merged[0].body);
  const guard=steps.find(x=>x.includes('name: Block production Supabase for candidate validation')).replace(/^        if:.*\n/m,'');
  yaml+='  static_combined:\n    runs-on: ubuntu-latest\n    timeout-minutes: 20\n    steps:\n'+guard+'      - uses: actions/checkout@v4\n        with:\n          ref: ${{ github.event.pull_request.head.sha }}\n          persist-credentials: false\n      - uses: actions/setup-node@v4\n        with:\n          node-version: "22"\n';
  for(const c of commands)yaml+='      - run: '+c+'\n';
  yaml+='      - name: Verify no tracked source mutation\n        run: git diff --exit-code && git diff --cached --exit-code\n';
 }
 for(const job of rest)yaml+='  '+job.id+':\n'+harden(job.body);
 return {yaml,sourceCount:sources.length,originalJobs:all.length,newJobs:rest.length+(merged.length?1:0),mergedJobs:merged.map(j=>j.id),duplicates,commands};
}
module.exports={parse,blocks,simple,harden,build};
