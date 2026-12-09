/**
 * Owner-run Google Forms link audit and closure control.
 * Add to the existing authorized Apps Script project only after review.
 * No trigger is installed, no web app is exposed, no response is read.
 * Configure the two private registry spreadsheet IDs in Script Properties.
 * Explicitly approve individual FORM IDs and purpose in a separate private property.
 */
const BEAGU_FORM_CONTROL_KEYS_ = Object.freeze({
  master:'BEAGU_LINK_MASTER_REGISTRY_ID',
  external:'BEAGU_EXTERNAL_LINK_REGISTRY_ID',
  approved:'BEAGU_FORM_CONTROL_APPROVED_IDS'
});
const BEAGU_CLOSED_MESSAGE_ = '선생님의 목소리가 우리의 이야기가 되었습니다.\n\n해당 연도의 교직문화 조사는 종료되었습니다. 함께해 주신 모든 선생님께 감사드립니다.\n전국 초등학교의 교직문화와 역대 조사 결과를 배구지수에서 만나보세요.\nhttps://baeguindex.com/go/';
function beaguFormLink_(raw) {
  // Only recognized Forms URLs are considered; do not forward prefill values.
  const value=String(raw||'').trim().split(/[?#]/)[0];
  let m=/^https:\/\/docs\.google\.com\/forms\/(?:u\/\d+\/)?d\/(e\/)?([A-Za-z0-9_-]{8,})\/(edit|viewform|formResponse)\/?$/.exec(value);
  if(m) {
    if(m[1]&&m[3]==='edit')return null;
    return {kind:m[1]?'published':m[3]==='edit'?'edit':'legacy',id:m[2],
      url:'https://docs.google.com/forms/d/'+(m[1]||'')+m[2]+'/'+(m[3]==='edit'?'edit':'viewform')};
  }
  m=/^https:\/\/forms\.gle\/([A-Za-z0-9_-]{4,})\/?$/.exec(value);
  return m?{kind:'short',url:'https://forms.gle/'+m[1]}:null;
}
function beaguResolveShortForm_(value) {
  // Read only the redirect headers; never log or return a URL query, Form content,
  // a respondent token, or an external redirect destination.
  let parsed=beaguFormLink_(value);
  for(let i=0;i<4;i++) {
    if(!parsed)return null;
    if(parsed.kind!=='short')return parsed;
    const res=UrlFetchApp.fetch(parsed.url,{followRedirects:false,muteHttpExceptions:true});
    const status=res.getResponseCode();
    if(status<300||status>=400)return null;
    const h=res.getHeaders();
    parsed=beaguFormLink_(h.Location||h.location||'');
  }
  return parsed&&parsed.kind!=='short'?parsed:null;
}
function beaguReadFormControlRegistry_(key,tab,headers) {
  const id=PropertiesService.getScriptProperties().getProperty(key);
  if(!/^[A-Za-z0-9_-]{20,}$/.test(id||''))throw Error('PRIVATE_REGISTRY_NOT_CONFIGURED');
  const sheet=SpreadsheetApp.openById(id).getSheetByName(tab);
  if(!sheet)throw Error('REGISTRY_TAB_MISSING');
  const n=sheet.getLastRow(),w=sheet.getLastColumn();
  if(n<1||n>10000||w<1||w>60)throw Error('REGISTRY_RANGE_UNSAFE');
  const rows=sheet.getRange(1,1,n,w).getDisplayValues();
  const indexes=headers.map(h=>rows[0].indexOf(h));
  if(indexes.some(i=>i<0))throw Error('REGISTRY_HEADERS_CHANGED');
  return rows.slice(1).map(r=>indexes.map(i=>r[i]));
}
function beaguReadFormApproval_() {
  const raw=PropertiesService.getScriptProperties().getProperty(BEAGU_FORM_CONTROL_KEYS_.approved);
  if(!raw)return {};
  const obj=JSON.parse(raw);
  if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('APPROVAL_LIST_INVALID');
  for(const [id,v] of Object.entries(obj)) {
    if(!/^[A-Za-z0-9_-]{20,}$/.test(id)||!v||!['culture-survey','pilot-survey','question-survey','other','email-signup'].includes(v.purpose)||
       !/^(2023|2024|2025|2026)$/.test(String(v.year))||typeof v.publishedUrl!=='string'||
       beaguFormLink_(v.publishedUrl)?.kind!=='published')
      throw Error('APPROVAL_LIST_INVALID');
  }
  return obj;
}
function beaguFormState_(form) {
  const published=beaguFormLink_(form.getPublishedUrl());
  if(!published||published.kind!=='published')throw Error('PUBLISHED_URL_UNVERIFIED');
  return {title:form.getTitle(),publishedUrl:published.url,accepting:form.isAcceptingResponses(),
    published:form.supportsAdvancedResponderPermissions()?form.isPublished():null,
    closedMessage:form.getCustomClosedFormMessage()||''};
}
function beaguAuditSurveyLinks() {
  const a=beaguReadFormControlRegistry_(BEAGU_FORM_CONTROL_KEYS_.master,'전체등록부',['관리ID','자료명','연도','자료유형','원본 링크'])
    .filter(r=>r[3]==='설문'||beaguFormLink_(r[4]));
  const b=beaguReadFormControlRegistry_(BEAGU_FORM_CONTROL_KEYS_.external,'통합 등록부',['파일 ID','자료명','유형','원본 링크'])
    .filter(r=>r[2]==='Forms');
  const approval=beaguReadFormApproval_();
  const refs=a.map(r=>({code:r[0],label:r[1],year:r[2],link:beaguFormLink_(r[4])}))
    .concat(b.map((r,i)=>({code:'EXT-FORM-'+(i+1),label:r[1],year:'미확인',link:beaguFormLink_(r[3])||
      (/^[A-Za-z0-9_-]{20,}$/.test(r[0])?{kind:'edit',id:r[0]}:null)})));
  const known=new Map(),pub=new Map(),failed=new Set();
  function inspect(id) {
    if(known.has(id))return known.get(id);
    if(failed.has(id))return null;
    try {
      const form=FormApp.openById(id);
      if(form.getId()!==id)throw Error('FORM_ID_MISMATCH');
      const state=beaguFormState_(form);
      const approved=Object.prototype.hasOwnProperty.call(approval,id)?approval[id]:null;
      const verified=approved&&beaguFormLink_(approved.publishedUrl)?.url===state.publishedUrl;
      const entry={id,year:verified?String(approved.year):null,purpose:verified?approved.purpose:'unverified',...state};
      known.set(id,entry);pub.set(state.publishedUrl,entry);
      return entry;
    } catch(_) {failed.add(id);return null;}
  }
  // First enumerate all confirmed edit-ID candidates, independent of URL aliases.
  for(const r of refs)if(r.link&&['edit','legacy'].includes(r.link.kind))inspect(r.link.id);
  for(const id of Object.keys(approval))inspect(id);
  const links=[];
  for(const r of refs){
    let link=r.link;
    if(link?.kind==='short'){try{link=beaguResolveShortForm_(link.url);}catch(_){link=null;}}
    const entry=link?(link.kind==='published'?pub.get(link.url):inspect(link.id)):null;
    links.push({code:r.code,year:r.year,state:entry?'matched':'unresolved',formId:entry?.id||null});
  }
  // This is a PRIVATE owner-only return value. Never copy it into a public
  // repository, public website, or unrestricted execution log.
  return {checkedAt:new Date().toISOString(),referenceCount:refs.length,uniqueForms:known.size,
    matchedReferences:links.filter(r=>r.state==='matched').length,
    unresolvedReferences:links.filter(r=>r.state==='unresolved').length,links,forms:[...known.values()]};
}
function beaguPreviewSurveyClosure(formId) {
  const approval=beaguReadFormApproval_();
  const a=Object.prototype.hasOwnProperty.call(approval,formId)?approval[formId]:null;
  // The owner must separately classify each survey. Email, unknown and
  // unrelated forms are never modified by this function.
  if(!a||!['culture-survey','pilot-survey','question-survey'].includes(a.purpose))
    throw Error('FORM_NOT_APPROVED_FOR_CLOSURE');
  const form=FormApp.openById(formId),state=beaguFormState_(form);
  if(form.getId()!==formId||state.publishedUrl!==beaguFormLink_(a.publishedUrl)?.url)
    throw Error('FORM_IDENTITY_CHANGED');
  return {formId,year:String(a.year),purpose:a.purpose,accepting:state.accepting,published:state.published,
    previousMessage:state.closedMessage,proposedMessage:BEAGU_CLOSED_MESSAGE_};
}
function beaguApplySurveyClosure(request) {
  // This is intentionally NOT an installed trigger or public endpoint.
  // Call only in the existing authorized owner Apps Script environment.
  if(!request||typeof request.formId!=='string'||typeof request.expectedAccepting!=='boolean'||
     !['message-only','close'].includes(request.action)||typeof request.expectedMessage!=='string'||
     request.confirmation!=='BEAGU:'+request.action+':'+request.formId)
    throw Error('EXPLICIT_FORM_ACTION_REQUIRED');
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(5000))throw Error('FORM_CONTROL_BUSY');
  try {
    const preview=beaguPreviewSurveyClosure(request.formId);
    if(preview.accepting!==request.expectedAccepting||preview.previousMessage!==request.expectedMessage)
      throw Error('FORM_CHANGED_REVIEW_AGAIN');
    if(preview.published===false)throw Error('FORM_UNPUBLISHED_REVIEW_REQUIRED');
    if(request.action==='message-only'&&preview.accepting)throw Error('FORM_STILL_OPEN');
    const form=FormApp.openById(request.formId);
    form.setCustomClosedFormMessage(BEAGU_CLOSED_MESSAGE_);
    if(form.getCustomClosedFormMessage()!==BEAGU_CLOSED_MESSAGE_)throw Error('MESSAGE_READBACK_FAILED');
    if(request.action==='close'&&preview.accepting)form.setAcceptingResponses(false);
    const after=beaguFormState_(form);
    if(after.accepting||after.closedMessage!==BEAGU_CLOSED_MESSAGE_||after.published!==preview.published)
      throw Error('FORM_READBACK_FAILED');
    return {checkedAt:new Date().toISOString(),accepting:false,messageVerified:true,published:after.published};
  } finally {lock.releaseLock();}
}
