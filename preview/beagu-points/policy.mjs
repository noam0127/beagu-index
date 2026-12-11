// DEV-0762: isolated in-memory simulation only. No production auth, DB, network or real value.
export function createPointSandbox({authorize,verifyEvent,clock,issuanceLimit=1000000}={}) {
  // In-memory reference implementation, never an authoritative production wallet.
  const rules=Object.freeze({
    referral_auth:[100,"홍보",1],referral_return:[200,"홍보",1],referral_survey:[700,"홍보",1],first_school:[300,"홍보",1],promotion_content:[300,"홍보",1],
    annual_survey:[500,"참여",1],optional_survey:[20,"참여",1],flash_survey:[30,"참여",1],question_accepted:[100,"참여",1],
    tweet:[10,"참여",3],comment:[5,"참여",3],experience:[50,"참여",3],answer_accepted:[100,"참여",3],data_correction:[100,"참여",1],research_material:[300,"참여",1],
    level3_first:[20,"이용",3],active_day:[5,"이용",1],comparison:[5,"이용",1],ai_complete:[5,"이용",1],report_read:[5,"이용",1],game_complete:[5,"이용",1]
  });
  const catalog=Object.freeze({badge_frame:Object.freeze({name:"회원증 테두리",price:500,enabled:true}),game_outfit:Object.freeze({name:"게임 의상",price:1500,enabled:true}),title_style:Object.freeze({name:"특별 칭호",price:3000,enabled:true}),ebook:Object.freeze({name:"전자책 (검토 중)",price:4900,enabled:false})});
  const accounts=new Map(),events=new Map(),referrals=new Map(),commands=new Map();
  let issued=0;
  const validId=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,120}$/.test(v);
  const fail=reason=>({ok:false,reason});
  function timeKey(){
    const n=typeof clock==="function"?clock():NaN;
    if(!Number.isSafeInteger(n)||n<0||n>8640000000000000-32400000) return null;
    const d=new Date(n+32400000);
    const day=d.toISOString().slice(0,10);
    const weekDay=d.getUTCDay()||7;d.setUTCDate(d.getUTCDate()-weekDay+1);
    return {day,month:day.slice(0,7),year:day.slice(0,4),week:d.toISOString().slice(0,10)};
  }
  function actor(session,min=1){
    const a=typeof authorize==="function"?authorize(session):null;
    return a&&a.active===true&&a.unique===true&&validId(a.memberId)&&Number.isInteger(a.level)&&a.level>=min&&a.level<=3?a:null;
  }
  function account(id){
    let a=accounts.get(id);
    if(!a){a={balance:0,lifetime:0,byCategory:{"홍보":0,"참여":0,"이용":0},rows:[],goal:null,items:new Set()};accounts.set(id,a);}
    return a;
  }
  function publicAccount(a){return {balance:a.balance,lifetime:a.lifetime,byCategory:{...a.byCategory},items:[...a.items],goal:a.goal,history:a.rows.map(r=>({...r}))};}
  function sum(a,filter){return a.rows.reduce((s,r)=>s+(r.type==="earn"&&filter(r)?r.points:0),0);}
  function award(session,evidenceToken){
    const a=actor(session),t=timeKey();if(!a)return fail("IDENTITY_REQUIRED");if(!t)return fail("CLOCK_UNAVAILABLE");
    const p=typeof verifyEvent==="function"?verifyEvent(evidenceToken,a.memberId):null;
    if(!p||p.verified!==true||p.memberId!==a.memberId||!Object.hasOwn(rules,p.kind)||!validId(p.sourceId))return fail("UNVERIFIED_EVENT");
    const [points,category,min]=rules[p.kind];
    if(a.level<min)return fail("LEVEL_REQUIRED");
    const k=p.kind,m=a.memberId;let eventKey=JSON.stringify([m,k,p.sourceId]),referral=null;
    if(k.startsWith("referral_")){
      if(!validId(p.subjectId)||p.subjectId===m||p.newEligible!==true)return fail("REFERRAL_INELIGIBLE");
      referral=referrals.get(p.subjectId);
      if(referral&&referral.memberId!==m)return fail("REFERRAL_ALREADY_ATTRIBUTED");
      const order=["referral_auth","referral_return","referral_survey"];
      const step=order.indexOf(k);
      eventKey=JSON.stringify([k,p.subjectId]);
      if(!events.has(eventKey)&&step>0&&(!referral||!referral.steps.has(order[step-1])))return fail("REFERRAL_STAGE_REQUIRED");
    }
    if(k==="first_school"){
      if(!validId(p.schoolId)||p.firstValid!==true||p.year!==t.year||!validId(p.subjectId))return fail("INVALID_SCHOOL_PROOF");
      const r=referrals.get(p.subjectId);
      if(!r||r.memberId!==m||!r.steps.has("referral_survey"))return fail("REFERRAL_STAGE_REQUIRED");
      eventKey=JSON.stringify([k,p.schoolId,p.year]);
    }
    if(k==="annual_survey"){if(p.year!==t.year)return fail("INVALID_YEAR");eventKey=JSON.stringify([m,k,p.year]);}
    if(k==="optional_survey"){if(p.year!==t.year||!validId(p.groupId))return fail("INVALID_GROUP");eventKey=JSON.stringify([m,k,p.year,p.groupId]);}
    if(k==="flash_survey"){
      if(!validId(p.questionId)||!["yes","no","unknown"].includes(p.answer))return fail("INVALID_RESPONSE");
      eventKey=JSON.stringify([m,"question_response",p.questionId]);
    }
    if(k==="comment"||k==="experience"){
      if(p.ownContent===true)return fail("SELF_RESPONSE");
      eventKey=JSON.stringify([m,"community_response",p.sourceId]);
      if(p.questionId!==undefined){if(!validId(p.questionId))return fail("INVALID_QUESTION");eventKey=JSON.stringify([m,"question_response",p.questionId]);}
    }
    if(k==="answer_accepted"&&(!validId(p.answerId)||p.independentReview!==true))return fail("REVIEW_REQUIRED");
    if(k==="answer_accepted")eventKey=JSON.stringify([m,k,p.answerId]);
    if(["promotion_content","question_accepted","data_correction","research_material"].includes(k)&&p.independentReview!==true)return fail("REVIEW_REQUIRED");
    if(k==="level3_first")eventKey=JSON.stringify([m,k]);
    if(["active_day","game_complete"].includes(k))eventKey=JSON.stringify([m,k,t.day]);
    if(["comparison","ai_complete","report_read"].includes(k))eventKey=JSON.stringify([m,k,t.week]);
    const previous=events.get(eventKey);
    if(previous)return previous.memberId===m?{ok:true,duplicate:true,points:0}:fail("EVENT_ALREADY_CLAIMED");
    const w=account(m);
    if(k==="flash_survey"&&sum(w,r=>r.kind===k&&r.day===t.day)+points>90)return fail("FLASH_DAILY_CAP");
    if(k==="optional_survey"&&sum(w,r=>r.kind===k&&r.day===t.day)+points>100)return fail("OPTIONAL_DAILY_CAP");
    if(category==="참여"&&!["annual_survey","data_correction","research_material"].includes(k)&&sum(w,r=>r.category==="참여"&&!["annual_survey","data_correction","research_material"].includes(r.kind)&&r.day===t.day)+points>150)return fail("PARTICIPATION_DAILY_CAP");
    if(category==="이용"&&sum(w,r=>r.category===category&&r.month===t.month)+points>300)return fail("USAGE_MONTHLY_CAP");
    if(!Number.isSafeInteger(issuanceLimit)||issuanceLimit<0||issued+points>issuanceLimit)return fail("ISSUANCE_CAP");
    if(!Number.isSafeInteger(w.balance+points)||!Number.isSafeInteger(w.lifetime+points))return fail("BALANCE_OVERFLOW");
    const row={type:"earn",kind:k,category,points,day:t.day,month:t.month,policy:"2.1-preview"};
    w.rows.push(row);w.balance+=points;w.lifetime+=points;w.byCategory[category]+=points;issued+=points;
    events.set(eventKey,{memberId:m});
    if(k.startsWith("referral_")){if(!referral){referral={memberId:m,steps:new Set()};referrals.set(p.subjectId,referral);}referral.steps.add(k);}
    return {ok:true,duplicate:false,points,balance:w.balance};
  }
  function snapshot(session){const a=actor(session);return a?{ok:true,...publicAccount(account(a.memberId))}:fail("IDENTITY_REQUIRED");}
  function setGoal(session,sku){
    const a=actor(session);if(!a)return fail("IDENTITY_REQUIRED");
    if(sku!==null&&(!Object.hasOwn(catalog,sku)||catalog[sku].enabled!==true))return fail("ITEM_UNAVAILABLE");
    const w=account(a.memberId);w.goal=sku;return goal(session);
  }
  function goal(session){
    const a=actor(session);if(!a)return fail("IDENTITY_REQUIRED");
    const w=account(a.memberId),item=w.goal?catalog[w.goal]:null;
    return {ok:true,label:"아이템 교환 목표",sku:w.goal,name:item?.name??null,target:item?.price??null,remaining:item?Math.max(0,item.price-w.balance):null,progress:item?Math.min(100,Math.floor(100*w.balance/item.price)):null};
  }
  function spend(session,sku,requestId){
    const a=actor(session),t=timeKey();if(!a)return fail("IDENTITY_REQUIRED");if(!t)return fail("CLOCK_UNAVAILABLE");
    if(!validId(requestId)||typeof sku!=="string")return fail("INVALID_REQUEST");
    const key=JSON.stringify([a.memberId,requestId]),old=commands.get(key);
    if(old)return old.sku===sku?{ok:true,duplicate:true,points:0}:fail("REQUEST_CONFLICT");
    if(!Object.hasOwn(catalog,sku)||!catalog[sku].enabled)return fail("ITEM_UNAVAILABLE");
    const w=account(a.memberId),item=catalog[sku];
    if(w.items.has(sku))return fail("ALREADY_OWNED");if(w.balance<item.price)return fail("INSUFFICIENT_POINTS");
    w.balance-=item.price;w.items.add(sku);w.rows.push({type:"spend",sku,points:-item.price,day:t.day,month:t.month,policy:"2.1-preview"});commands.set(key,{sku});
    if(w.goal===sku)w.goal=null;
    return {ok:true,duplicate:false,points:-item.price,balance:w.balance};
  }
  return Object.freeze({award,snapshot,setGoal,goal,spend,listItems:()=>Object.entries(catalog).map(([sku,v])=>({sku,...v}))});
}
