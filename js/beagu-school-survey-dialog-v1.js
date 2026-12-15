/* On-demand school survey poster/clipboard. Never pass a session or referral to the QR. */
(function(root){'use strict';
let epoch=0,active=null,dialog,poster,status,download,copy,share,link,close;
const qr=()=>root.BeaguSchoolSurveyQR;
function invalidate(){epoch++;active=null;if(dialog?.open)dialog.close();}
function makePoster(doc,school){
 const matrix=qr()?.matrix(school.id);if(!matrix)return null;
 const canvas=doc.createElement('canvas');canvas.width=720;canvas.height=810;
 const c=canvas.getContext('2d');if(!c)return null;
 c.fillStyle='#f0f6ff';c.fillRect(0,0,720,810);
 c.fillStyle='#18365d';c.fillRect(0,0,720,12);
 const label=(value,y,size,weight=700)=>{c.fillStyle='#18365d';c.font=weight+' '+size+'px system-ui, sans-serif';c.textAlign='center';c.fillText(value,360,y,640);};
 label('BAEGU INDEX',59,22,800);
 label('배구지수 조사 참여 QR코드',117,36,800);
 label(school.name,176,36,800);
 label(school.region+' · '+school.office,221,20,600);
 const cell=12,side=(matrix.length+8)*cell,x=(720-side)/2,y=245;
 c.fillStyle='#fff';c.fillRect(x,y,side,side);
 c.fillStyle='#000';
 matrix.forEach((row,j)=>row.forEach((bit,i)=>{if(bit)c.fillRect(x+(i+4)*cell,y+(j+4)*cell,cell,cell);}));
 label('우리 학교 교직문화 조사에 참여해 주세요.',737,25,700);
 label('baeguindex.com',779,20,600);
 canvas.style.cssText='display:block;box-sizing:border-box;width:min(100%,360px);height:auto;margin:0 auto;border:1px solid #c8d9ee;border-radius:12px';
 canvas.setAttribute('role','img');canvas.setAttribute('aria-label',school.name+' 조사 참여 QR코드');
 return canvas;
}
function setup(doc){
 if(dialog)return dialog;
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text)n.textContent=text;return n;};
 dialog=el('dialog');dialog.id='schoolSurveyQrDialog';dialog.setAttribute('aria-label','조사 QR코드');
 dialog.style.cssText='box-sizing:border-box;width:min(480px,calc(100vw - 24px));max-height:88dvh;overflow:auto;padding:20px;border:1px solid #cbdbee;border-radius:16px;background:#fff;color:#18365d';
 const header=el('div');header.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px';
 header.append(el('h2','조사 QR코드'));close=el('button','닫기');close.type='button';header.append(close);
 poster=el('div');status=el('p');status.setAttribute('role','status');
 const actions=el('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:12px';
 download=el('button','QR 이미지 저장');copy=el('button','조사 링크 복사');share=el('button','공유');
 link=el('a','공식 조사 열기 ↗');link.target='_blank';link.rel='noopener noreferrer';
 for(const button of [close,download,copy,share,link]){button.className='outline-btn';if(button.tagName==='BUTTON')button.type='button';}
 actions.append(download,copy,share,link);dialog.append(header,poster,actions,status);
 doc.body.append(dialog);
 close.addEventListener('click',invalidate);dialog.addEventListener('close',()=>{if(dialog.open)return;active=null;epoch++;poster.replaceChildren();link.removeAttribute('href');});
 const valid=value=>dialog.open&&active===value&&value.valid();
 function setStatus(value,message){if(valid(value))status.textContent=message;}
 async function copyLink(value){
  if(!valid(value))return;
  try{await root.navigator.clipboard.writeText(value.publicUrl);setStatus(value,'학교별 조사 링크를 복사했습니다.');}
  catch(_){if(valid(value)){status.textContent='복사하지 못했습니다. 링크를 직접 복사해 주세요.';const field=el('input');field.type='url';field.readOnly=true;field.value=value.publicUrl;field.style.width='100%';status.append(field);field.select();}}
 }
 copy.addEventListener('click',()=>{if(active)void copyLink(active);});
 share.addEventListener('click',async()=>{
  const value=active;if(!value||!valid(value))return;
  if(root.navigator.share){try{await root.navigator.share({title:value.school.name+' 교직문화 조사',text:'우리 학교 교직문화 조사에 참여해 주세요.',url:value.publicUrl});return;}catch(error){if(error?.name==='AbortError')return;}}
  await copyLink(value);
 });
 download.addEventListener('click',()=>{
  const value=active;if(!value||!valid(value))return;
  value.canvas.toBlob(blob=>{
   if(!blob||!valid(value))return;
   const url=root.URL.createObjectURL(blob),a=el('a');
   a.href=url;a.download='배구지수-'+value.school.name+'-조사QR.png';a.hidden=true;doc.body.append(a);
   try{a.click();setStatus(value,'QR 이미지 다운로드를 요청했습니다.');}finally{a.remove();root.setTimeout(()=>root.URL.revokeObjectURL(url),30000);}
  },'image/png');
 });
 link.addEventListener('click',event=>{if(!active||!valid(active))event.preventDefault();});
 return dialog;
}
async function open(doc,id,isCurrent){
 if(!qr()?.schoolURL(id)||typeof isCurrent!=='function'||!isCurrent())return false;
 const dlg=setup(doc);if(typeof dlg.showModal!=='function')return false;
 const serial=++epoch;active=null;poster.replaceChildren();status.textContent='학교별 조사 정보를 확인하는 중입니다.';
 link.removeAttribute('href');for(const b of [download,copy,share])b.disabled=true;
 if(!dlg.open)dlg.showModal();
 try{
  const school=await root.BeaguSchoolSurveyPrefill.get(id);
  if(serial!==epoch||!dlg.open||!isCurrent())return false;
  if(!school)throw Error('UNVERIFIED_SCHOOL');
  const canvas=makePoster(doc,school);if(!canvas)throw Error('QR_UNAVAILABLE');
  active={school,canvas,publicUrl:qr().schoolURL(id),valid:isCurrent};
  poster.replaceChildren(canvas);link.href=school.url;
  for(const b of [download,copy,share])b.disabled=false;
  status.textContent='QR코드를 스캔하면 학교 정보가 미리 입력된 조사로 연결됩니다.';
  return true;
 }catch(_){if(serial===epoch&&dlg.open)status.textContent='학교 정보를 확인하지 못해 QR코드를 생성하지 않았습니다. 잠시 후 다시 시도해 주세요.';return false;}
}
const api=Object.freeze({open,invalidate,makePoster});if(typeof module==='object'&&module.exports)module.exports=api;else root.BeaguSchoolSurveyDialog=api;
})(typeof window==='object'?window:null);
