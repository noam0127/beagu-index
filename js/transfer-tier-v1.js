/* v2.02.45b — 초등교사 전보 급지(시·도교육청 공식 인사관리기준 별표).
 * Lv.1 이상 회원 전용. 서버 게이트: beagu-level-api action 'transfer_tiers'
 * (검증된 세션 access_level>=1 에게만 전체 지도를 돌려준다. 비회원·Lv.0은 401/403).
 * 승진가산점(도서·벽지·접적 지정 · 연구학교 · 교육실습학교 · 추가 지역가산점)과는
 * 다른 제도이므로 별도 배지(📍 급지 · 연도)로 표시하고, 승진가산점 행에는 섞지 않는다.
 * 모든 값은 항목의 school_year 학년도 기준이며 2027학년도 현행 값이 아니다.
 * v2.02.45b(석담님 2027-01-01 23:39 지시):
 *  · 「행정동 공시가격」 바로 아래(하단)에 「전보 급지」·「승진 가산점」을 나란히 둔다(order:6).
 *  · 급지 상자는 <button> — 누르면 급지 정보 팝오버(시도·기준학년도·등급명·현행 값 아님·별개 제도·
 *    해당 시도 regulations[sido].transfer 의 title·max_years_by_tier·공식 URL 링크)가 열린다.
 *    Esc·바깥(배경) 클릭·닫기 버튼으로 닫힘. Lv.1+ 에서만 동작하고 권한 하락·로그아웃 시 닫고 DOM 제거.
 *  · 급지 상자 아래 「전보 규정 →」 텍스트 링크는 두지 않는다(규정 링크는 팝오버 안에만).
 * 데이터는 메모리에만 둔다(저장소·캐시 저장 없음). 로그아웃·등급 하락·pagehide·숨김 때 비운다. */
