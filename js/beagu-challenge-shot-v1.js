/* DEV-0663 — challenge certificate preview, matching Hall of Honor capture UX.
   Reuses an existing authenticated, privacy-checked PNG blob. No mosaic required
   because the certificate has no school name or personal code. */
(function(root,doc){
  'use strict';
  let activeDialog=null,activeTrigger=null;

  function el(tag,cls,text){
    const node=doc.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    return node;
  }

  function close(){
    const d=activeDialog,trigger=activeTrigger;
    activeDialog=null;activeTrigger=null;
    if(d){
      if(d.open)d.close();
      d.remove();
    }
    if(trigger?.isConnected)trigger.focus();
  }

  function open({url,blob,trigger}={}){
    if(typeof url!=='string'||!url.startsWith('blob:')||
       !(blob instanceof Blob)||blob.type!=='image/png'||
       !trigger?.isConnected||typeof doc.createElement('dialog').showModal!=='function')return false;
    close();
    activeTrigger=trigger;
    const filename='2026-배구지수-챌린지.png';
    const d=el('dialog','beagu-challenge-shot-dialog');activeDialog=d;
    d.setAttribute('aria-label','챌린지 인증샷 미리보기');
    d.append(el('h2','','인증샷'));
    const note=el('p','','참여순번과 함께한 동료의 훈장을 확인해 보세요. 이미지 저장 후 라운지에 직접 올릴 수 있습니다.');
    const img=el('img');img.src=url;img.alt='2026 배구지수 챌린지 참여 인증샷';img.decoding='async';
    const controls=el('div','beagu-challenge-shot-controls');
    const save=el('a','beagu-challenge-shot-save','PNG 저장');
    save.href=url;save.download=filename;
    const share=el('button','','사진 저장·공유');share.type='button';share.hidden=true;
    if(typeof File==='function'&&typeof navigator.share==='function'){
      try{
        const file=new File([blob],filename,{type:'image/png'});
        if(navigator.canShare?.({files:[file]})){
          share.hidden=false;
          share.addEventListener('click',async()=>{
            try{await navigator.share({files:[file]});}
            catch(error){
              if(error?.name!=='AbortError'&&activeDialog===d)
                note.textContent='공유할 수 없습니다. PNG 저장 또는 이미지를 길게 눌러 저장해 주세요.';
            }
          });
        }
      }catch(_){}
    }
    const lounge=el('a','','자랑하기 ↗');
    lounge.href='https://indischool.com/tweets/channels/lounge';
    lounge.target='_blank';lounge.rel='noopener noreferrer';
    const dismiss=el('button','','닫기');dismiss.type='button';dismiss.addEventListener('click',close);
    controls.append(share,save,lounge,dismiss);
    d.append(note,img,controls);
    doc.body.append(d);
    d.addEventListener('close',()=>{
      if(activeDialog===d){activeDialog=null;activeTrigger=null;d.remove();}
      if(trigger.isConnected)trigger.focus();
    },{once:true});
    d.showModal();
    return true;
  }

  for(const type of ['beagu:challenge-access-revoked','beagu:participation-logged-out','beagu:level-state-change','pagehide']){
    root.addEventListener(type,close);
  }
  root.BeaguChallengeShot=Object.freeze({open,close});
})(window,document);
