import { createPointSandbox } from "../preview/beagu-points/policy.mjs";
function runTests(createPointSandbox){
  let now=Date.parse("2026-12-12T01:00:00+09:00"),proof=new Map(),tests=0;
  const actors={one:{memberId:"a",level:1,active:true,unique:true},two:{memberId:"a",level:2,active:true,unique:true},three:{memberId:"a",level:3,active:true,unique:true},other:{memberId:"b",level:1,active:true,unique:true},guest:{memberId:"g",level:0,active:true,unique:true},shared:{memberId:"s",level:1,active:true,unique:false},revoked:{memberId:"a",level:3,active:false,unique:true}};
  const auth=s=>actors[s],make=limit=>createPointSandbox({authorize:auth,verifyEvent:id=>proof.get(id),clock:()=>now,issuanceLimit:limit});
  let w=make(100000);
  function expect(actual,expected,label){if(actual!==expected)throw Error(label+": "+JSON.stringify(actual)+" != "+JSON.stringify(expected));tests++;}
  function grant(session,kind,id,extra={},member="a"){proof.set(id,{verified:true,memberId:member,kind,sourceId:id,...extra});return w.award(session,id);}
  expect(w.snapshot("guest").reason,"IDENTITY_REQUIRED","guest denied");expect(w.snapshot("shared").reason,"IDENTITY_REQUIRED","shared denied");expect(w.snapshot("revoked").reason,"IDENTITY_REQUIRED","revoked denied");
  expect(w.award("one","forged").reason,"UNVERIFIED_EVENT","unknown proof");expect(grant("one","tweet","t1").reason,"LEVEL_REQUIRED","level gate");
  expect(grant("one","annual_survey","y",{year:"2026"}).points,500,"annual");expect(grant("one","annual_survey","y2",{year:"2026"}).duplicate,true,"annual unique");
  for(const [i,answer] of ["yes","no","unknown"].entries())expect(grant("one","flash_survey","f"+i,{questionId:"q"+i,answer}).points,30,"equal answer");
  expect(grant("one","flash_survey","f0b",{questionId:"q0",answer:"no"}).duplicate,true,"same question");
  expect(grant("one","flash_survey","f4",{questionId:"q4",answer:"yes"}).reason,"FLASH_DAILY_CAP","daily cap");
  expect(grant("three","comment","c1",{questionId:"q0"}).duplicate,true,"cross-channel dedupe");
  expect(grant("three","comment","self",{ownContent:true}).reason,"SELF_RESPONSE","self comment");
  expect(grant("one","referral_survey","r0",{subjectId:"new1",newEligible:true}).reason,"REFERRAL_STAGE_REQUIRED","sequence");
  expect(grant("one","referral_auth","r1",{subjectId:"a",newEligible:true}).reason,"REFERRAL_INELIGIBLE","self referral");
  expect(grant("one","referral_auth","r2",{subjectId:"new1",newEligible:true}).points,100,"new authentication");
  expect(grant("other","referral_auth","r3",{subjectId:"new1",newEligible:true},"b").reason,"REFERRAL_ALREADY_ATTRIBUTED","no stolen attribution");
  expect(grant("two","referral_return","r4",{subjectId:"new1",newEligible:true}).points,200,"return");
  expect(grant("three","referral_survey","r5",{subjectId:"new1",newEligible:true}).points,700,"conversion");
  expect(grant("three","referral_survey","r6",{subjectId:"new1",newEligible:true}).duplicate,true,"global conversion unique");
  expect(grant("three","first_school","school",{schoolId:"sch",subjectId:"new1",year:"2026",firstValid:true}).points,300,"new school");
  expect(grant("one","game_complete","g1").points,5,"game");expect(grant("three","game_complete","g2").duplicate,true,"all games daily");
  expect(grant("one","active_day","d1").points,5,"usage");expect(grant("one","active_day","d2").duplicate,true,"daily usage");
  expect(grant("one","comparison","cp1").points,5,"comparison");expect(grant("two","comparison","cp2").duplicate,true,"weekly comparison");
  expect(grant("three","level3_first","lv3").points,20,"first promotion");expect(grant("three","level3_first","lv3again").duplicate,true,"first only");
  expect(w.snapshot("one").balance,1925,"balance");expect(w.snapshot("three").balance,1925,"same identity on upgrade");expect(w.snapshot("other").balance,0,"account isolation");
  expect(w.goal("one").label,"아이템 교환 목표","goal label");expect(w.goal("one").target,null,"no default ebook");
  expect(w.setGoal("one","ebook").reason,"ITEM_UNAVAILABLE","real item disabled");expect(w.setGoal("one","title_style").remaining,1075,"goal remaining");
  expect(w.spend("one","title_style","buy0").reason,"INSUFFICIENT_POINTS","no negative");
  expect(w.setGoal("one","badge_frame").progress,100,"goal completion");expect(w.spend("one","badge_frame","buy1").balance,1425,"spend");
  expect(w.spend("two","badge_frame","buy1").duplicate,true,"purchase retry");expect(w.spend("three","game_outfit","buy1").reason,"REQUEST_CONFLICT","request conflict");
  expect(w.spend("one","badge_frame","buy2").reason,"ALREADY_OWNED","unique item");
  expect(w.snapshot("one").lifetime,1925,"lifetime preserved");expect(w.goal("one").sku,null,"purchased goal cleared");expect(w.spend("other","ebook","buy3").reason,"ITEM_UNAVAILABLE","ebook off");
  now+=86400000;expect(grant("one","flash_survey","newday",{questionId:"q4",answer:"unknown"}).points,30,"KST daily reset");
  expect(grant("one","promotion_content","no-review").reason,"REVIEW_REQUIRED","review gate");
  w=make(5);expect(grant("one","active_day","newbudget").points,5,"budget available");expect(grant("one","game_complete","no-budget").reason,"ISSUANCE_CAP","budget bounded");
  return tests;
}
console.log(`DEV-0762: ${runTests(createPointSandbox)} assertions passed`);
