import { mountSchoolWorldCupDetailCTA } from "../js/school-worldcup-detail-cta-v1.mjs";

function runDetailCTATests(){
  let n=0;const assert=(v,label)=>{if(!v)throw Error(label);n++};
  class El{
    constructor(tag,doc){this.tag=tag;this.ownerDocument=doc;this.children=[];this.attrs={};this.handlers={};this.disabled=false;this.textContent=""}
    append(...children){this.children.push(...children)}
    replaceChildren(...children){this.children=children}
    setAttribute(k,v){this.attrs[k]=v}
    addEventListener(k,v){this.handlers[k]=v}
    click(){if(!this.disabled)this.handlers.click?.()}
    focus(){this.ownerDocument.focused=this}
  }
  const doc={createElement:t=>new El(t,doc)},root=new El("div",doc);
  const walk=e=>[e,...e.children.flatMap(walk)],find=(t)=>walk(root).find(x=>x.textContent===t);
  let mounts=0,destroys=0,starts=0,access=[],calls=0;
  const transport={open(){calls++},choose(){calls++}};
  const mountGame=(r,t)=>{assert(t===transport,"same engine transport");mounts++;return {setAccess:(...a)=>access.push(a),start:()=>{starts++},destroy:()=>{destroys++;r.replaceChildren()}}};
  const ui=mountSchoolWorldCupDetailCTA(root,{transport,mountGame});
  const ctx={schoolId:"A123456",level:2,epoch:"opaque-a",releaseReady:true};
  assert(root.children.length===0,"no school context no CTA");
  ui.setContext({...ctx,schoolId:"<invalid>"});assert(root.children.length===0,"invalid code hidden");
  ui.setContext({...ctx,releaseReady:false});assert(find("이상형 월드컵 시작하기")?.disabled,"not approved disabled");assert(mounts===0,"no early game");
  ui.setContext({...ctx,level:0});assert(find("이상형 월드컵 참여하기 · Lv.2 필요")?.attrs.href==="/challenge.html","level 0 guide");
  ui.setContext({...ctx,level:1});assert(!!find("이상형 월드컵 참여하기 · Lv.2 필요"),"level 1 guide");
  ui.setContext({...ctx,level:3});assert(!find("이상형 월드컵 시작하기"),"level 3 not silently authorized");
  ui.setContext({...ctx,epoch:""});assert(!find("이상형 월드컵 시작하기"),"missing epoch locked");
  ui.setContext(ctx);const old=find("이상형 월드컵 시작하기");assert(!!old&&!old.disabled,"approved CTA");
  old.click();assert(mounts===1&&JSON.stringify(access[0])==='[2,"opaque-a"]',"mount existing game with access only");
  assert(starts===1,"single click starts existing engine");
  old.click();assert(mounts===1,"old start cannot remount");
  ui.setContext(ctx);assert(mounts===1&&destroys===0,"same context stable");
  const back=find("학교 상세카드로 돌아가기");back.click();assert(destroys===1&&!!find("이상형 월드컵 시작하기"),"return destroys game and restores CTA");
  old.click();assert(mounts===1,"detached CTA cannot reopen");
  find("이상형 월드컵 시작하기").click();assert(mounts===2&&starts===2,"resume by existing engine");
  const staleBack=find("학교 상세카드로 돌아가기");
  ui.setContext({...ctx,schoolId:"B123456"});assert(destroys===2&&!!find("이상형 월드컵 시작하기"),"school change clears");
  staleBack.click();assert(!!find("이상형 월드컵 시작하기"),"stale return ignored");
  find("이상형 월드컵 시작하기").click();
  ui.setContext({...ctx,schoolId:"B123456",epoch:"opaque-b",level:0});assert(destroys===3&&!!find("이상형 월드컵 참여하기 · Lv.2 필요"),"downgrade destroys");
  ui.setContext(ctx);find("이상형 월드컵 시작하기").click();
  ui.setContext({...ctx,releaseReady:false});assert(destroys===4&&find("이상형 월드컵 시작하기").disabled,"release withdrawal clears");
  assert(calls===0,"CTA never sends school id or makes transport call");
  ui.destroy();assert(root.children.length===0,"destroy clears");
  ui.setContext(ctx);assert(root.children.length===0,"destroy terminal");
  return n;
}

console.log("Detail World Cup CTA: "+runDetailCTATests()+" assertions passed (isolated mock DOM)");
