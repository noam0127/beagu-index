/* Strictly public destinations. Do not clone the page URL or read report contents. */
(function(root,doc){
'use strict';
const prefill=root.BeaguSchoolSurveyPrefill;
let currentId=()=>'',sheet;
const detailUrl=id=>'https://baeguindex.com/school-report.html?school_id='+id;
function create(tag,text){
 const node=doc.createElement(tag);
 if(text)node.textContent=text;
 if(tag==='button')node.type='button';
 return node;
}
function dialog(id,title){
 const box=create('dialog'),header=create('header'),close=create('button','닫기');
 box.id=id;box.className='school-share-sheet';box.setAttribute('aria-label',title);
 const actions=create('div'),status=create('p');
 actions.className='school-share-actions';status.setAttribute('role','status');
 header.append(create('h2',title),close);box.append(header,actions,status);doc.body.append(box);
 close.addEventListener('click',()=>box.close());
 return {box,actions,status};
}
async function copy(url,status,valid){
 if(!valid())return;
 try{
  await root.navigator.clipboard.writeText(url);
  if(valid())status.textContent='링크를 복사했습니다.';
 }catch(_){
  if(!valid())return;
  status.textContent='아래 링크를 직접 복사해 주세요.';
  const field=create('input');field.type='url';field.readOnly=true;field.value=url;
  field.setAttribute('aria-label','복사할 링크');status.append(field);field.focus();field.select();
 }
}
async function share(payload,status,valid){
 if(!valid())return;
 if(typeof root.navigator.share==='function'){
  try{await root.navigator.share(payload);return;}
  catch(error){if(error?.name==='AbortError')return;}
 }
 await copy(payload.url,status,valid);
}
function download(blob,name,status){
 const url=root.URL.createObjectURL(blob),a=create('a');
 a.href=url;a.download=name+'.png';a.hidden=true;doc.body.append(a);
 try{a.click();status.textContent='이미지 다운로드를 요청했습니다.';}
 finally{a.remove();root.setTimeout(()=>root.URL.revokeObjectURL(url),30000);}
}
function invalidate(){
 sheet?.close();sheet=null;
 root.BeaguSchoolSurveyDialog?.invalidate();
}
function openQr(){
 const id=currentId();
 if(!prefill.idOK(id))return;
 invalidate();
 return root.BeaguSchoolSurveyDialog.open(doc,id,()=>id===currentId()&&!doc.hidden);
}
function open(){
 const id=currentId();
 if(!prefill.idOK(id))return;
 invalidate();
 const {box,actions,status}=dialog('schoolShareDialog','공유');
 sheet=box;
 box.addEventListener('close',()=>{if(sheet===box)sheet=null;box.remove();},{once:true});
 const valid=()=>box.open&&id===currentId()&&!doc.hidden;
 function action(label,run){
  const button=create('button',label);
  button.addEventListener('click',async()=>{
   if(!valid())return;
   status.textContent='';
   button.disabled=true;
   try{await run();}
   catch(_){if(valid())status.textContent='처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';}
   finally{button.disabled=false;}
  });
  actions.append(button);
  return button;
 }
 const url=detailUrl(id);
 action('학교 링크 복사',()=>copy(url,status,valid));
 const save=action('학교 정보 이미지 저장',async()=>{
  status.textContent='공개 정보로 이미지를 만들고 있습니다.';
  const image=await root.BeaguHonorPhoto.publicSchool(id);
  if(valid())download(image,'배구지수-'+school.name,status);
 });
 const send=action('학교 정보 공유',()=>share({
  title:school.name+' 학교정보',
  text:'우리 학교의 교직문화를 살펴보세요.\n'+school.name+'의 학교정보와 역대 교직문화 기록을\n배구지수에서 확인하실 수 있습니다.\n\nBAEGU INDEX\n교사들의 사회가 미래 사회가 됩니다.',
  url
 },status,valid));
 const survey=action('조사 참여 링크 복사',()=>{
  if(!prefill.isOpen()){status.textContent='2026년 교직문화 조사가 종료되었습니다.';return;}
  return copy(root.BeaguSchoolSurveyQR.schoolURL(id),status,valid);
 });
 action('조사 QR코드',openQr).setAttribute('aria-haspopup','dialog');
 save.disabled=send.disabled=survey.disabled=true;
 box.showModal();
 let school;
 // Resolve a public name before the click so native sharing keeps the user gesture.
 prefill.publicSchool(id).then(value=>{
  if(!box.open||id!==currentId())return;
  if(!value)throw Error('UNKNOWN_SCHOOL');
  school=value;save.disabled=send.disabled=false;
  if(prefill.isOpen())survey.disabled=false;
  else status.textContent='2026년 교직문화 조사가 종료되었습니다.';
 }).catch(()=>{if(valid())status.textContent='학교 정보를 확인하지 못했습니다. 학교 링크 복사를 이용해 주세요.';});
}
function mount(readId){currentId=readId;root.addEventListener('pagehide',invalidate);}
root.BeaguSchoolShare=Object.freeze({mount,open,openQr,invalidate,dialog,copy,share,download});
})(window,document);
