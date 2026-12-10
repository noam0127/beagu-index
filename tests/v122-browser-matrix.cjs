'use strict';
const a=require('node:assert/strict'),{plan,isCompact,landingPlan}=require('./helpers/browser-matrix-v122.cjs');
const pages=['index.html','search.html','statistics.html','games.html','challenge.html','school-report.html','faq.html','culture-reports.html','search-lv1.html','levels.html','survey.html','release-policy.html','about.html','ai-guide.html','research.html','methodology.html','school-culture.html','teacher-transfer.html','work-environment.html','democratic-culture.html','arcade-history.html'];
const n=p=>p.cases.reduce((s,c)=>s+c.pages.length,0);
const p=plan(pages,['tests/v11500-harmonious-browser.cjs']);
a.equal(p.mode,'compact');a.equal(n(p),24);
a.deepEqual(p.cases.filter(c=>c.interactive).map(c=>c.width),[1280,390]);
for(const file of ['index.html','search.html','statistics.html','school-report.html','games.html','challenge.html','search-lv1.html'])for(const w of [1280,390])a.ok(p.cases.some(c=>!c.robot&&c.width===w&&c.pages.includes(file)));
for(const changed of [null,[],['index.html'],['js/unknown.js'],['styles/beagu-harmonious-court-v11500.css'],['supabase/functions/beagu-level-api/index.ts'],['tests/other.cjs'],['.github/workflows/clean-release-validation.yml'],['../bad']]){const full=plan(pages,changed);a.equal(full.mode,'full');a.equal(n(full),189);}
a.equal(isCompact(['docs/releases/v122.md']),true);
a.throws(()=>plan(pages.filter(x=>x!=='index.html'),['release-info.json']));
console.log('PASS compact 24 page visits, full 189 page fallback, critical desktop/mobile and unknown-change fail-closed');
const lp=landingPlan(['scripts/test-school-first-landing.cjs']);a.equal(lp.home.length+lp.static.length*7+lp.guides.length*9,27);const fullLanding=landingPlan(['index.html']);a.equal(fullLanding.home.length+fullLanding.static.length*7+fullLanding.guides.length*9,108);a.equal(landingPlan(null,true).home.length,1);console.log('PASS landing matrix 108 -> 27 and separate WebKit representative case');
a.equal(isCompact(['tests/site-release-packaging.py']),true);console.log('PASS packaging history-only adjustment retains compact eligibility');

const hero=require('./helpers/hero-color-scope.cjs');
const heroPaths=[hero.ASSET,...hero.PAGES,'release-info.json'],before='a{color:#123456;border-color:#abcdef;display:block}',after='a{color:#654321;border-color:#abcdef;display:block}';
const html=k=>'<main><link rel="stylesheet" href="'+hero.ASSET+'?v='+k+'"></main>';
const pair=()=>[html('before'),html('after')];
const proof=(next=after,paths=heroPaths,refs=hero.PAGES,reader=pair)=>hero.prove(paths,before,before,next,hero.PAGES,refs,reader);
a.equal(proof(),true);
const focused=plan(pages,heroPaths,{reviewedColor:proof()});a.equal(focused.mode,'reviewed-hero-color');a.equal(n(focused),119);
for(const c of focused.cases){
 if(c.robot||[390,1280].includes(c.width))a.deepEqual(c.pages,pages);
 for(const p of hero.PAGES)a.ok(c.pages.includes(p));
}
a.equal(n(plan(pages,heroPaths)),189);
for(const next of [before,after.replace('display:block','display:none'),after.replace('a{','b{'),after.replace('#654321','#65432100'),after.replace('#654321','transparent'),after+'@import url(other.css);'])a.equal(proof(next),false);
for(const p of ['js/unknown.js','school-report.html','tests/helpers/release-contract.cjs','supabase/functions/beagu-level-api/index.ts'])a.equal(proof(after,[...heroPaths,p]),false);
a.equal(proof(after,heroPaths,[...hero.PAGES,'index.html']),false);
a.equal(proof(after,heroPaths,hero.PAGES,()=>[html('same'),html('same')]),false);
a.equal(proof(after,heroPaths,hero.PAGES,()=>[html('before'),html('after')+'<script>changed()</script>']),false);
a.equal(proof(after,heroPaths,hero.PAGES,()=>[html('before'),html('after')+html('duplicate')]),false);
a.equal(plan(pages,[...heroPaths,'index.html'],{reviewedColor:true}).mode,'full');
a.equal(landingPlan(heroPaths).home.length,16);
a.equal(landingPlan(heroPaths,true).home.length,1);
console.log('PASS reviewed hero color scope 189 -> 119, all affected/core widths and robot cases, full landing/WebKit, unknown changes fail closed');

