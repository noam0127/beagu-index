/* School picker shared by both arcade games. No raw survey percentages are shown. */
(function(){
"use strict";
const API="https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/arcade-leaderboard";
const difficultyLabels={easy:"EASY",normal:"NORMAL",hard:"HARD",very_hard:"VERY HARD",extreme:"EXTREME"};
// Only the public school_id is kept, for this tab session, so the chosen
// school survives entry -> lobby -> computer-duel navigation and reloads.
// No survey data, difficulty, or eligibility is stored; every restore is
// revalidated by the server through select().
const STORAGE_KEY="beagu-arcade-school-id";
const SCHOOL_ID=/^[A-Z0-9]{7}$/;
function storedSchoolId(){
 try{const id=window.sessionStorage?.getItem(STORAGE_KEY);return SCHOOL_ID.test(id||"")?id:null;}
 catch{return null;}
}
function storeSchoolId(id){
 try{
  if(SCHOOL_ID.test(id||""))window.sessionStorage?.setItem(STORAGE_KEY,id);
  else window.sessionStorage?.removeItem(STORAGE_KEY);
 }catch{}
}
const requestCache=new Map(); // public suggestions and server-approved difficulty only
function cachedRequest(path){
 const item=requestCache.get(path);
 if(item&&item.expires>Date.now())return item.promise;
 if(item)requestCache.delete(path);
 return null;
}

const isSafe=s=>typeof s==="string" && s.length>0;
function make(tag,cls,label){const el=document.createElement(tag);if(cls)el.className=cls;if(label!==undefined)el.textContent=label;return el;}
class ArcadeSchoolPicker{
 constructor(mount){
  this.mount=typeof mount==="string"?document.querySelector(mount):mount;
  if(!this.mount)throw new Error("school picker mount unavailable");
  this.selected=null;this.locked=false;this.recommendBusy=false;this.recommendControls=new Set();this.onChange=null;this.onRequestChange=null;this.serial=0;this.timer=null;
  const heading=make("div","arcade-school-heading","학교를 선택하세요");
  // 2023~2026년 자료 기준은 서버에서 검증합니다.
  this.input=make("input","arcade-school-input");
  this.input.type="search";this.input.placeholder="학교명 검색";this.input.maxLength=30;this.input.autocomplete="off";
  this.input.setAttribute("aria-label","학교명 검색");this.input.setAttribute("aria-controls","arcade-school-results");
  this.results=make("div","arcade-school-results");this.results.id="arcade-school-results";
  this.changeButton=make("button","arcade-school-change","⏹ 정지 · 학교 변경");
  this.changeButton.type="button";this.changeButton.hidden=true;
  this.changeButton.addEventListener("click",()=>{
   if(typeof this.onRequestChange==="function")this.onRequestChange();
   else this.resetForChange();
  });
  this.status=make("p","arcade-school-status","");
  this.status.setAttribute("role","status");this.status.setAttribute("aria-live","polite");
  this.mount.classList.add("arcade-school-picker");
  this.surveyLink=make("a","arcade-school-survey","📝 2026년 배구지수 조사 참여하기");
  this.surveyLink.href="/go/survey/";
  this.surveyLink.target="_blank";this.surveyLink.rel="noopener noreferrer";
  this.surveyLink.hidden=true;
  this.mount.append(heading,this.input,this.changeButton,this.results,this.status,this.surveyLink,make("p","beagu-survey-limit","게임 속 상황과 난이도는 실제 학교의 근무환경이나 특정 교직원의 행동을 재현·평가한 결과가 아닙니다."));
  this.input.addEventListener("input",()=>{this.clear();clearTimeout(this.timer);this.timer=setTimeout(()=>this.search(),250);});
  this.input.addEventListener("keydown",event=>{
   if(event.isComposing)return; // Korean IME candidate keys belong to the input.
   if(event.key==="ArrowDown"){
    const first=this.results.querySelector(".arcade-school-option");
    if(first){event.preventDefault();first.focus({preventScroll:true});first.scrollIntoView({block:"nearest"});}
   }else if(event.key==="Escape"&&this.results.childElementCount){
    event.preventDefault();this.results.replaceChildren();
   }
  });
  this.results.addEventListener("keydown",event=>{
   if(event.isComposing)return;
   const options=[...this.results.querySelectorAll(".arcade-school-option")];
   const index=options.indexOf(document.activeElement);
   if(index<0)return;
   const move=next=>{event.preventDefault();const el=options[next];if(el){el.focus({preventScroll:true});el.scrollIntoView({block:"nearest"});}};
   if(event.key==="ArrowDown")move(Math.min(index+1,options.length-1));
   else if(event.key==="ArrowUp"){if(index===0){event.preventDefault();this.input.focus({preventScroll:true});}else move(index-1);}
   else if(event.key==="Home")move(0);
   else if(event.key==="End")move(options.length-1);
   else if(event.key==="Escape"){event.preventDefault();this.results.replaceChildren();this.input.focus({preventScroll:true});}
  });
  // An explicit ?school_id= link wins over the tab-session choice.
  const target=new URLSearchParams(window.location?.search||"").get("school_id");
  const restore=SCHOOL_ID.test(target||"")?target:storedSchoolId();
  if(restore)setTimeout(()=>{if(this.serial===0&&!this.locked)void this.select({school_id:restore},{restore:true});},0);
 }
 clear(){
  this.serial++;this.recommendBusy=false;this.syncRecommendControls();this.selected=null;delete this.mount.dataset.schoolId;this.changeButton.hidden=true;this.surveyLink.hidden=true;this.results.replaceChildren();this.status.textContent="";
  if(typeof this.onChange==="function")this.onChange(null);
 }
 focus(scrollBlock="nearest"){
  // Minimal scroll: never jump when the picker is already visible, and
  // never leave keyboard focus on an off-screen input. Callers that have
  // just scrolled the picker into place pass "none" to avoid a second jump.
  if(scrollBlock!=="none")this.mount.scrollIntoView?.({block:scrollBlock});
  this.input.focus({preventScroll:true});
 }
 resetForChange(){
  storeSchoolId(null); // Changing school is an explicit reset of the kept choice.
  this.setLocked(false);clearTimeout(this.timer);
  this.input.value="";this.clear();
  this.status.textContent="";
  this.focus();
 }
 setLocked(value){this.locked=Boolean(value);if(this.locked){this.serial++;this.recommendBusy=false;}this.syncRecommendControls();this.input.disabled=this.locked;this.results.hidden=this.locked;this.changeButton.textContent=this.locked?"⏹ 학교 변경":"🏫 학교 변경";}
 async request(path){
  const cached=cachedRequest(path);
  if(cached)return cached;
  // Cache is a display optimization only. Game start and scoring always
  // revalidate eligibility server-side; no protected survey rows are stored.
  const ttl=path.startsWith("?schools=")?90000:30000;
  const promise=fetch(API+path,{cache:"no-store",headers:{"Accept":"application/json"}})
   .then(async response=>{
    if(!response.ok)throw new Error("school_api_"+response.status);
    return response.json();
   });
  requestCache.set(path,{expires:Date.now()+ttl,promise});
  if(requestCache.size>50)requestCache.delete(requestCache.keys().next().value);
  try{return await promise}
  catch(error){requestCache.delete(path);throw error}
 }
 async search(){
  if(this.locked)return;
  const q=this.input.value.trim();const ticket=++this.serial;
  if(q.length<2){this.results.replaceChildren();return;}
  this.status.textContent="학교 검색 중…";
  const perfStarted=performance.now();let perfSucceeded=false;
  try{
   const data=await this.request("?schools="+encodeURIComponent(q));
   if(ticket!==this.serial||this.locked)return;
   this.results.replaceChildren();
   const schools=Array.isArray(data.schools)?data.schools:[];
   perfSucceeded=true;
   if(!schools.length){this.status.textContent="검색 결과가 없습니다. 학교명을 다시 확인해 주세요.";return;}
   this.status.textContent="";
   for(const school of schools){
    if(!isSafe(school.school_id)||!isSafe(school.school_name))continue;
    const btn=make("button","arcade-school-option",school.school_name+" · "+(school.sido_standard||""));
    btn.type="button";
    // Desktop hover/keyboard focus can warm a single possible choice;
    // the subsequent click reuses the same in-flight request.
    let prefetchTimer=null;
    const prefetch=()=>{
      clearTimeout(prefetchTimer);
      prefetchTimer=setTimeout(()=>{
        if(!this.locked&&ticket===this.serial)
          void this.request("?school_id="+encodeURIComponent(school.school_id)).catch(()=>{});
      },180);
    };
    btn.addEventListener("pointerenter",prefetch);
    btn.addEventListener("focus",prefetch);
    btn.addEventListener("pointerleave",()=>clearTimeout(prefetchTimer));
    btn.addEventListener("blur",()=>clearTimeout(prefetchTimer));
    btn.addEventListener("click",()=>this.select(school));
    this.results.append(btn);
   }
  }catch(e){if(ticket===this.serial)this.status.textContent="학교 검색 연결에 실패했습니다. 다시 검색해 주세요.";}
  finally{if(ticket===this.serial&&!this.locked)
   window.BeaguPerf?.record('school_search',performance.now()-perfStarted,perfSucceeded);}
 }
 async select(record,options={}){
  if(this.locked)return;
  // Selecting removes the focused result button; remember to restore
  // focus instead of dropping it to <body>. Restores never steal focus.
  const refocus=!options.restore&&this.results.contains(document.activeElement);
  const ticket=++this.serial;this.recommendBusy=false;this.syncRecommendControls();
  this.status.textContent="선택 학교에 적용할 게임 난이도 확인 중…";
  const perfStarted=performance.now();let perfSucceeded=false;
  try{
   const data=await this.request("?school_id="+encodeURIComponent(record.school_id));
   if(ticket!==this.serial||this.locked)return;
   const school=data.school;
   if(!school||String(school.school_id)!==String(record.school_id)||!isSafe(school.school_name)||typeof school.eligible!=="boolean"||
      (school.eligible&&!["easy","normal","hard","very_hard","extreme"].includes(school.difficulty)))throw new Error("invalid_school");
   this.applySchool(school);
   if(refocus)this.input.focus({preventScroll:true});
   perfSucceeded=true;
  }catch(e){if(ticket===this.serial)this.status.textContent="학교 확인 실패. 다시 선택해 주세요.";}
  finally{if(ticket===this.serial&&!this.locked)
   window.BeaguPerf?.record('school_selection',performance.now()-perfStarted,perfSucceeded);}
 }
 applySchool(school){
  this.selected=school;
  storeSchoolId(school.school_id);
  this.mount.dataset.schoolId=String(school.school_id);
  this.changeButton.hidden=false;
  this.surveyLink.hidden=school.eligible===true;
  this.input.value=school.school_name+" · "+(school.region||"");
  this.results.replaceChildren();
  if(school.eligible){
   this.status.textContent="✅ "+school.school_name+" · 게임 난이도 "+difficultyLabels[school.difficulty];
  }else{
   this.status.textContent="🔒 조사 자료 없음 · 2026 조사 참여";
  }
  if(typeof this.onChange==="function")this.onChange(school);

 }
 syncRecommendControls(){
  for(const control of this.recommendControls){
   if(!control.isConnected){this.recommendControls.delete(control);continue;}
   control.disabled=this.locked||this.recommendBusy;
  }
 }
 attachRecommendation(row){
  row.classList.add("arcade-school-action-row");
  const select=make("select","arcade-school-recommend");select.setAttribute("aria-label","게임 난이도별 학교 선택");
  const first=make("option","","🎲 게임 난이도별 선택");first.value="";select.append(first);
  for(const [value,label] of Object.entries(difficultyLabels)){const option=make("option","",label);option.value=value;select.append(option);}
  const note=make("span","arcade-school-recommend-status","");note.setAttribute("role","status");note.hidden=true;
  row.append(select,note);this.recommendControls.add(select);select.disabled=this.locked||this.recommendBusy;
  select.addEventListener("change",async()=>{const tier=select.value;if(!Object.hasOwn(difficultyLabels,tier))return;select.value="";await this.recommend(tier,note);});
  return select;
 }
 async recommend(tier,note){
  if(this.locked||this.recommendBusy||!Object.hasOwn(difficultyLabels,tier))return;
  clearTimeout(this.timer);const ticket=++this.serial;this.recommendBusy=true;this.syncRecommendControls();
  const status=value=>{if(note){note.textContent=value;note.hidden=!value;}this.status.textContent=value;};
  status("게임 난이도 "+difficultyLabels[tier]+" 적용 학교 찾는 중…");
  try{
   const response=await fetch(API+"?recommend="+encodeURIComponent(tier),{cache:"no-store",headers:{"Accept":"application/json"}});
   if(response.status===400||response.status===404)throw Error("recommend_endpoint_unavailable");
   if(!response.ok)throw Error("recommend_failed");
   const data=await response.json();if(ticket!==this.serial||this.locked)return;
   if(!data||!Object.hasOwn(data,"school"))throw Error("recommend_endpoint_unavailable");
   const school=data.school;
   if(!school){status("추천 학교를 찾지 못했습니다. 다시 시도해 주세요.");return;}
   if(!isSafe(school.school_id)||!isSafe(school.school_name)||school.eligible!==true||school.difficulty!==tier)throw Error("invalid_recommendation");
   this.applySchool(school);if(note){note.textContent="";note.hidden=true;}
  }catch(error){if(ticket===this.serial&&!this.locked)status(error.message==="recommend_endpoint_unavailable"?"학교 추천 서버 준비 중 · 학교명으로 직접 검색해 주세요.":"학교 추천 연결 실패 · 다시 시도해 주세요.");}
  finally{if(ticket===this.serial){this.recommendBusy=false;this.syncRecommendControls();}}
 }
 get(){return this.selected;}
}
window.ArcadeSchoolPicker=ArcadeSchoolPicker;
})();