(function(root){
'use strict';
if(!root||!root.document)return;
const LEVEL_KEY='beagu-level-session-v1',MEMBER_KEY='beagu-member-login-session-v2';
let state={token:'',data:null,loading:null,loadingToken:''};
let popover=null;
const tokenOf=()=>{try{const a=root.localStorage.getItem(LEVEL_KEY)||'';if(/^[a-f0-9]{64}$/.test(a))return a;const b=root.localStorage.getItem(MEMBER_KEY)||'';return /^[a-f0-9]{64}$/.test(b)?b:'';}catch{return '';}};
// supabase-config.js의 SUPABASE_URL은 최상위 const(lexical)이라 window에 붙지 않는다 — 전역 식별자 우선, fallback은 정확한 프로젝트 주소.
const endpoint=()=>{const u=(typeof SUPABASE_URL==='string'&&SUPABASE_URL)||(typeof root.SUPABASE_URL==='string'&&root.SUPABASE_URL)||'https://snvzwrexuqavnfvzgxqj.supabase.co';return u+'/functions/v1/beagu-level-api';};
function emit(loaded){try{root.dispatchEvent(new CustomEvent('beagu:transfer-tiers',{detail:{loaded:!!loaded}}));}catch(_){}}
function ensureStyle(){
 const doc=root.document,id='beaguTransferTierStyle';
 if(!doc||!doc.createElement||doc.getElementById&&doc.getElementById(id))return;
 const st=doc.createElement('style');st.id=id;
 st.textContent=[
  // 「행정동 공시가격」(order:6) 바로 다음 칸 — 승진 가산점(order:7) 앞에 나란히 온다.
  'body.beagu-ui-page .school-card.school-glory-card .glory-facts .beagu-transfer-tier-meta{order:6!important}',
  'button.beagu-transfer-tier-trigger{appearance:none;-webkit-appearance:none;font:inherit;margin:0;cursor:pointer;text-align:left;-webkit-tap-highlight-color:transparent}',
  'button.beagu-transfer-tier-trigger:focus-visible{outline:3px solid #93c5fd;outline-offset:2px}',
  'button.beagu-transfer-tier-trigger.glory-context-tag{border:1px solid currentColor;border-radius:7px;padding:3px 8px;background:transparent;color:inherit;font-size:12px;font-weight:650;line-height:1.5;min-height:28px}',
  'button.beagu-transfer-tier-trigger.beagu-feed-promotion-tag{font:inherit;font-size:12px;font-weight:750;line-height:1.45;color:#1d4ed8;background:#eef4ff;border:1px solid #b9cdf5;border-radius:999px;padding:1px 7px}',
  'button.beagu-transfer-tier-trigger.report-reference-value{border:1px solid #9fd3bf;border-radius:9px;padding:2px 8px;background:#f2fbf7;color:#0e6b52;cursor:pointer}',
  '.beagu-transfer-popover-backdrop{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(15,23,42,.48);box-sizing:border-box}',
  '.beagu-transfer-popover{position:relative;width:100%;max-width:360px;max-height:85vh;overflow:auto;box-sizing:border-box;padding:20px 18px 16px;border-radius:16px;background:#fff;color:#14213b;box-shadow:0 18px 48px rgba(15,23,42,.28);text-align:left;font-size:13px;line-height:1.55;letter-spacing:-.01em}',
  '.beagu-transfer-popover-close{position:absolute;top:6px;right:6px;width:40px;height:40px;border:0;border-radius:50%;background:#eef3fa;color:#334155;font-size:22px;line-height:1;cursor:pointer}',
  '.beagu-transfer-popover-close:focus-visible{outline:3px solid #93c5fd;outline-offset:2px}',
  '.beagu-transfer-popover-kicker{margin:0 0 2px;font-size:11.5px;font-weight:750;color:#0e6b52}',
  '.beagu-transfer-popover-title{margin:0 28px 10px 0;font-size:18px;line-height:1.35;font-weight:800;letter-spacing:-.02em}',
  '.beagu-transfer-popover-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 10px;padding:10px;border:1px solid #e1e9f2;border-radius:10px;background:#f8fbff}',
  '.beagu-transfer-popover-facts div{min-width:0}',
  '.beagu-transfer-popover-facts dt{margin:0 0 2px;font-size:11px;color:#64748b}',
  '.beagu-transfer-popover-facts dd{margin:0;font-size:14px;font-weight:750;overflow-wrap:anywhere}',
  '.beagu-transfer-popover-note{margin:6px 0 0;font-size:12px;line-height:1.55;color:#475569;word-break:keep-all}',
  '.beagu-transfer-popover-reg{margin:12px 0 0;padding:10px 0 0;border-top:1px solid #edf1f6;display:grid;gap:4px}',
  '.beagu-transfer-popover-reg-title{margin:0;font-size:12.5px;font-weight:750;color:#14213b}',
  '.beagu-transfer-popover-reg-line{margin:0;font-size:12px;color:#475569;overflow-wrap:anywhere}',
  '.beagu-transfer-popover-reg-status{margin:0;font-size:11.5px;font-weight:700;color:#0e6b52}',
  '.beagu-transfer-popover-scopes{margin:10px 0 0;padding:10px 0 0;border-top:1px solid #edf1f6;display:grid;gap:8px}',
  '.beagu-transfer-popover-scope{margin:0;padding:8px 10px;border:1px solid #e1e9f2;border-radius:10px;background:#f8fbff}',
  '.beagu-transfer-popover-scope-label{margin:0 0 2px;font-size:11px;color:#64748b;font-weight:650}',
  '.beagu-transfer-popover-scope-value{margin:0;font-size:15px;font-weight:800;color:#14213b;overflow-wrap:anywhere}',
  '.beagu-transfer-popover-link{display:inline-flex;align-items:center;min-height:36px;margin-top:4px;font-size:12.5px;font-weight:750;color:#0e6b52;text-decoration:underline;overflow-wrap:anywhere}',
  '.beagu-transfer-popover-link-reference{color:#64748b;font-weight:650}'
 ].join('\n');
 (doc.head||doc.documentElement).appendChild(st);
}
function removeAll(doc){
 if(!doc||!doc.querySelectorAll)return;
 for(const n of doc.querySelectorAll('[data-beagu-transfer-tier],[data-beagu-transfer-tier-affil]'))n.remove();
}
function closePopover(restoreFocus){
 if(!popover)return;
 const {backdrop,anchor,keyHandler}=popover;
 popover=null;
 try{root.document.removeEventListener('keydown',keyHandler,true);}catch(_){}
 if(anchor&&anchor.setAttribute)anchor.setAttribute('aria-expanded','false');
 if(backdrop&&backdrop.parentNode)backdrop.parentNode.removeChild(backdrop);
 if(restoreFocus&&anchor&&anchor.isConnected){try{anchor.focus({preventScroll:true});}catch(_){try{anchor.focus();}catch(__){}}}
}
function clear(){
 closePopover(false);
 state={token:'',data:null,loading:null,loadingToken:''};
 removeAll(root.document);
 emit(false);
}
function isLoaded(){return !!state.data&&state.token===tokenOf();}
function get(id){
 const key=String(id||'');
 if(!isLoaded()||!Object.prototype.hasOwnProperty.call(state.data.schools||{},key))return null;
 const rec=state.data.schools[key];
 return rec&&typeof rec==='object'&&Array.isArray(rec.entries)&&rec.entries.length?rec:null;
}
function latestEntries(rec){
 if(!rec||!Array.isArray(rec.entries)||!rec.entries.length)return [];
 const sorted=[...rec.entries].sort((a,b)=>(Number(b.school_year)||0)-(Number(a.school_year)||0)||String(a.source_region||'').localeCompare(String(b.source_region||'')));
 const y=Number(sorted[0].school_year)||0;
 const same=sorted.filter(e=>(Number(e.school_year)||0)===y);
 // 대표 entry 를 앞에: 관내(local) 전보용이 있으면 우선, 나머지는 원래 순서.
 return same.sort((a,b)=>(a.scope==='local'?0:1)-(b.scope==='local'?0:1));
}
// v2.02.45b(추가 예방): 최신 학년도에 관내(local)·관외(province) 2개 entry 가 있을 수 있어
// 대표 entry 는 local 우선, 없으면 첫 entry(그마저 없으면 province)를 고른다.
function latestEntry(rec){const list=latestEntries(rec);return list.find(e=>e&&e.scope==='local')||list[0]||null;}
function validUrl(u){return typeof u==='string'&&/^https?:\/\/\S+$/.test(u);}
function regulation(region,kind){
 if(!isLoaded())return null;
 const regs=state.data.regulations;if(!regs||typeof regs!=='object')return null;
 const sido=String(region||'');
 const branch=regs[sido]&&typeof regs[sido]==='object'?regs[sido][kind==='promotion'?'promotion':'transfer']:null;
 return branch&&typeof branch==='object'?branch:null;
}
// v2.02.45b(추가 예방): regulations[sido].promotion 은 status==='verified_official'(강원·경남·경북·대구·부산)만
// 「공식 원문 확정」 링크로 활성 표시한다. posted_unverified/cited_or_past/registry_reference 는 일반 참고·미확인 안내.
// (transfer 는 verified_official 15시도뿐이라 안전 — status 가 없는 기존 부산 2025 PDF 자료는 공식 확인분으로 호환한다.)
const REG_STATUS_LABEL={verified_official:'공식 원문 확정',posted_unverified:'게시 확인 · 본문 미확인',cited_or_past:'타 문서 인용 · 과거 자료',registry_reference:'규정 목록 참고 링크',candidate_unverified:'후보 자료 · 원문 미확인'};
function regStatus(reg){return reg&&typeof reg.status==='string'?reg.status:'';}
function regVerified(reg){const s=regStatus(reg);if(s)return s==='verified_official';return true;}
function regStatusLabel(reg){const s=regStatus(reg);return s?(REG_STATUS_LABEL[s]||s):'공식 원문 확정';}
function regHref(reg){if(!reg)return '';return validUrl(reg.url)?reg.url:(validUrl(reg.source_url)?reg.source_url:'');}
// tier_text 가 있으면 그대로 쓴다(「Ⅰ구역」·「동-1 학교군」·「나급교」처럼 이미 완성된 급지명).
// 없을 때만 기존 tier + '급지' 로 폴백한다(「가」→「가급지」).
function tierTextFor(entry){
 if(!entry)return '';
 const raw=typeof entry.tier_text==='string'?entry.tier_text.trim():'';
 if(raw)return raw;
 const tier=String(entry.tier==null?'':entry.tier).trim();
 return tier?tier+'급지':'';
}
function labelFor(entry){return entry?'📍 '+tierTextFor(entry)+' · '+String(entry.school_year||''):'';}
function titleFor(rec,entry){
 if(!rec||!entry)return '';
 const parts=[];
 parts.push(String(entry.school_year||'')+'학년도 '+(rec.region||'')+' 초등교사 전보 급지 — '+tierTextFor(entry));
 if(entry.scope_label)parts.push(String(entry.scope_label));
 const src=[entry.source_title,entry.source_section].filter(Boolean).join(' ');
 if(src)parts.push(src);
 if(Number.isInteger(entry.source_pdf_page))parts.push('PDF '+entry.source_pdf_page+'쪽'+(Number.isInteger(entry.source_print_page)?'(인쇄 '+entry.source_print_page+'쪽)':''));
 parts.push(String(entry.school_year||'')+'학년도 기준이며 2027학년도 현행 값이 아님');
 parts.push('도서·벽지·승진가산점과 별개의 전보 제도');
 return parts.join(' · ');
}
function badges(id){const rec=get(id),entry=latestEntry(rec);return entry?[labelFor(entry)]:[];}
function regLink(region,kind){
 const reg=regulation(region,kind);
 const href=regHref(reg);
 if(!reg||!href||!regVerified(reg))return null;
 return {href,label:kind==='promotion'?'승진 규정 →':'전보 규정 →',title:(reg.title?reg.title+' · ':'')+(kind==='promotion'?'승진 규정 원문 보기 (새 탭)':'전보 규정 원문 보기 (새 탭)'),status:regStatus(reg)||'verified_official',verified:true};
}
function regReference(region,kind){
 const reg=regulation(region,kind);
 if(!reg)return null;
 return {title:reg.title?String(reg.title):'',status:regStatus(reg)||'verified_official',verified:regVerified(reg),statusLabel:regStatusLabel(reg),href:regHref(reg)};
}
function addText(doc,parent,tag,cls,text){
 const n=doc.createElement(tag);if(cls)n.className=cls;n.textContent=String(text);parent.append(n);return n;
}
function sourceLine(entry){
 const src=[entry.source_title,entry.source_section].filter(Boolean).join(' ');
 if(!src&&!Number.isInteger(entry.source_pdf_page))return '';
 let line=src||'공식 인사관리기준 별표';
 if(Number.isInteger(entry.source_pdf_page))line+=' · PDF '+entry.source_pdf_page+'쪽'+(Number.isInteger(entry.source_print_page)?'(인쇄 '+entry.source_print_page+'쪽)':'');
 return '근거: '+line;
}
function scopeName(rec,entry){
 if(entry.scope_label)return String(entry.scope_label);
 const legend=state.data&&state.data.scope_legend;
 if(legend&&entry.scope&&legend[entry.scope])return String(legend[entry.scope]);
 if(entry.scope==='local')return '관내 전보용';
 if(entry.scope==='province')return '관외 전보용';
 if(entry.scope==='school_group')return '학교군(급지 아님)';
 if(entry.scope==='joint')return '관내·관외 공동 급지';
 return '';
}
function popoverNode(doc,id,rec,entry){
 const region=String(rec.region||''),year=String(entry.school_year||'');
 const entries=latestEntries(rec);
 const backdrop=doc.createElement('div');backdrop.className='beagu-transfer-popover-backdrop';backdrop.dataset.beaguTransferTier='popover';
 const dialog=doc.createElement('div');dialog.className='beagu-transfer-popover';
 dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-labelledby','beaguTransferPopoverTitle');dialog.tabIndex=-1;
 const close=doc.createElement('button');close.type='button';close.className='beagu-transfer-popover-close';close.setAttribute('aria-label','전보 급지 정보 닫기');close.textContent='×';
 dialog.append(close);
 addText(doc,dialog,'p','beagu-transfer-popover-kicker','전보 급지');
 const title=addText(doc,dialog,'h3','beagu-transfer-popover-title',labelFor(entry));title.id='beaguTransferPopoverTitle';
 const dl=doc.createElement('dl');dl.className='beagu-transfer-popover-facts';
 for(const [k,v] of [['시도',region||'확인 필요'],['기준학년도',year?year+'학년도':'확인 필요'],['급지',tierTextFor(entry)||'확인 필요']]){
  const wrap=doc.createElement('div');addText(doc,wrap,'dt','',k);addText(doc,wrap,'dd','',v);dl.append(wrap);
 }
 dialog.append(dl);
 addText(doc,dialog,'p','beagu-transfer-popover-note',(year?year+'학년도':'해당 학년도')+' 기준이며 2027학년도 현행 값이 아닙니다.');
 addText(doc,dialog,'p','beagu-transfer-popover-note','도서·벽지·승진가산점과 별개의 전보 제도입니다.');
 // v2.02.45b(추가 예방): 최신 학년도에 관내·관외 등 scope_label 이 여러 개면 scope_label 별로 모두 보여 준다.
 const scoped=entries.length>1||entries.some(e=>e&&(e.scope_label||e.scope));
 if(scoped){
  const box=doc.createElement('div');box.className='beagu-transfer-popover-scopes';
  addText(doc,box,'p','beagu-transfer-popover-reg-title','적용 급지 ('+(year?year+'학년도':'기준 학년도')+' 전체)');
  for(const item of entries){
   const card=doc.createElement('div');card.className='beagu-transfer-popover-scope';
   if(item.scope)card.dataset.scope=String(item.scope);
   const name=scopeName(rec,item);
   if(name)addText(doc,card,'p','beagu-transfer-popover-scope-label',name);
   addText(doc,card,'p','beagu-transfer-popover-scope-value',tierTextFor(item)||String(item.tier||'확인 필요'));
   const line=sourceLine(item);if(line)addText(doc,card,'p','beagu-transfer-popover-note',line);
   box.append(card);
  }
  dialog.append(box);
 }else{
  const line=sourceLine(entry);if(line)addText(doc,dialog,'p','beagu-transfer-popover-note',line);
 }
 const reg=regulation(region,'transfer');
 if(reg){
  const box=doc.createElement('div');box.className='beagu-transfer-popover-reg';
  if(reg.title)addText(doc,box,'p','beagu-transfer-popover-reg-title',reg.title);
  const verified=regVerified(reg),statusLabel=regStatusLabel(reg);
  addText(doc,box,'p','beagu-transfer-popover-reg-status',verified?'규정 상태: '+statusLabel:'규정 상태: '+statusLabel+' — 공식 원문 확정 전 참고 자료');
  const my=reg.max_years_by_tier;
  if(my&&typeof my==='object'&&!Array.isArray(my)){
   const parts=Object.keys(my).map(k=>k+' '+String(my[k])+'년').filter(Boolean);
   if(parts.length)addText(doc,box,'p','beagu-transfer-popover-reg-line','급지별 최대 근무연한: '+parts.join(' · '));
  }
  if(reg.note)addText(doc,box,'p','beagu-transfer-popover-reg-line',reg.note);
  const href=regHref(reg);
  if(href){
   const a=doc.createElement('a');a.className='beagu-transfer-popover-link'+(verified?'':' beagu-transfer-popover-link-reference');a.href=href;a.target='_blank';a.rel='noopener noreferrer';
   a.textContent=verified?'전보 규정 원문 보기 →':'참고 링크(공식 원문 확정 전) →';
   a.title=(reg.title?reg.title+' · ':'')+(verified?'':statusLabel+' · ')+(region||'해당 시도')+' 전보 규정 '+(verified?'원문 보기':'참고 링크')+' (새 탭)';
   a.setAttribute('aria-label',(region||'해당 시도')+' 전보 규정 '+(verified?'원문 보기':'참고 링크')+' (새 탭)');
   box.append(a);
  }
  if(box.childNodes.length)dialog.append(box);
 }
 backdrop.append(dialog);
 return {backdrop,dialog,close};
}
function openPopover(anchor,id){
 const rec=get(id);if(!rec)return false;
 const entry=latestEntry(rec);if(!entry)return false;
 ensureStyle();
 closePopover(false);
 const doc=root.document;
 const {backdrop,dialog,close}=popoverNode(doc,id,rec,entry);
 const keyHandler=e=>{if(e.key==='Escape'||e.key==='Esc'||e.keyCode===27){e.preventDefault();closePopover(true);}};
 backdrop.addEventListener('click',e=>{if(e.target===backdrop)closePopover(true);});
 close.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();closePopover(true);});
 popover={anchor,backdrop,keyHandler};
 doc.addEventListener('keydown',keyHandler,true);
 (doc.body||doc.documentElement).append(backdrop);
 if(anchor&&anchor.setAttribute)anchor.setAttribute('aria-expanded','true');
 try{dialog.focus({preventScroll:true});}catch(_){try{dialog.focus();}catch(__){}}
 return true;
}
function onTriggerClick(e){
 const t=e.target;
 const a=t&&t.closest?t.closest('[data-beagu-transfer-tier-badge]'):null;
 if(!a||!root.document.contains(a))return;
 e.preventDefault();e.stopPropagation();
 if(!isLoaded())return;
 const id=String(a.dataset.beaguTransferTierSchool||'');
 if(!id||!get(id))return;
 if(popover&&popover.anchor===a){closePopover(true);return;}
 openPopover(a,id);
}
function triggerButton(doc,id,rec,entry,extraClass){
 const b=doc.createElement('button');b.type='button';
 b.className=extraClass+' beagu-transfer-tier-trigger';
 b.textContent=labelFor(entry);
 b.title=titleFor(rec,entry);
 b.dataset.beaguTransferTierBadge=String(entry.tier||'')+'|'+String(entry.school_year||'');
 b.dataset.beaguTransferTierSchool=String(id);
 b.setAttribute('aria-haspopup','dialog');
 b.setAttribute('aria-expanded','false');
 b.setAttribute('aria-label',labelFor(entry)+' · 전보 급지 정보 보기');
 return b;
}
// v2.02.45c(석담님 2027-01-02 01:26 지시): 기본카드에서 급지 자료가 없는 학교도
// 승진 가산점 「해당 없음」과 같은 결로 「전보 급지 · 미확인」을 명시한다.
// v2.02.47 후보(석담님 2027-01-02 12:53·12:55 지시): 「확인된 자료 없음」이 너무 길어 빈 값 문구를 「미확인」으로 줄인다.
//  - title 툴팁의 뜻풀이(공개된 전보 급지 자료가 없는 학교 · 도서·벽지·승진가산점과 별개)는 그대로 둔다.
//  - 자료(transfer_tiers)를 아직 받지 못했거나 실패한 상태는 '없음'이 아니라 '모름'이므로 아무것도 단정하지 않는다
//    (load()가 성공하면 decorateCards가 카드 전체를 다시 장식한다).
//  - 자료가 있는 학교는 기존처럼 클릭 팝오버가 열리는 급지 배지 버튼을 그대로 둔다.
function emptyValue(doc,text){
 const s=doc.createElement('strong');
 s.className='glory-fact-value glory-context-value beagu-transfer-tier-empty';
 s.textContent=text||'미확인';
 s.title='공개된 전보 급지 자료가 없는 학교입니다. 도서·벽지·승진가산점과 별개의 전보 제도입니다.';
 return s;
}
function decorateCard(card){
 if(!card||!card.querySelector)return false;
 const level=Number(card.dataset?.accessLevel||0),id=String(card.dataset?.schoolId||'');
 if(level<1||!id)return false;
 ensureStyle();
 for(const old of card.querySelectorAll('[data-beagu-transfer-tier],[data-beagu-transfer-tier-affil]'))old.remove();
 if(!isLoaded())return false;
 const rec=get(id),entry=latestEntry(rec);
 const doc=root.document;
 // 1) 기본카드(공용 createCard): 「전보 급지」 행을 승진 가산점 행 옆에 따로 만든다.
 const promoRow=card.querySelector('.beagu-promotion-meta');
 if(promoRow&&promoRow.parentNode){
  const row=doc.createElement('div');
  row.className='glory-fact glory-context-row beagu-transfer-tier-meta'+(entry?'':' beagu-transfer-tier-meta-empty');
  row.dataset.beaguTransferTier='1';
  const label=doc.createElement('span');label.className='glory-fact-label glory-context-label';label.textContent='전보 급지';
  if(entry){
   const tags=doc.createElement('div');tags.className='glory-context-tags';
   tags.append(triggerButton(doc,id,rec,entry,'glory-context-tag beagu-transfer-tier-tag'));
   row.append(label,tags);
  }else{
   row.dataset.beaguTransferTierEmpty='1';
   row.append(label,emptyValue(doc));
  }
  promoRow.parentNode.insertBefore(row,promoRow);
  return true;
 }
 // 2) 압축 피드 카드: 소속 줄에 버튼 배지를 붙인다(자료가 없으면 소속 줄에는 아무것도 덧붙이지 않는다).
 const aff=card.querySelector('.beagu-feed-affiliation');
 if(aff&&entry){
  const sep=doc.createElement('span');sep.className='beagu-feed-promotion-sep';sep.dataset.beaguTransferTierAffil='sep';sep.textContent=' · ';
  const b=triggerButton(doc,id,rec,entry,'beagu-feed-promotion-tag beagu-feed-transfer-tag');
  b.dataset.beaguTransferTierAffil='1';
  aff.append(sep,b);
  return true;
 }
 return false;
}
function decorateCards(scope){
 const doc=scope||root.document;
 if(!doc||!doc.querySelectorAll)return 0;
 let n=0;
 for(const card of doc.querySelectorAll('.school-card[data-school-id]'))if(decorateCard(card))n++;
 return n;
}
function load(token){
 const t=/^[a-f0-9]{64}$/.test(String(token||''))?String(token):tokenOf();
 if(!t||!endpoint())return Promise.resolve(false);
 if(state.data&&state.token===t)return Promise.resolve(true);
 if(state.loading&&state.loadingToken===t)return state.loading;
 const request=(async()=>{
  try{
   const res=await fetch(endpoint(),{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Beagu-Session':t},body:JSON.stringify({action:'transfer_tiers'})});
   if(!res.ok)return false;
   const data=await res.json();
   if(!data||typeof data!=='object'||!data.schools||typeof data.schools!=='object'||Array.isArray(data.schools))return false;
   if(tokenOf()!==t)return false;
   state={token:t,data:{schools:data.schools,regulations:data.regulations&&typeof data.regulations==='object'?data.regulations:{},scope_legend:data.scope_legend&&typeof data.scope_legend==='object'?data.scope_legend:{},count:Number(data.count)||Object.keys(data.schools).length,years:Array.isArray(data.years)?data.years:[]},loading:null,loadingToken:''};
   decorateCards(root.document);
   emit(true);
   return true;
  }catch(_){return false;}
  finally{if(state.loadingToken===t&&state.loading===request){state.loading=null;state.loadingToken='';}}
 })();
 state.loading=request;state.loadingToken=t;
 return request;
}
try{ensureStyle();}catch(_){}
if(typeof root.addEventListener==='function'){
 for(const e of ['beagu:level-state-change','beagu:participation-logged-out','beagu:challenge-access-revoked'])root.addEventListener(e,clear);
 root.addEventListener('pagehide',clear);
 root.addEventListener('storage',e=>{if(e.key===null||e.key===LEVEL_KEY||e.key===MEMBER_KEY)clear();});
 root.document.addEventListener('visibilitychange',()=>{if(root.document.hidden)clear();});
}
if(root.document&&typeof root.document.addEventListener==='function')root.document.addEventListener('click',onTriggerClick,true);
root.BeaguTransferTier=Object.freeze({load,get,isLoaded,clear,decorateCard,decorateCards,badges,labelFor,tierTextFor,titleFor,latestEntry,latestEntries,regulation,regLink,regReference,regStatus,regVerified,regStatusLabel,openPopover,closePopover,regulations:()=>isLoaded()?state.data.regulations:null,all:()=>isLoaded()?state.data:null,
 get count(){return state.data?Number(state.data.count)||Object.keys(state.data.schools).length:0;}});
})(window);
