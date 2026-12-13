import { parseWorldCupView, mountSchoolWorldCup } from "../js/school-worldcup-ui-v1.mjs";

async function runUITests(){
  let n=0;
  const assert=(ok,label)=>{if(!ok)throw Error("ASSERT: "+label);n++};
  const eq=(a,b,label)=>assert(JSON.stringify(a)===JSON.stringify(b),label);
  const throws=(fn)=>{try{fn()}catch(e){assert(e.message==="INVALID_WORLD_CUP_VIEW","malformed view rejected");return}throw Error("expected malformed view rejection")};
  const card=(id,name)=>({id,name,culture:"합성 문화",work:"합성 환경",life:null});
  const cards=[{...card("type-a","가상 유형 A"),strengthCodes:["small_classes"],concernCodes:["rat_sightings","snake_sightings","water_leaks"],photoKey:"a".repeat(64)},card("type-b","가상 유형 B")];
  const base={catalogStatus:"approved",catalogSize:64,gameId:"game-1",snapshotVersion:"catalog-1"};
  const playing=(completedMatches=0,extra={})=>({...base,status:"playing",completedMatches,cards,...extra});
  const complete=(rewardStatus="awarded",extra={})=>({...base,status:"complete",completedMatches:63,winner:cards[0],rewardStatus,awardedSchools:24,...extra});
  for(const [n0,size,match] of [[0,64,1],[31,64,32],[32,32,1],[47,32,16],[48,16,1],[56,8,1],[60,4,1],[62,2,1]]){
    const p=parseWorldCupView(playing(n0));eq([p.roundSize,p.matchNumber],[size,match],"round boundary "+n0);
  }
  const p=parseWorldCupView(playing(0,{schoolIds:["private"],cards:[{...cards[0],rawAnswer:"private",schoolIds:["private"]},cards[1]]}));
  assert(!("schoolIds" in p)&&!("schoolIds" in p.cards[0])&&!("rawAnswer" in p.cards[0]),"unknown fields discarded");
  assert(Object.isFrozen(p)&&Object.isFrozen(p.cards)&&Object.isFrozen(p.cards[0]),"immutable presentation");
  eq(p.cards[0].concernCodes,["rat_sightings","snake_sightings","water_leaks"],"approved codes retained");
  assert(Object.isFrozen(p.cards[0].concernCodes),"immutable tradeoffs");
  eq(p.cards[0].photoKey,"a".repeat(64),"approved photo reference");
  eq(p.cards[1].photoKey,null,"no fabricated photo");
  for(const photoKey of ["https://example.invalid/photo.webp","../private","//example.invalid/a","a".repeat(63),"A".repeat(64),"a".repeat(64)+"/x",{},123])throws(()=>parseWorldCupView(playing(0,{cards:[{...cards[0],photoKey},cards[1]]})));
  eq(p.cards[1].concernCodes,null,"missing not a zero incident claim");
  const concreteCards=[{...cards[0],strengthCodes:["studyroom_massage_chair","ample_parking","studyroom_ice_dispenser"],concernCodes:["nonparticipant_trip_fee","teachers_day_leave_restriction","external_document_manual_review"]},{...cards[1],strengthCodes:["voluntary_volleyball","electronic_document_only"],concernCodes:["overnight_social_trip_pressure","teachers_day_pizza_pressure","double_parking_moves"]}];
  const concrete=parseWorldCupView(playing(0,{cards:concreteCards}));
  eq(concrete.cards[0].strengthCodes,concreteCards[0].strengthCodes,"concrete strengths retained");
  eq(concrete.cards[0].concernCodes,concreteCards[0].concernCodes,"concrete concerns retained");
  const boundary=parseWorldCupView(playing(0,{cards:[{...cards[0],concernCodes:["senior_personal_navigation_request","junior_unwanted_informal_speech"]},cards[1]]}));
  eq(boundary.cards[0].concernCodes,["senior_personal_navigation_request","junior_unwanted_informal_speech"],"specific interpersonal concerns");
  throws(()=>parseWorldCupView(playing(0,{cards:[{...cards[0],concernCodes:["후배교사가 반말함"]},cards[1]]})));
  throws(()=>parseWorldCupView(playing(0,{cards:[{...cards[0],concernCodes:["친목회 2박3일 제주도"]},cards[1]]})));

  const roleCards=[{...cards[0],strengthCodes:["head_support","admin_office_cooperation"],concernCodes:["head_role_imbalance","management_abuse","colleague_noncooperation"]},{...cards[1],strengthCodes:["student_support_team","support_staff_cooperation"],concernCodes:["admin_office_work_shifting","support_staff_work_shifting","student_classroom_disruption"]}];
  const roles=parseWorldCupView(playing(0,{cards:roleCards}));
  eq(roles.cards[0].concernCodes,roleCards[0].concernCodes,"role concerns retained");
  eq(roles.cards[1].strengthCodes,roleCards[1].strengthCodes,"role strengths retained");
  for(const badRole of ["물부장","빌런동료","갑질관리자"])throws(()=>parseWorldCupView(playing(0,{cards:[{...cards[0],concernCodes:[badRole]},cards[1]]})));
  for(const concernCodes of [["raw private comment"],["rat_sightings","rat_sightings"],["rat_sightings","snake_sightings","water_leaks","pest_problems"],["small_classes"],"rat_sightings",["__proto__"],[null]])throws(()=>parseWorldCupView(playing(0,{cards:[{...cards[0],concernCodes},cards[1]]})));
  eq(parseWorldCupView({status:"unavailable",cards}).status,"unavailable","unavailable omits data");
  eq(parseWorldCupView(complete("pending")).awardedSchools,null,"unconfirmed amount discarded");
  for(const v of [null,playing(0,{catalogSize:63}),playing(0,{catalogStatus:"draft"}),playing(-1),playing(63),playing(1.5),playing(0,{cards:[cards[0],cards[0]]}),playing(0,{cards:[cards[0]]}),playing(0,{cards:[{...cards[0],culture:""},cards[1]]}),playing(0,{cards:[{...cards[0],work:"a".repeat(161)},cards[1]]}),playing(0,{gameId:"<script>"}),complete("awarded",{awardedSchools:0}),complete("awarded",{awardedSchools:10001}),complete("unknown"),complete("pending",{completedMatches:62})])throws(()=>parseWorldCupView(v));
  class El{
    constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.attributes={};this.listeners={};this.disabled=false;this._text=""}
    set textContent(s){this._text=String(s);this.children=[]}get textContent(){return this._text+this.children.map(c=>c.textContent).join("")}
    append(...els){this.children.push(...els)}replaceChildren(...els){this._text="";this.children=els}
    setAttribute(k,v){this.attributes[k]=String(v)}addEventListener(k,fn){this.listeners[k]=fn}
    focus(){this.ownerDocument.focused=this}click(){return this.disabled?undefined:this.listeners.click?.()}
  }
  const makeRoot=()=>{const doc={createElement:t=>new El(t,doc)};return new El("div",doc)};
  const all=(e,pred)=>[...(pred(e)?[e]:[]),...e.children.flatMap(c=>all(c,pred))];
  const buttons=e=>all(e,x=>x.tagName==="button");
  const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
  let opens=0,picks=[],openResult=playing(),pickResult=playing(1,{cards:roleCards});
  const root=makeRoot(),ui=mountSchoolWorldCup(root,{open:()=>{opens++;return Promise.resolve(openResult)},choose:x=>{picks.push(x);return Promise.resolve(pickResult)}});
  assert(root.textContent.includes("최고의 학교, 이상형 월드컵"),"official game title");
  assert(root.textContent.includes("Lv.2 인증 후"),"locked initial");eq(buttons(root).length,0,"no initial buttons");eq(opens,0,"no unauth calls");
  ui.setAccess(1,"epoch-1");eq(buttons(root).length,0,"Lv1 locked");
  ui.setAccess(2,"epoch-2");assert(root.textContent.includes("이상형 월드컵 시작하기"),"ready after access");
  await buttons(root)[0].click();eq(opens,1,"open once");eq(buttons(root).length,2,"two choices");
  assert(root.textContent.includes("자료 없음"),"missing not imputed");
  assert(root.textContent.includes("64강 · 1/32"),"round rendered");
  const photos=all(root,x=>x.tagName==="img");eq(photos.length,1,"only catalog photo requested");
  eq(photos[0].attributes.src,"/assets/school-worldcup/"+"a".repeat(64)+".webp","same origin content-addressed asset");
  assert(photos[0].hidden,"photo hidden until loaded");photos[0].listeners.load();assert(!photos[0].hidden,"successful photo displayed");
  photos[0].listeners.error();assert(photos[0].hidden&&root.textContent.includes("대표 이미지를 불러오지 못했습니다."),"photo error fallback");
  assert(root.textContent.includes("유형 대표 이미지 · 예시"),"illustration label");
  for(const label of ["좋은 점","나쁜 점","쥐 출현","뱀 출현","천장·벽체 누수","확인된 자료 없음"])assert(root.textContent.includes(label),"tradeoff label "+label);
  assert(!root.textContent.includes("학교의 우열이 아니라 나에게 잘 맞는 근무환경을 선택합니다."),"deleted caption stays removed");
  const stale=buttons(root)[1];await buttons(root)[0].click();
  eq(picks,[{gameId:"game-1",snapshotVersion:"catalog-1",expectedMatch:0,typeId:"type-a"}],"minimal choice payload");
  await stale.click();eq(picks.length,1,"stale choice ignored");
  assert(root.textContent.includes("64강 · 2/32"),"next progress");
  for(const label of ["부장 업무·책임의 불균형","관리자 갑질·부당한 지시","동료의 업무 비협조","행정직 업무의 교사 전가","공무직 업무의 교사 전가","수업 방해·학생지도 대응 부담","책임을 다하고 지원하는 부장교사","학생지도 공동 대응 및 지원"])assert(root.textContent.includes(label),"specific role tradeoff "+label);
  assert(!root.textContent.includes("빌런동료")&&!root.textContent.includes("물부장"),"no personal slang labels");
  assert(root.ownerDocument.focused?.tagName==="h2","focus next question");
  ui.setAccess(0,"epoch-3");assert(!root.textContent.includes("가상 유형"),"clear on loss of access");
  eq(buttons(root).length,0,"no controls after downgrade");
  ui.setAccess(2,"epoch-4");openResult={status:"unavailable"};await buttons(root)[0].click();
  assert(root.textContent.includes("준비되지 않았습니다"),"catalog unavailable");eq(picks.length,1,"no unauthorized play");
  openResult=playing(62);await buttons(root)[0].click();pickResult=complete("pending");
  await buttons(root)[0].click();assert(root.textContent.includes("지급 확인 중"),"no false payout");assert(!root.textContent.includes("24개 학교"),"unconfirmed count hidden");
  openResult=complete();await buttons(root)[0].click();assert(root.textContent.includes("24개 학교에 트로피가 지급되었습니다"),"confirmed payout only");
  assert(root.textContent.includes("천장·벽체 누수"),"winner tradeoffs retained");
  eq(all(root,x=>x.tagName==="img").length,1,"winner image retained");
  eq(buttons(root).length,0,"no accidental replay");assert(root.textContent.includes("개인 포인트는 지급되지 않습니다"),"no personal reward");
  ui.setAccess(2,"epoch-5");assert(!root.textContent.includes("24개"),"new session clears result");
  openResult=playing();await buttons(root)[0].click();pickResult=playing(3);await buttons(root)[0].click();assert(root.textContent.includes("진행 상태를 확인하지 못했습니다"),"invalid transition fails closed");
  assert(!root.textContent.includes("가상 유형"),"bad transition clears cards");
  openResult=playing(1);await buttons(root)[0].click();assert(root.textContent.includes("2/32"),"authoritative resume");
  ui.destroy();eq(root.children.length,0,"destroy removes DOM");
  const r2=makeRoot(),d=deferred(),u2=mountSchoolWorldCup(r2,{open:()=>d.promise,choose:()=>playing(1)});
  u2.setAccess(2,"epoch-a");const inflight=buttons(r2)[0].click();u2.setAccess(0,"epoch-b");d.resolve(playing());await inflight;assert(r2.textContent.includes("Lv.2 인증 후")&&!r2.textContent.includes("가상 유형"),"late response after downgrade discarded");
  const r3=makeRoot(),dd=deferred(),u3=mountSchoolWorldCup(r3,{open:()=>playing(),choose:()=>dd.promise});
  u3.setAccess(2,"epoch-a");await buttons(r3)[0].click();const click=buttons(r3)[0].click();assert(buttons(r3).every(b=>b.disabled),"busy disables both choices");u3.setAccess(2,"epoch-b");dd.resolve(playing(1));await click;assert(r3.textContent.includes("시작하기")&&!r3.textContent.includes("가상 유형"),"late choice after session switch discarded");
  return n;
}

console.log("School World Cup UI: "+await runUITests()+" assertions passed (isolated mock DOM; not browser)");
