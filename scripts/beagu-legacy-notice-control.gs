/**
 * Existing-link recovery for owner-run Apps Script. Not a public web app.
 * Reuse the private external-link registry. Never delete sheets, move files,
 * modify Forms, or grant a writer permission. Do not install a trigger.
 * Requires owner authorization for Drive/Docs/Sheets and explicit approvals.
 */
const BEAGU_LEGACY_NOTICE_TEXT_ = [
  '배구지수 공식 서비스 안내','','배구지수에 관심을 가져주신 선생님께 감사드립니다.','',
  '이전 자료는 보존하고, 학교별 교직문화와 역대 조사 결과는 배구지수 공식 웹에서 안내하고 있습니다.',
  '아래 링크를 통해 최신 자료를 확인하시거나 현재 진행 중인 조사에 참여해 주세요.','',
  '배구지수 공식 홈페이지 바로가기','https://baeguindex.com/','',
  '현재 조사 참여 안내 바로가기','https://baeguindex.com/go/survey/','',
  '조사 종료 후에는 조사 참여 안내 링크가 배구지수 홈페이지로 연결될 수 있습니다.',
  '함께해 주셔서 감사합니다.','카리브해매너티 드림'
].join('\n');
const BEAGU_LEGACY_APPROVAL_KEY_ = 'BEAGU_LEGACY_NOTICE_SHARE_APPROVALS';
const BEAGU_LEGACY_ALLOWED_URLS_ = new Set(['https://baeguindex.com/','https://baeguindex.com/go/survey/']);
function beaguLegacyId_(url,kind) {
  const m=/^https:\/\/docs\.google\.com\/(document|spreadsheets)\/d\/([A-Za-z0-9_-]{20,})\/edit(?:[?#].*)?$/.exec(String(url||''));
  if(!m||m[1]!==kind)throw Error('LEGACY_URL_UNVERIFIED');
  return m[2];
}
function beaguLegacyOwner_(file) {
  const effective=Session.getEffectiveUser().getEmail();
  const owner=file.getOwner()?.getEmail();
  if(!effective||!owner||effective.toLowerCase()!==owner.toLowerCase()||file.isTrashed())
    throw Error('LEGACY_OWNER_REQUIRED');
  if(file.getEditors().some(u=>u.getEmail().toLowerCase()!==owner.toLowerCase())||file.getViewers().some(u=>u.getEmail().toLowerCase()!==owner.toLowerCase()))
    throw Error('LEGACY_OTHER_COLLABORATORS_REVIEW');
  return file;
}
function beaguLegacyPrivate_(file) {
  beaguLegacyOwner_(file);
  if(file.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('LEGACY_BACKUP_NOT_PRIVATE');
  return file;
}
function beaguLegacyRows_() {
  const id=PropertiesService.getScriptProperties().getProperty('BEAGU_EXTERNAL_LINK_REGISTRY_ID');
  if(!/^[A-Za-z0-9_-]{20,}$/.test(id||''))throw Error('PRIVATE_REGISTRY_NOT_CONFIGURED');
  beaguLegacyPrivate_(DriveApp.getFileById(id));
  const tab=SpreadsheetApp.openById(id).getSheetByName('권한 요청 링크');
  if(!tab||tab.getLastRow()<2||tab.getLastRow()>1000||tab.getLastColumn()>30)throw Error('LEGACY_REGISTRY_UNAVAILABLE');
  const values=tab.getDataRange().getDisplayValues();
  const names=['관리코드','유형','기존 배포 주소','과거 원본 보존본','전환 직전 백업'];
  const indexes=names.map(n=>values[0].indexOf(n));
  if(indexes.some(i=>i<0))throw Error('LEGACY_REGISTRY_HEADERS_CHANGED');
  const rows=values.slice(1).filter(r=>r[indexes[0]]).map(r=>{
    const [code,type,original,archive,backup]=indexes.map(i=>r[i]);
    if(!/^REQ-\d{3,6}$/.test(code)||!['Docs','Sheets'].includes(type))throw Error('LEGACY_ROW_INVALID');
    const kind=type==='Docs'?'document':'spreadsheets';
    const ids=[original,archive,backup].map(v=>beaguLegacyId_(v,kind));
    if(new Set(ids).size!==3||ids.includes(id))throw Error('LEGACY_ID_COLLISION');
    return {code,type,fileId:ids[0],archiveId:ids[1],backupId:ids[2]};
  });
  if(new Set(rows.map(r=>r.code)).size!==rows.length||new Set(rows.map(r=>r.fileId)).size!==rows.length)
    throw Error('LEGACY_DUPLICATE_ROW');
  const allTargets=new Set(rows.map(r=>r.fileId));
  if(rows.some(r=>allTargets.has(r.archiveId)||allTargets.has(r.backupId)))throw Error('LEGACY_BACKUP_IS_TARGET');
  return rows;
}
function beaguLegacyTextContainer_(part) {
  if(!part)return {text:'',links:[]};
  const links=[];
  for(let i=0;i<part.getNumChildren();i++){
    const paragraph=part.getChild(i);
    if(paragraph.getType()!==DocumentApp.ElementType.PARAGRAPH)throw Error('LEGACY_DOC_NON_TEXT');
    for(let j=0;j<paragraph.getNumChildren();j++){
      const node=paragraph.getChild(j);
      if(node.getType()!==DocumentApp.ElementType.TEXT)throw Error('LEGACY_DOC_NON_TEXT');
      const t=node.asText();
      for(const index of t.getTextAttributeIndices()){
        const url=t.getLinkUrl(index);
        if(url){if(!BEAGU_LEGACY_ALLOWED_URLS_.has(url))throw Error('LEGACY_DOC_UNEXPECTED_LINK');links.push(url);}
      }
    }
  }
  return {text:part.getText().replace(/\n+$/,''),links};
}
function beaguLegacyDocNotice_(id) {
  const d=DocumentApp.openById(id),tabs=d.getTabs();
  if(tabs.length!==1||tabs[0].getChildTabs().length!==0)throw Error('LEGACY_DOC_TAB_REVIEW');
  const t=tabs[0].asDocumentTab();
  if(t.getFootnotes().length||t.getBookmarks().length)throw Error('LEGACY_DOC_EXTRA_CONTENT');
  const body=beaguLegacyTextContainer_(t.getBody());
  for(const part of [t.getHeader(),t.getFooter()]){
    const c=beaguLegacyTextContainer_(part);
    if(c.text.trim()||c.links.length)throw Error('LEGACY_DOC_EXTRA_CONTENT');
  }
  return body.text===BEAGU_LEGACY_NOTICE_TEXT_&&[...BEAGU_LEGACY_ALLOWED_URLS_].every(u=>body.links.includes(u));
}
function beaguLegacyInspect_(row) {
  const f=beaguLegacyOwner_(DriveApp.getFileById(row.fileId));
  const archives=[row.archiveId,row.backupId].map(id=>beaguLegacyPrivate_(DriveApp.getFileById(id)));
  const mime=row.type==='Docs'?MimeType.GOOGLE_DOCS:MimeType.GOOGLE_SHEETS;
  if(f.getMimeType()!==mime||archives.some(x=>x.getMimeType()!==mime))throw Error('LEGACY_MIME_MISMATCH');
  const access=f.getSharingAccess();
  const permission=f.getSharingPermission();
  let noticeOnly=false,hiddenTabs=0,tabCount=null;
  if(row.type==='Docs')noticeOnly=beaguLegacyDocNotice_(row.fileId);
  else{
    const tabs=SpreadsheetApp.openById(row.fileId).getSheets();
    tabCount=tabs.length;hiddenTabs=tabs.filter(t=>t.isSheetHidden()).length;
    // Never infer that an old data workbook is safe to publish just because
    // its visible tab is a notice. Version history/dependencies need review.
  }
  return {code:row.code,type:row.type,backupPrivate:true,noticeOnly,hiddenTabs,tabCount,
    access:access===DriveApp.Access.PRIVATE?'restricted':access===DriveApp.Access.ANYONE_WITH_LINK&&permission===DriveApp.Permission.VIEW?'link-viewer':'review',
    modifiedAt:f.getLastUpdated().toISOString(),checkedAt:new Date().toISOString(),
    anonymousAccessVerified:false};
}
function beaguAuditLegacyNoticeLinks() {
  // Return only status and registry codes, never raw IDs, private text or email.
  return beaguLegacyRows_().map(row=>{
    try{return beaguLegacyInspect_(row);}
    catch(_){return {code:row.code,type:row.type,access:'unverified',backupPrivate:null,noticeOnly:null,checkedAt:new Date().toISOString(),anonymousAccessVerified:false};}
  });
}
function beaguEnableLegacyDocNoticeShare(request) {
  // Owner-run only. An individually reviewed, exact revision is required.
  // Sheets (including hidden data tabs) are categorically excluded.
  if(!request||typeof request.code!=='string'||request.confirmation!=='BEAGU:NOTICE_VIEWER:'+request.code)
    throw Error('LEGACY_EXPLICIT_APPROVAL_REQUIRED');
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(5000))throw Error('LEGACY_CONTROL_BUSY');
  try{
    const row=beaguLegacyRows_().find(r=>r.code===request.code);
    if(!row||row.type!=='Docs')throw Error('LEGACY_SHEETS_SHARE_BLOCKED');
    const raw=PropertiesService.getScriptProperties().getProperty(BEAGU_LEGACY_APPROVAL_KEY_);
    const approvals=raw?JSON.parse(raw):{};
    if(!approvals||Array.isArray(approvals)||!Object.prototype.hasOwnProperty.call(approvals,row.code))
      throw Error('LEGACY_EXPLICIT_APPROVAL_REQUIRED');
    const a=approvals[row.code];
    const state=beaguLegacyInspect_(row);
    // These flags attest a separate owner review of comments, version history,
    // publication and old resource-key links. This helper does not prove them.
    if(!a||a.fileId!==row.fileId||a.modifiedAt!==state.modifiedAt||
       a.commentsReviewed!==true||a.historyReviewed!==true||a.publicationReviewed!==true||a.legacyUrlReviewed!==true||
       !state.backupPrivate||!state.noticeOnly||!['restricted','link-viewer'].includes(state.access))
      throw Error('LEGACY_APPROVAL_STALE_OR_UNSAFE');
    const file=beaguLegacyOwner_(DriveApp.getFileById(row.fileId));
    if(file.getLastUpdated().toISOString()!==state.modifiedAt)throw Error('LEGACY_SOURCE_CHANGED');
    if(state.access==='restricted')file.setSharing(DriveApp.Access.ANYONE_WITH_LINK,DriveApp.Permission.VIEW);
    const after=beaguLegacyInspect_(row);
    if(after.access!=='link-viewer'||!after.noticeOnly||!after.backupPrivate)throw Error('LEGACY_SHARE_READBACK_FAILED');
    // Google permission readback alone is NOT an unauthenticated browser test.
    return after;
  }finally{lock.releaseLock();}
}
