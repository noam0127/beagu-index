/* On-demand school survey poster/clipboard. Never pass a session or referral to the QR. */
(function(root){'use strict';
let epoch=0,active=null,dialog,poster,status,download,copy,share,link,expiry;
const prefill=root.BeaguSchoolSurveyPrefill;
const common=root.BeaguSchoolShare;
const qr=()=>root.BeaguSchoolSurveyQR;
function invalidate(){epoch++;active=null;root.clearTimeout(expiry);if(dialog?.open)dialog.close();}
function reset(message){
 active=null;root.clearTimeout(expiry);
 poster.replaceChildren();poster.removeAttribute('href');link.removeAttribute('href');
 for(const b of [download,copy,share])b.disabled=true;
 status.textContent=message;
}
function checkDate(){
 root.clearTimeout(expiry);
 if(!dialog.open)return false;
 if(prefill.isOpen()){
  expiry=root.setTimeout(checkDate,60000);
  return true;
 }
 reset('2026년 교직문화 조사가 종료되었습니다.');return false;
}
function makePoster(doc,school){
 const matrix=qr()?.matrix(school.id,true);if(!matrix)return null;
 const canvas=doc.createElement('canvas');canvas.width=720;canvas.height=810;
 const c=canvas.getContext('2d');if(!c)return null;
 c.fillStyle='#f0f6ff';c.fillRect(0,0,720,810);
 c.fillStyle='#18365d';c.fillRect(0,0,720,12);
 const label=(value,y,size,weight=700)=>{c.fillStyle='#18365d';c.font=weight+' '+size+'px system-ui, sans-serif';c.textAlign='center';c.fillText(value,360,y,640);};
 label('BAEGU INDEX',59,22,800);
 label('배구지수 조사 참여 QR코드',117,36,800);
 label(school.name,176,36,800);
 label(school.region+' · '+school.office,221,20,600);
 const cell=matrix.length>29?10:12,side=(matrix.length+8)*cell,x=(720-side)/2,y=245;
 c.fillStyle='#fff';c.fillRect(x,y,side,side);
 c.fillStyle='#000';
 matrix.forEach((row,j)=>row.forEach((bit,i)=>{if(bit)c.fillRect(x+(i+4)*cell,y+(j+4)*cell,cell,cell);}));
 label('우리 학교 교직문화 조사에 참여해 주세요.',737,25,700);
 label('baeguindex.com',779,20,600);
 canvas.setAttribute('role','img');canvas.setAttribute('aria-label',school.name+' 조사 참여 QR코드');
 return canvas;
}
function setup(doc){
 if(dialog)return dialog;
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text)n.textContent=text;return n;};
 const sheet=common.dialog('schoolSurveyQrDialog','조사 QR코드');
 dialog=sheet.box;status=sheet.status;
 poster=el('a');poster.className='survey-qr-poster';poster.setAttribute('aria-label','사전입력된 공식 조사 열기');
 download=el('button','QR 이미지 저장');copy=el('button','조사 링크 복사');share=el('button','공유');
 link=el('a','공식 조사 열기 ↗');
 const valid=value=>dialog.open&&active===value&&value.valid()&&checkDate();
 for(const anchor of [link,poster]){
  anchor.target='_blank';anchor.rel='noopener noreferrer';
  anchor.addEventListener('click',event=>{if(!active||!valid(active))event.preventDefault();});
 }
 sheet.actions.before(poster);sheet.actions.append(download,copy,share,link);
 dialog.addEventListener('close',()=>{if(dialog.open)return;epoch++;reset('');});
 copy.addEventListener('click',()=>{
  const value=active;if(value)void common.copy(value.publicUrl,status,()=>valid(value));
 });
 share.addEventListener('click',()=>{
  const value=active;if(!value)return;
  void common.share({
   title:value.school.name+' 교직문화 조사',
   text:'우리가 함께 만들어가는 교직문화.\n선생님의 경험이 우리 학교의 기록이 되고,\n그 기록이 더 나은 교육의 내일을 만듭니다.\n\n'+value.school.name+' 교직문화 조사에 함께해 주세요.',
   url:value.publicUrl
  },status,()=>valid(value));
 });
 download.addEventListener('click',()=>{
  const value=active;if(!value||!valid(value))return;
  value.canvas.toBlob(blob=>{
   if(!valid(value))return;
   if(!blob){status.textContent='QR 이미지를 저장하지 못했습니다.';return;}
   common.download(blob,'배구지수-'+value.school.name+'-조사QR',status);
  },'image/png');
 });
 return dialog;
}
async function open(doc,id,isCurrent){
 if(typeof isCurrent!=='function'||!isCurrent())return false;
 const dlg=setup(doc);if(typeof dlg.showModal!=='function')return false;
 const serial=++epoch;
 reset('학교별 조사 정보를 확인하는 중입니다.');
 if(!dlg.open)dlg.showModal();
 if(!checkDate())return false;
 try{
  const school=await prefill.get(id);
  if(serial!==epoch||!dlg.open||!checkDate())return false;
  if(!isCurrent()){invalidate();return false;}
  if(!school)throw Error('UNVERIFIED_SCHOOL');
  const canvas=makePoster(doc,school);if(!canvas)throw Error('QR_UNAVAILABLE');
  active={school,canvas,publicUrl:qr().schoolURL(id),valid:isCurrent};
  // v2.02.26 — 포스터와 「공식 조사 열기」는 구글 폼이 아니라 그 학교가 미리 채워진 배구지수 자체설문(?school=ID&qr)으로 연다.
  poster.replaceChildren(canvas);poster.href=link.href=qr().schoolURL(id,true);
  for(const b of [download,copy,share])b.disabled=false;
  status.textContent='누르거나 스캔해 조사에 참여하세요.';
  return true;
 }catch(_){if(serial===epoch&&dlg.open&&checkDate())reset('학교 정보를 확인하지 못했습니다. 학교를 다시 선택해 주세요.');return false;}
}
const api=Object.freeze({open,invalidate,makePoster});if(typeof module==='object'&&module.exports)module.exports=api;else root.BeaguSchoolSurveyDialog=api;
})(typeof window==='object'?window:null);
