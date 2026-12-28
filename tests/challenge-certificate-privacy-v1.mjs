import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('challenge.html'),capture=read('js/challenge.js'),ref=read('js/challenge-referral-v1.js'),api=read('supabase/functions/beagu-referral-link-v1/index.ts');
assert.doesNotThrow(()=>new Script(capture));
assert.doesNotThrow(()=>new Script(ref));
const shot=read('js/beagu-challenge-shot-v1.js'),shotCss=read('styles/beagu-challenge-shot-v1.css');
assert.doesNotThrow(()=>new Script(shot),'single-click download and clipboard helper is valid JavaScript');
assert.match(html,/id="capture"[^>]*>.*인증샷<\/strong><\/button>/,'short visible capture label');
assert.match(html,/beagu-challenge-shot-v1\.js/,'the original authorized PNG is passed to the one-click helper');
assert.match(capture,/imageBlob=blob/,'authorized PNG blob remains available to the clipboard helper');
assert.match(capture,/BeaguChallengeShot\?\.saveAndCopy\(\{url:imageUrl,blob:imageBlob\}\)/,'no preview: the original PNG downloads and copies on click');
assert.match(shot,/new root\.ClipboardItem\(\{'image\/png':blob\}\)/,'copies actual image/png pixels, not a text link');
assert.match(shot,/root\.navigator\.clipboard\.write\(\[item\]\)/,'uses the native image clipboard');
assert.match(shot,/link\.download=filename/);
assert.match(shot,/link\.click\(\)/,'requests PNG download independently of clipboard permission');
assert.doesNotMatch(shot,/showModal|createElement\(['"]dialog['"]\)|navigator\.share\(/,'no in-app preview or share dialog');
assert.doesNotMatch(shot,/\.fillRect\(|\.filter\s*=\s*['"]blur/,'no unnecessary screenshot mosaic or blur');
assert.match(capture,/certificateRevision===revision/,'stale clipboard response cannot report success after revocation');
assert.doesNotMatch(capture,/BeaguChallengeShot\?\.close\(\)/,'no removed preview hook may break auth refresh');
assert.match(shotCss,/#certificate\.clean-with-colleagues.*#certificateColleagueCount/,'award counts share the same vertical grid');
assert.match(shotCss,/#challengeProtected > \.together-save \{[\s\S]*?grid-row:2!important/,'desktop save button immediately follows the certificate');

// Deterministic no-browser contract: both native actions start in the click,
// and a denied/unavailable clipboard never prevents PNG download.
const actionOrder=[];
const fakeWindow={
 isSecureContext:true,
 ClipboardItem:class {
  constructor(items){assert.equal(items['image/png'].type,'image/png');assert.equal(items['image/png'],png,'clipboard image uses the exact downloaded PNG blob');actionOrder.push('clipboard-item');}
 },
 navigator:{clipboard:{write(items){assert.equal(items.length,1);actionOrder.push('clipboard-write');return Promise.resolve();}}}
};
const fakeDoc={
 createElement(tag){
  assert.equal(tag,'a','no preview dialog may be created');
  const a={style:{},click(){actionOrder.push('download-click');},remove(){actionOrder.push('remove');}};
  return a;
 },
 body:{appendChild(){actionOrder.push('append');}}
};
new Script(shot).runInNewContext({window:fakeWindow,document:fakeDoc,Blob});
const png=new Blob(['png'],{type:'image/png'});
let action=fakeWindow.BeaguChallengeShot.saveAndCopy({url:'blob:challenge-fixture',blob:png});
assert.equal(action.downloadRequested,true,'one click also starts PNG download');
assert.equal(await action.clipboard,true,'supported clipboard writes PNG');
assert.ok(actionOrder.indexOf('clipboard-write')<actionOrder.indexOf('download-click'),'clipboard and download both start synchronously with user activation');
assert.equal(actionOrder.filter(x=>x==='download-click').length,1,'only one PNG download');
fakeWindow.navigator.clipboard.write=()=>Promise.reject(Error('not allowed'));
action=fakeWindow.BeaguChallengeShot.saveAndCopy({url:'blob:challenge-fixture',blob:png});
assert.equal(action.downloadRequested,true,'clipboard permission denied but download still requested');
assert.equal(await action.clipboard,false,'denied clipboard reported without falsely claiming success');
delete fakeWindow.ClipboardItem;
action=fakeWindow.BeaguChallengeShot.saveAndCopy({url:'blob:challenge-fixture',blob:png});
assert.equal(action.downloadRequested,true,'clipboard unsupported but download still requested');
assert.equal(await action.clipboard,false);
assert.equal(fakeWindow.BeaguChallengeShot.saveAndCopy({url:'https://example.org/unsafe',blob:png}),null,'no unsafe external URL capture');
assert.equal(fakeWindow.BeaguChallengeShot.saveAndCopy({url:'blob:challenge-fixture',blob:new Blob(['not png'],{type:'text/plain'})}),null,'non-image clipboard contents are rejected');
assert.equal(fakeWindow.BeaguChallengeShot.saveAndCopy({url:'blob:challenge-fixture',blob:null}),null,'missing PNG blob is rejected');

// Synchronous clipboard errors are a permission failure, not a download error.
fakeWindow.ClipboardItem=class {
 constructor(items){assert.equal(items['image/png'],png);}
};
fakeWindow.navigator.clipboard.write=()=>{throw Error('clipboard permission denied synchronously');};
action=fakeWindow.BeaguChallengeShot.saveAndCopy({url:'blob:challenge-fixture',blob:png});
assert.equal(action.downloadRequested,true,'sync clipboard exception does not block PNG download');
assert.equal(await action.clipboard,false,'sync clipboard exception is reported accurately');

// If a browser blocks the download, keep the clipboard result independent.
fakeWindow.navigator.clipboard.write=()=>Promise.resolve();
fakeDoc.createElement=tag=>{
 assert.equal(tag,'a');
 return {style:{},click(){throw Error('download blocked');},remove(){}};
};
action=fakeWindow.BeaguChallengeShot.saveAndCopy({url:'blob:challenge-fixture',blob:png});
assert.equal(action.downloadRequested,false,'download click failure is not reported as successful');
assert.equal(await action.clipboard,true,'clipboard can still succeed if download was blocked');

const start=html.indexOf('<section class="certificate"');
const end=html.indexOf('<section class="together-save"',start);
assert.ok(start>0&&end>start);
const publicCertificate=html.slice(start,end);
for(const forbidden of ['id="identityCode"','id="challengeReferralLink"','id="challengeIdentityPanel"','id="challengeReferralPanel"','id="challengeLoginCode"'])
 assert.ok(!publicCertificate.includes(forbidden),'Private value inside screenshot: '+forbidden);
assert.ok(publicCertificate.includes('id="participantNo"'));
assert.ok(publicCertificate.includes('data-beagu-xp'));
assert.ok(publicCertificate.includes('id="certificateMedal"'));
assert.ok(publicCertificate.includes('id="certificateLevelBanner"'));
assert.ok(publicCertificate.includes('Lv.1 챌린지 달성'));
assert.match(ref, /certificateLevelBanner\.textContent\s*=\s*'Lv\.'\+visualTier\+' 챌린지 달성'/);
// Lv.3 signup is retired; the certificate never displays above authorized Lv.2.
assert.match(ref, /const visualTier=premiumVisual\?2:1/);
assert.doesNotMatch(ref, /account3\?3:premiumVisual/);
assert.doesNotMatch(html, /id="level3-account"|id="level3Upgrade"|challenge-level3-v1\.js/);
assert.match(ref, /copyIdentityCode\.hidden = account3\|\|!upgraded/);
assert.doesNotMatch(html, /id="copyIdentityCode"/,'member card moved to member-card.html');
assert.match(capture,/dataset\.referralState==='earned'/);
assert.match(capture,/login\?loggedCode\(\):personalVerified\?personalCode/,'personal Lv1 and Lv2 codes require server ownership proof');
assert.doesNotMatch(capture,/sessionStorage\.getItem\('beagu-login-code-mask-v1'/,'shared login input is never a member code');
assert.match(capture,/activeSession!==currentSession\(\)/);
assert.doesNotMatch(html,/<details id="togetherIdentityDetails"/);
assert.ok(publicCertificate.includes('id="certificateThanks"'));
// v2.02.33c(배치 34차): 초대 한도 표시(id="inviteLimit") 삭제 — 순서 목록에서 뺀다.
const order=['id="certificate"','id="capture"','id="challengeReferralPanel"','id="courtLevels"','class="together-benefits"','beagu-common-notice-title'];
let previous=-1;for(const key of order){const i=html.indexOf(key);assert.ok(i>previous,'Challenge layout order violated: '+key);previous=i;}
assert.match(capture,/html2canvas\(root,\s*\{/);
assert.match(capture,/root\.querySelector\('#identityCode,#challengeReferralLink/);
assert.match(capture,/root\.textContent\.includes\(personalCode\)/);
assert.match(capture,/root\.textContent\.includes\(loggedCode\(\)\)/);
assert.doesNotMatch(html,/id="challengeLoginCodePanel"/,'member card panels live on member-card.html');
assert.match(read('member-card.html'),/id="memberCardCapture"/,'member card page carries the member card');
assert.match(html,/id="goMemberCard"[^>]*href="member-card.html"/,'challenge links to the member card');
assert.match(ref,/model\?\.certificate\(tier,count,countKnown\)/);
assert.match(ref,/if\(colleagues\)colleagues\.hidden=!view\.display/);
assert.match(ref,/referral-status-changed/);
assert.match(api,/typeof raw === 'number' && Number\.isSafeInteger\(raw\) && raw >= 0/);
assert.match(api,/validReferrals: credit\.count/);
assert.match(api,/profile\?\.level === 2 && count >= 1/);
assert.doesNotMatch(api,/validReferrals: Number\(enrollment\?\.validReferrals\) === 1/);
console.log('PASS: private codes excluded from certificate and cumulative verified referrals survive');

assert.doesNotMatch(html,/id="challengeReferralNote"/);
assert.match(html,/id="challengeReferralCount"/);
assert.match(html,/class="challenge-referral-grid"/);
assert.doesNotMatch(html,/class="challenge-premium-emblem"/,'premium member card moved to member-card.html');
assert.match(html,/id="beaguHomeNoticeBody"/);
assert.match(read("supabase/notice-audience-v1.sql"),/2026 조사데이터 업로드 시작\./);
assert.match(ref,/referralCount\.textContent = countKnown \? count\.toLocaleString\('ko-KR'\) \+ '건' : '확인 중'/);
assert.match(read('styles/challenge-premium-grid-v1.css'),/grid-template-columns:minmax\(0,2fr\) minmax\(0,1fr\)/);
assert.doesNotMatch(ref,/유효한 추천 1건이 확인되면 \(비활성\)이 사라지고/);
assert.match(read('member-card.html'),/BAEGUINDEX MEMBER CARD/);
assert.ok(html.indexOf('id="goMemberCard"')>0);
