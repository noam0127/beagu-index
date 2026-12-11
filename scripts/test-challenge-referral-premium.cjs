const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const html = fs.readFileSync('challenge.html', 'utf8');
const js = fs.readFileSync('js/challenge-referral-v1.js', 'utf8');
const server = fs.readFileSync('supabase/functions/beagu-referral-link-v1/index.ts', 'utf8');
assert.match(html, /id="challengeReferralPanel"/);
assert.match(html, /id="challengeIdentityPanel"/);
assert.match(html, /id="challengeIdentityTag"/);
assert.match(html, /class="challenge-identity challenge-code-card"/);
assert.match(html, /challenge-code-card\.is-lv2/);
assert.match(server, /validReferrals:/);
assert.match(server, /provisional:/);
assert.doesNotThrow(() => new vm.Script(js));
const ids = [
  'challengeReferralPanel', 'challengeReferralLink', 'copyChallengeReferral',
  'challengeReferralStatus', 'challengeReferralProgress', 'challengeReferralCount', 'challengeReferralTitle',
  'challengeReferralTag', 'challengeReferralNote',
  'challengeIdentityPanel', 'challengeIdentityTitle', 'challengeIdentityTag',
  'challengeIdentityReward', 'copyIdentityCode',
  'challengeVipMedal','certificateMedal','certificateThanks','certificateLevelBanner','certificate'
];
const el = Object.fromEntries(ids.map(id => [id, {
  hidden: ['challengeIdentityReward','challengeVipMedal','certificateMedal','certificateThanks'].includes(id), value: '', textContent: '', disabled: false,
  dataset: {}, attributes: {}, listeners: {}, classes: new Set(),
  classList: {toggle(cls, enabled) {
    if (enabled) el[id].classes.add(cls); else el[id].classes.delete(cls);
  }},
  setAttribute(name,value){this.attributes[name]=value;},
  addEventListener(type,cb){this.listeners[type]=cb;},
  focus(){}, select(){}
}]));
const visitor='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const code='ABCDEFGHJK';
const referral='https://baeguindex.com/survey.html?ref='+'a'.repeat(64);
const shortLink='https://baeguindex.com/r/#aB3_dE-9';
const session='b'.repeat(64);
const storage=new Map(), copies=[], listeners={}, requests=[];
let returned={link:referral,level:1,validReferrals:0,provisional:false};
const mockWindow={
  BeaguChallengeClean:require('../js/challenge-clean-court-v12303.js'),
  addEventListener(type,cb){(listeners[type]??=[]).push(cb);},
  dispatchEvent(event){(listeners[event.type]||[]).forEach(cb=>cb(event));}
};
vm.runInNewContext(js,{
  document:{getElementById:id=>el[id],hidden:false,addEventListener(){}},
  window:mockWindow,navigator:{clipboard:{writeText:async v=>{copies.push(v);}}},
  sessionStorage:{getItem:k=>{assert.notEqual(k,'beagu-level-session-v1');return null;}},
  localStorage:{getItem:k=>k==='beagu-level-session-v1'?session:storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
  crypto:crypto.webcrypto,SUPABASE_URL:'https://example.supabase.co',
  fetch:async (_url,opts)=>{
    const body=JSON.parse(opts.body);
    assert.equal(opts.headers['X-Beagu-Session'],session);
    assert.equal(body.action,'issue');
    assert.equal(body.identityCode,code);
    requests.push(body);
    return {ok:true,status:200,json:async()=>({...returned})};
  },
  setInterval:()=>1,Event:class {constructor(type){this.type=type;}},
  CustomEvent:class {constructor(type,options){this.type=type;this.detail=options?.detail;}}
});
const emit=(type,arg={})=>(listeners[type]||[]).forEach(cb=>cb(arg));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
  assert.equal(el.challengeIdentityTitle.textContent,'Lv.2 참여코드(비활성)');
  assert.equal(el.copyIdentityCode.hidden,true);
  assert.equal(el.certificateLevelBanner.textContent,'Lv.1 챌린지 달성');
  emit('beagu:challenge-access-granted');
  emit('beagu:identity-ready',{detail:{visitor,code}});
  await tick();
  assert.equal(el.challengeIdentityTitle.textContent,'Lv.2 참여코드(비활성)');
  assert.equal(el.challengeReferralLink.value,referral);
  assert.equal(el.challengeReferralTitle.textContent,'나의 전용 조사 링크');

  returned.shortLink=shortLink;
  emit('focus');await tick();
  assert.equal(el.challengeReferralLink.value,shortLink);
  await el.copyChallengeReferral.listeners.click();
  assert.equal(copies.at(-1),shortLink);

  // A client-supplied "level: 2" alone must not grant premium visuals.
  returned={link:referral,shortLink,level:2,validReferrals:0,provisional:true};
  emit('focus');await tick();
  assert.equal(el.challengeIdentityTitle.textContent,'Lv.2 참여코드(비활성)');
  assert.equal(el.challengeIdentityPanel.classes.has('is-lv2'),false);

  // A separate, server-verified Lv.2 login deserves the premium visual
  // without falsely upgrading an uncredited personal referral code.
  el.challengeAccessPanel={getAttribute:()=> '2',dataset:{provisional:'true'}};
  emit('focus');await tick();
  assert.equal(el.challengeIdentityPanel.classes.has('is-lv2'),false);
  assert.equal(el.challengeIdentityTitle.textContent,'Lv.2 참여코드 확인 중');
  assert.equal(el.challengeIdentityPanel.hidden,true,'A verified Lv2 login must hide the unrelated code');
  assert.equal(el.challengeIdentityTag.textContent,'Lv.2 로그인 완료 · 개인 코드 미확정');
  assert.equal(el.copyIdentityCode.hidden,true);
  assert.equal(el.challengeIdentityPanel.dataset.referralState,'pending');
  assert.equal(el.challengeReferralLink.value,'','Unrelated device link must be removed');
  const blockedRequests=requests.length;
  el.challengeLoginCodePanel={hidden:true};
  el.challengeAccessPanel.dataset.provisional='false';
  emit('beagu:challenge-verified-level-changed');
  emit('focus');await tick();
  assert.equal(requests.length,blockedRequests,'Focus cannot restore a discarded unrelated identity');
  assert.equal(el.challengeIdentityPanel.hidden,true,'Verified personal Lv2 must not show a duplicate pending code');
  assert.equal(el.challengeLoginCodePanel.hidden,false);
  // The identity endpoint must explicitly return the bound personal identity.
  returned={link:referral,shortLink,level:2,validReferrals:5,provisional:true};
  emit('beagu:identity-ready',{detail:{visitor,code,bound:true}});await tick();
  assert.equal(requests.length,blockedRequests+1);
  assert.equal(Object.hasOwn(requests.at(-1),'deviceSecret'),false);
  assert.equal(el.challengeReferralLink.value,shortLink);
  assert.equal(el.challengeReferralCount.textContent,'5건');
  assert.equal(el.challengeIdentityPanel.hidden,true);
  // A later Lv1 session must obtain its own identity, not reuse Lv2 results.
  delete el.challengeAccessPanel;
  emit('beagu:challenge-identity-reset');
  assert.equal(el.challengeReferralLink.value,'');
  assert.equal(el.challengeIdentityPanel.classes.has('is-lv2'),false);

  // A server-confirmed credit converts the newly restored Lv1 personal code card.
  returned={link:referral,shortLink,level:2,validReferrals:1,provisional:true};
  emit('beagu:identity-ready',{detail:{visitor,code,bound:false}});await tick();
  assert.equal(el.challengeIdentityTitle.textContent,'추천으로 발급된 개인 Lv.2 참여코드');
  assert.equal(el.copyIdentityCode.hidden,false);
  assert.equal(el.certificateLevelBanner.textContent,'Lv.2 챌린지 달성');
  assert.equal(el.certificate.dataset.level,'2');
  assert.equal(el.challengeIdentityTag.textContent,'✓ Lv.2 인증 완료');
  assert.equal(el.copyIdentityCode.textContent,'코드 복사');
  assert.equal(el.challengeIdentityReward.hidden,false);
  assert.ok(el.challengeIdentityPanel.classes.has('is-lv2'));
  assert.equal(el.challengeIdentityPanel.dataset.referralState,'earned');
  assert.equal(el.challengeReferralCount.textContent,'1건');
  assert.equal(el.challengeVipMedal.hidden,false);
  assert.equal(el.certificateMedal.hidden,true);
  assert.equal(el.challengeReferralTitle.textContent,'나의 전용 조사 링크');
  assert.equal(el.challengeReferralLink.value,shortLink);
  await el.copyChallengeReferral.listeners.click();await tick();
  assert.equal(copies.at(-1),shortLink);

  returned.validReferrals=10;
  emit('focus');await tick();
  assert.match(el.challengeReferralProgress.textContent,/누적 유효 추천 10건/);
  assert.equal(el.certificateThanks.textContent,mockWindow.BeaguChallengeClean.thanks(10));
  returned.validReferrals=26;
  emit('focus');await tick();
  assert.match(el.challengeReferralProgress.textContent,/누적 유효 추천 26건/);
  assert.equal(el.certificateThanks.textContent,mockWindow.BeaguChallengeClean.thanks(26));
  returned.validReferrals=31;
  emit('focus');await tick();
  assert.equal(el.certificateThanks.textContent,mockWindow.BeaguChallengeClean.thanks(31));
  emit('beagu:challenge-access-revoked');
  assert.equal(el.challengeIdentityTitle.textContent,'Lv.2 참여코드(비활성)');
  assert.equal(el.challengeIdentityPanel.classes.has('is-lv2'),false);
  assert.equal(el.challengeReferralLink.value,'');
  assert.equal(el.challengeIdentityReward.hidden,true);
  assert.equal(el.certificateThanks.hidden,true);
  assert.equal(el.certificateMedal.hidden,true);
  console.log('PASS: premium personal code card is gated by verified referral; link retained and logout resets');
})().catch(err=>{console.error(err);process.exitCode=1;});

// DEV-0757: the protected member card now precedes the certificate and referral panel.
const memberAt=html.indexOf('id="togetherIdentityDetails"'), codeAt=html.indexOf('id="challengeIdentityPanel"'), certAt=html.indexOf('id="certificate"');
assert.ok(html.indexOf('id="challengeProtected"')>=0&&html.indexOf('id="challengeProtected"')<memberAt&&memberAt<codeAt&&codeAt<certAt&&certAt<html.indexOf('id="challengeReferralPanel"'));
assert.match(html, /<section id="togetherIdentityDetails"[^>]*data-html2canvas-ignore="true"/);
assert.doesNotMatch(html, /<details id="togetherIdentityDetails"/);
assert.match(html,/VIP LEVEL 2/);
assert.doesNotMatch(html,/id="challengeReferralNote"/);
