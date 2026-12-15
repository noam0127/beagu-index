// The same dialog serves both the detailed report and expanded search results.
(function(root){
 'use strict';
 function open(trigger,schoolName,submitReport){
  if(!trigger.isConnected||trigger.disabled||document.querySelector('.beagu-civic-panel[open]'))return;
  const dialog=document.createElement('dialog');
  dialog.className='beagu-civic-panel';
  dialog.setAttribute('aria-labelledby','civicReportTitle');
  dialog.innerHTML=`
    <header><h2 id="civicReportTitle">자료 오류 신고</h2><button type="button" data-close>닫기</button></header>
    <strong data-school></strong>
    <form novalidate>
      <label>신고 대상
        <select required autofocus>
          <option value="">대상을 선택해 주세요</option>
          <option>학교 기본정보</option><option>학교 시설</option><option>배구지수</option>
          <option>연도별 조사 기록</option><option>학교 비교</option><option>훈장·게임포인트</option><option>기타</option>
        </select>
      </label>
      <label>신고 사유
        <textarea required rows="5" minlength="12" maxlength="500" autocomplete="off"
          placeholder="오류가 있는 항목과 연도, 확인이 필요한 내용을 적어 주세요." aria-describedby="civicPrivacy civicLength"></textarea>
      </label>
      <div id="civicLength"></div>
      <p id="civicPrivacy">개인정보와 실명은 입력하지 마세요.</p>
      <button type="submit">신고 접수</button>
    </form>
    <p role="status" aria-live="polite"></p>`;
  const find=s=>dialog.querySelector(s);
  find('[data-school]').textContent=schoolName;
  const form=find('form'),target=find('select'),input=find('textarea'),send=find('button[type=submit]'),status=find('[role=status]'),close=find('[data-close]');
  const prefix=()=>target.value?'['+target.value+'] ':'';
  function update(){
   const max=500-prefix().length;
   find('#civicLength').textContent='12~'+max+'자 · 현재 '+input.value.trim().length+'자';
   status.textContent='';
  }
  update();
  form.addEventListener('input',update);
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  form.addEventListener('submit',async event=>{
   event.preventDefault();
   if(send.disabled||form.hidden)return;
   const reason=input.value.trim().replace(/[\r\n\t]+/g,' ');
   if(!target.value){status.textContent='신고 대상을 선택해 주세요.';target.focus();return;}
   const detail=prefix()+reason;
   if(reason.length<12||detail.length>500||/[<>\u0000-\u001f]/.test(reason)){
    status.textContent='사유를 12~'+(500-prefix().length)+'자로 작성하고 꺾쇠 기호는 빼 주세요.';input.focus();return;
   }
   if(!trigger.isConnected){dialog.close();return;}
   trigger.disabled=send.disabled=target.disabled=input.disabled=true;
   status.textContent='접수 중입니다.';
   try{
    await submitReport(detail);
    input.value='';form.hidden=true;status.textContent='신고가 접수되었습니다.';close.focus();
   }catch{
    status.textContent='신고를 접수하지 못했습니다. 입력 내용을 확인하고 잠시 후 다시 시도해 주세요.';
    send.disabled=target.disabled=input.disabled=false;
   }finally{trigger.disabled=false;}
  });
  document.body.append(dialog);dialog.showModal();
 }
 root.BeaguCivicReport=Object.freeze({open});
})(window);