// R7: prove the narrow introductory paragraph scope. Legal/privacy text,
// headings, links, markup, scripts and any extra changed path stay full.
const intro=require('./helpers/intro-copy-scope.cjs');
const introHtml=text=>'<main><article><section><h2>왜 이름이 배구지수인가요?</h2><p>'+text+'</p></section><aside>개인정보 보호</aside></article></main>';
const introBefore=introHtml('초등학교 교직문화의 특징을 상징하는 이름으로 배구지수를 선택했습니다.');
const introAfter=introHtml('초등학교 교직문화를 상징하는 이름으로 배구지수를 선택하게 되었습니다.');
const introPaths=['about.html','release-info.json'];
a.equal(intro.proveCopy(introPaths,introBefore,introBefore,introAfter),true);
const introPlan=plan(pages,introPaths,{reviewedIntro:true});
a.equal(introPlan.mode,'reviewed-intro-copy');a.equal(n(introPlan),124);
for(const c of introPlan.cases){a.ok(c.pages.includes('about.html'));if(c.robot||[390,1280].includes(c.width))a.deepEqual(c.pages,pages);}
for(const bad of [introAfter.replace('개인정보 보호','변경'),introAfter.replace('선택하게','<a>선택하게</a>'),introAfter.replace('왜 이름이','다른 제목'),introAfter.replace('선택하게','&lt;script&gt;'),introAfter.replace('되었습니다.','되었습니다. '+ '가'.repeat(251))])a.equal(intro.proveCopy(introPaths,introBefore,introBefore,bad),false);
a.equal(intro.proveCopy([...introPaths,'js/other.js'],introBefore,introBefore,introAfter),false);
a.equal(n(plan(pages,introPaths)),189);
a.equal(plan(pages,[...introPaths,'styles/other.css'],{reviewedIntro:true}).mode,'full');
console.log('PASS narrow non-policy name-origin paragraph scope, 189 -> 124, changed page all widths');
// Actual Git integration test for R6 color proof: small temporary repo, no
// network, no browser installation, no production checkout modifications.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'beagu-color-proof-'));
const git=(...args)=>execFileSync('git',args,{cwd:tmp,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:15000}).trim();
const put=(p,v)=>{fs.mkdirSync(path.dirname(path.join(tmp,p)),{recursive:true});fs.writeFileSync(path.join(tmp,p),v);};
const commit=message=>{git('add','.');git('commit','-qm',message);return git('rev-parse','HEAD');};
const originalCandidate=process.env.CANDIDATE_SHA;
if(fs.existsSync(path.join(__dirname,'rotary-picker-v1.mjs')))
 execFileSync(process.execPath,[path.join(__dirname,'rotary-picker-v1.mjs')],{stdio:'inherit',timeout:30000});
try{
 delete process.env.CANDIDATE_SHA;
 git('init','-q');git('config','user.email','fixture@example.invalid');git('config','user.name','CI fixture');git('config','commit.gpgsign','false');
 const metadata='scripts/release-manager/candidate-source.json';
 put(hero.ASSET,before);for(const p of hero.PAGES)put(p,html('before'));put(metadata,'{}');
 const reviewed=commit('reviewed fixture');
 put(hero.ASSET,after);for(const p of hero.PAGES)put(p,html('after'));put(metadata,JSON.stringify({baseline:{sha:reviewed}}));commit('color only');
 const diff=[hero.ASSET,...hero.PAGES,metadata];
 a.equal(hero.proveGitColor(tmp,diff,reviewed),true,'real Git positive color proof');
 a.equal(hero.proveGitColor(tmp,diff.slice(1),reviewed),false,'missing paths');
 process.env.CANDIDATE_SHA='0'.repeat(40);a.equal(hero.proveGitColor(tmp,diff,reviewed),false,'wrong SHA');delete process.env.CANDIDATE_SHA;
 put(hero.PAGES[0],html('other'));a.equal(hero.proveGitColor(tmp,diff,reviewed),false,'dirty tracked file');git('checkout','--',hero.PAGES[0]);
 put('index.html',html('extra'));commit('extra reference');a.equal(hero.proveGitColor(tmp,[...diff,'index.html'],reviewed),false,'extra changed path');
 console.log('PASS isolated real Git color proof: accepted exact diff, rejected missing paths, wrong SHA, tracked drift and extra page');
}finally{
 if(originalCandidate===undefined)delete process.env.CANDIDATE_SHA;else process.env.CANDIDATE_SHA=originalCandidate;
 fs.rmSync(tmp,{recursive:true,force:true});
}
