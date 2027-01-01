/* Never infer the audience from a page or UI badge. The endpoint derives it from the session. */
(()=>{"use strict";
if(window.self!==window.top)return;
const by=id=>document.getElementById(id),common=by("beaguHomeNoticeBody"),tier=by("beaguTierNotice"),label=by("beaguTierNoticeLabel"),body=by("beaguTierNoticeBody"),error=by("beaguNoticeError"),section=common?.closest("[data-notice-state]");if(!section||!tier||!label||!body||!error)return;
const endpoint=SUPABASE_URL+"/functions/v1/beagu-notice-audience-v1",key="beagu-level-session-v1",freshMs=30000;let generation=0,controller,pending=null,freshUntil=0,freshToken="",freshLevel=null;
const token=()=>{try{return localStorage.getItem(key)||localStorage.getItem("beagu-member-login-session-v2")||""}catch{return ""}};
function clear(){common.textContent="";body.textContent="";label.textContent="";common.hidden=tier.hidden=error.hidden=true;section.hidden=false;error.textContent="공지사항 확인 중";error.hidden=false;section.dataset.noticeState="loading";}
function invalidate(){++generation;controller?.abort();pending=null;freshUntil=0;freshToken="";freshLevel=null;clear();}
function refresh(force=false){
 if(document.hidden){invalidate();return Promise.resolve();}
 const startToken=token();
 // Share the active read and the briefly fresh DOM only within the same session.
 // Auth changes bypass freshness; no protected response is persisted or replayed.
 if(!force&&pending?.token===startToken)return pending.promise;
 if(!force&&freshToken===startToken&&Date.now()<freshUntil)return Promise.resolve();
 if(force||pending||freshToken!==startToken)invalidate();
 const operation=load();
 const request={token:startToken,promise:operation};pending=request;
 void operation.finally(()=>{if(pending===request)pending=null;});
 return operation;
}
// v2.02.32: 공지 본문의 [회원번호 찾기 →](beagu:member-finder) 같은 안전한 링크 토큰만 버튼으로 바꾼다.
// v2.02.42: 설문 참여 안내 토큰 [설문 참여하러 가기 →](beagu:participate) 는 participate.html 로 이동한다.
// 2027-01-01: 메뉴 안내 토큰 3종 — [학교 검색하기 →](beagu:search) → search.html · [지역·학교비교 열기 →](beagu:compare) → statistics.html · [대상 학교 찾기 →](beagu:schools) → home.html(둘러보기 주제피드).
// 나머지 글자는 그대로 텍스트 노드다(HTML 주입 없음 · 링크가 없으면 예전처럼 textContent).
const NOTICE_LINK=/\[([^\[\]\n]{1,60})\]\((beagu:[a-z-]+)\)/g;
let finderLoader=null;
function openMemberFinder(){if(window.BeaguMemberFinder){try{window.BeaguMemberFinder.open();}catch(_){}return;}if(!finderLoader){finderLoader=document.createElement("script");finderLoader.src="js/beagu-member-finder-v1.js?v=20261230-v202238p";finderLoader.defer=true;finderLoader.setAttribute("data-beagu-member-finder","1");finderLoader.onload=function(){if(window.BeaguMemberFinder)window.BeaguMemberFinder.open();};document.head.appendChild(finderLoader);}else setTimeout(openMemberFinder,120);}
function ensureNoticeLinkStyle(){if(document.getElementById("beaguNoticeLinkStyle"))return;const st=document.createElement("style");st.id="beaguNoticeLinkStyle";st.textContent=".beagu-notice-link{appearance:none;border:0;background:none;padding:0;margin:0;font:inherit;font-weight:800;color:#1d4ed8!important;text-decoration:underline;text-underline-offset:2px;cursor:pointer;display:inline}.beagu-notice-link:focus-visible{outline:2px solid #2563eb;outline-offset:2px}";document.head.appendChild(st);}
function paintNotice(node,text){if(!NOTICE_LINK.test(text)){node.textContent=text;return;}NOTICE_LINK.lastIndex=0;ensureNoticeLinkStyle();const frag=document.createDocumentFragment();let last=0,m;while((m=NOTICE_LINK.exec(text))){if(m.index>last)frag.appendChild(document.createTextNode(text.slice(last,m.index)));const b=document.createElement("button");b.type="button";b.className="beagu-notice-link";b.textContent=m[1];const act=m[2];b.addEventListener("click",()=>{if(act==="beagu:member-finder")openMemberFinder();else if(act==="beagu:participate")location.href="participate.html";else if(act==="beagu:search")location.href="search.html";else if(act==="beagu:compare")location.href="statistics.html";else if(act==="beagu:schools")location.href="home.html";});frag.appendChild(b);last=m.index+m[0].length;}if(last<text.length)frag.appendChild(document.createTextNode(text.slice(last)));node.replaceChildren(frag);}
async function load(){
 const seq=++generation,start=token();controller?.abort();controller=new AbortController();const requestController=controller,signal=requestController.signal;const startedAt=Date.now(),timer=setTimeout(()=>requestController.abort(),10000);clear();
 const current=()=>seq===generation&&token()===start&&!signal.aborted;
 try{
 const headers={apikey:SUPABASE_PUBLISHABLE_KEY,"Content-Type":"application/json"};if(start)headers["X-Beagu-Session"]=start;
 const read=()=>fetch(endpoint,{method:"POST",headers,body:JSON.stringify({action:"public_read"}),cache:"no-store",signal});
 let res=await read();if(signal.aborted)throw Error("notice");if(!current())return;
 // One read-only retry for a transient service failure, within the original deadline.
 // Never retry 429, auth denial, or a revoked/hidden session; share the same flight.
 if(res.status===503&&Date.now()-startedAt<=8500){
  await new Promise(resolve=>setTimeout(resolve,300));
  if(signal.aborted)throw Error("notice");if(!current())return;
  res=await read();if(signal.aborted)throw Error("notice");if(!current())return;
 }
 if(!res.ok)throw Error("notice");const data=await res.json();if(!current())return;
 if(![0,1,2].includes(data.level)||!Array.isArray(data.notices)||(!start&&data.level!==0))throw Error("response");
 const render=(audience,node)=>{const n=data.notices.find(x=>x.audience===audience&&typeof x.body==="string"&&x.body.trim());paintNotice(node,n?.body||"");return !!n;};
 const hasCommon=render("all",common),hasTier=render(String(data.level),body);common.hidden=!hasCommon;tier.hidden=!hasTier;
 if(hasTier){label.textContent="Lv."+data.level+" 공지사항";tier.dataset.level=String(data.level);}
 section.hidden=false;error.textContent=hasCommon||hasTier?"":"등록된 공지사항이 없습니다.";error.hidden=hasCommon||hasTier;section.dataset.noticeState=hasCommon||hasTier?"published":"empty";
 freshToken=start;freshLevel=data.level;freshUntil=Date.now()+freshMs;
 }catch{if(seq!==generation||token()!==start)return;freshUntil=0;clear();error.textContent="공지사항을 확인하지 못했습니다.";error.hidden=false;section.hidden=false;section.dataset.noticeState="unavailable";}finally{clearTimeout(timer)}
}
for(const e of ["beagu:level-state-change","beagu:challenge-access-granted","beagu:challenge-access-revoked"])window.addEventListener(e,()=>void refresh(true));
// Repeated verification of the same audience does not invalidate a fresh read.
// This event can only trigger/skip a read; the endpoint alone selects the audience.
window.addEventListener("beagu:level-state-updated",event=>void refresh(!(event.detail&&event.detail.level===freshLevel&&token()===freshToken)));
window.addEventListener("focus",()=>{if(!document.hidden)void refresh();});
window.addEventListener("pageshow",event=>{if(!document.hidden)void refresh(event.persisted===true);});
window.addEventListener("storage",event=>{if(event.storageArea===localStorage&&(event.key===key||event.key===null))void refresh(true);});
document.addEventListener("visibilitychange",()=>{if(document.hidden)invalidate();else void refresh();});
void refresh();
})();
