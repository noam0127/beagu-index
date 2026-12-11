// Disabled until #501 approves the profile policy and installs the server.
import {createLv3ProfileController,mountLv3MemberProfile} from './lv3-member-profile-v1.mjs';
import {bindLv3ChallengeMember} from './lv3-challenge-bridge-v1.mjs';
const root=document.getElementById('beaguLv3InterestProfile');
const panel=document.getElementById('challengeAccessPanel');
const area=document.getElementById('challengeProtected');
function readVerifiedSession(){
 if(!panel||area?.hidden!==false||panel.getAttribute('data-challenge-verified-level')!=='2'||panel.dataset.accountLevel!=='2'||panel.dataset.provisional!=='false')return '';
 try{return localStorage.getItem('beagu-level-session-v1')||'';}catch{return '';}
}
// DOM checks suppress inappropriate calls; the RPC is the sole authority.
// No observe call: cross-page heartbeat and retention policy remain unapproved.
if(root?.dataset.lv3CoreEnabled==='true')bindLv3ChallengeMember({
 root,projectUrl:SUPABASE_URL,readVerifiedSession,eventTarget:window,doc:document,
 createController:createLv3ProfileController,mountProfile:mountLv3MemberProfile,
 confirmWithdrawal:()=>window.confirm('관심 정보를 삭제하고 개인화 동의를 철회하시겠습니까?')
});
