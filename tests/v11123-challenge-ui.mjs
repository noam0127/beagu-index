import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
for(const p of ['js/beagu-survey-fold-v1.js','js/challenge.js','js/challenge-referral-v1.js','js/challenge-access-v1.js','js/beagu-participation-auth-v2.js','js/beagu-level-state-v1.js']){
 execFileSync(process.execPath,['--check',new URL('../'+p,import.meta.url).pathname]);
}
const fold=read('js/beagu-survey-fold-v1.js'),pattern=/^(.+?[.!?])(?:\s+)([\s\S]+)$/;
assert.match(fold,/summary\.textContent='자료 해석 시 유의사항'/);
assert.match(fold,/tail\.textContent=value/,'Preserve the entire survey interpretation in the folded body');
assert.match(fold,/details\.append\(summary,tail\)/);
const html=read('challenge.html'),capture=read('js/challenge.js'),referral=read('js/challenge-referral-v1.js'),access=read('js/challenge-access-v1.js'),header=read('js/beagu-participation-auth-v2.js');
assert.doesNotMatch(html,/id="level3Upgrade"|id="level3-account"|challenge-level3-v1\.js/);
assert.ok(html.includes('id="challengeReferralPanel"'));
assert.ok(referral.includes("const visualTier=premiumVisual?2:1;")); // Lv.3 display deferred; preserve Lv.2 tier
assert.ok(!referral.includes("좋아요 누르기"));
assert.ok(referral.includes("'확장 학교 상세자료 열람','최신 조사자료 열람','행정동 공동주택 평균 공시가격 열람'"));
assert.ok(referral.includes('const loginCard=verifiedLoginLevel>=2&&(account3||!upgraded||!upgradedFromLv1);'));
assert.ok(referral.includes('if(identityPanel)identityPanel.hidden=loginCard;'));
assert.ok(access.includes('next.accountLevel,next.provisional===true'));
assert.ok(header.includes('if(rebinding&&(level!==2||checked.provisional!==false))'));
assert.ok(capture.includes('boundIdentity=data.lv2Access===true'));
assert.ok(capture.includes('personalVerified=data.personalCode===true'));
assert.ok(capture.includes("return personalVerified?personalCode||'':''"));
assert.doesNotMatch(capture,/sessionStorage\.getItem\('beagu-login-code-mask-v1'/,'login input cannot establish ownership or reveal a shared password');
assert.ok(header.includes("mask:maskSource.slice(0,2)+'*'.repeat(maskSource.length-2)"));
const certificate=html.slice(html.indexOf('id="certificate"'),html.indexOf('class="together-save"'));
assert.ok(!certificate.includes('challengeLoginCode'));
assert.ok(!certificate.includes('identityCode'));
console.log('v1.11.23 challenge UI contracts passed');
