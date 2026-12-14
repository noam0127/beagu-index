// Staged detail-card entry. No production host or release authorization is included.
import { mountSchoolWorldCup } from "./school-worldcup-ui-v1.mjs";

function mountSchoolWorldCupDetailCTA(root,{transport,mountGame=mountSchoolWorldCup}={}){
  if(!root?.ownerDocument||typeof root.replaceChildren!=="function"||typeof mountGame!=="function"||typeof transport?.open!=="function"||typeof transport?.choose!=="function")throw Error("INVALID_DETAIL_WORLDCUP_MOUNT");
  const doc=root.ownerDocument;
  let context=null,game=null,opened=false,destroyed=false,revision=0;
  const element=(tag,cls,label)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(label!==undefined)n.textContent=label;return n};
  function stop(){if(game){game.destroy();game=null}opened=false}
  function allowed(){return !!context&&context.ready&&context.level===2&&!!context.epoch}
  function button(label,action){const b=element("button","wc2-action",label);b.type="button";b.addEventListener("click",action);return b}
  function render(focus=false){
    if(destroyed)return;
    revision++;
    root.replaceChildren();
    if(!context)return;
    const section=element("section","beagu-worldcup-v1 wc2-detail-entry");
    section.setAttribute("aria-label","학교 유형 탐색");
    const title=element("h2","wc2-title","우리 학교는 어떤 학교에 속할까?");
    title.tabIndex=-1;
    section.append(title,element("p","wc2-message","64가지 학교 유형 중 내가 근무하고 싶은 학교를 선택해 보세요."));
    const current=revision;
    if(!context.ready){
      const b=button("이상형 월드컵 시작하기",()=>{});b.disabled=true;
      section.append(b,element("p","wc2-note","검증된 학교 유형과 게임이 준비되면 참여할 수 있습니다."));
    }else if(!allowed()){
      const a=element("a","wc2-action","이상형 월드컵 참여하기 · Lv.2 필요");
      a.setAttribute("href","/challenge.html");
      section.append(a,element("p","wc2-note","Lv.2 인증 후 게임에 참여할 수 있습니다."));
    }else if(!opened){
      section.append(button("이상형 월드컵 시작하기",()=>{
        if(destroyed||revision!==current||!allowed()||opened)return;
        opened=true;render(true);
      }));
    }else{
      const back=button("학교 상세카드로 돌아가기",()=>{
        if(destroyed||revision!==current||!opened)return;
        stop();render(true);
      });
      const gameRoot=element("div","wc2-detail-game");
      section.append(back,gameRoot);
      root.append(section);
      try{
        game=mountGame(gameRoot,transport);
        game.setAccess(context.level,context.epoch);
        // Open the existing authoritative game directly, with no second click.
        void game.start();
      }catch(_){
        stop();gameRoot.replaceChildren(element("p","wc2-note","게임을 불러오지 못했습니다. 학교 상세카드로 돌아가 다시 시도해 주세요."));
        opened=true;
      }
      if(focus&&typeof title.focus==="function")title.focus();
      return;
    }
    root.append(section);
    if(focus&&typeof title.focus==="function")title.focus();
  }
  function setContext(input){
    if(destroyed)return;
    const next=input&&typeof input.schoolId==="string"&&/^[A-Z0-9]{7}$/.test(input.schoolId)&&[0,1,2,3].includes(input.level)
      ?Object.freeze({schoolId:input.schoolId,level:input.level,epoch:typeof input.epoch==="string"&&input.epoch.length>0&&input.epoch.length<=128?input.epoch:null,ready:input.releaseReady===true})
      :null;
    if(context&&next&&Object.keys(next).every(k=>next[k]===context[k]))return;
    revision++;stop();context=next;render();
  }
  function destroy(){if(destroyed)return;destroyed=true;revision++;stop();context=null;root.replaceChildren()}
  render();
  return Object.freeze({setContext,destroy});
}

export { mountSchoolWorldCupDetailCTA };
