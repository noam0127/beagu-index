/* R5 staged explorer. No network/storage here; verified independent provider is required.
 * The current product explicitly passes enabled:false, provider:null. */
import {createTypeListController} from './mbti-type-list-model-v1.mjs';
export function mountTypeExplorer({root,schools,enabled,provider}={}){
 if(enabled!==true||!root||!Array.isArray(schools)||!provider||![provider.getAccess,provider.readPage,provider.subscribe].every(f=>typeof f==='function'))return null;
 const cards=Array.from(root.querySelectorAll('.mbti-grid details[id]')).filter(d=>/^[EI][SN][TF][JP]$/.test(d.id));
 if(cards.length!==16||new Set(cards.map(c=>c.id)).size!==16||cards.some(c=>!c.querySelector('.mbti-desc')))return null;
 const directory=new Map(schools.map(s=>[s.id,s]));
 if(directory.size!==schools.length)return null;
 let selected=null,destroyed=false;const panels=new Map(),detach=[];
 const node=(tag,label,cls)=>{const el=document.createElement(tag);if(label!==undefined)el.textContent=label;if(cls)el.className=cls;return el};
 function emptyAll(){for(const p of panels.values()){p.content.replaceChildren();p.content.hidden=true;p.button.setAttribute('aria-expanded','false')}}
 function render(view){
  emptyAll();if(destroyed||!selected||!selected.open||document.hidden||view.status==='idle')return;
  const panel=panels.get(selected.id);if(!panel)return;const host=panel.content;
  host.hidden=false;panel.button.setAttribute('aria-expanded','true');
  if(view.status==='locked'){
   host.append(node('p','학교 MBTI 참여로 열람권을 얻거나 기존 Lv.2 이상 인증이 필요합니다.'));
   const a=node('a','우리 학교 MBTI 찾기');a.href='#mbtiDiscoveryTitle';host.append(a);return;
  }
  if(view.status==='loading'){host.append(node('p','해당 유형의 학교를 확인하는 중…'));return}
  if(view.status==='expired'||view.status==='unavailable'){
   host.append(node('p',view.status==='expired'?'열람 시간이 만료되었습니다. 다시 확인해 주세요.':'학교 목록을 확인하지 못했습니다. 학교 수가 0이라는 뜻은 아닙니다.'));
   const retry=node('button','다시 확인');retry.type='button';retry.addEventListener('click',()=>open(selected,1));host.append(retry);return;
  }
  if(view.status!=='ready'||view.type!==selected.id)return;
  host.append(node('p',view.type+' · 공개 승인 학교 '+view.total.toLocaleString('ko-KR')+'개교','mbti-type-list-total'));
  if(view.level!==null)host.append(node('small','현재 MBTI 열람 Lv.'+view.level));
  if(!view.rows.length)host.append(node('p',view.total===0?'해당 유형의 공개 승인 학교가 없습니다.':'목록이 변경되었거나 이 페이지에 남은 학교가 없습니다. 이전 페이지를 확인하세요.'));
  const list=node('ul',undefined,'mbti-type-list-rows');
  for(const school of view.rows){
   const li=node('li'),a=node('a',undefined,'mbti-type-list-school');
   a.href='school-report.html?school_id='+encodeURIComponent(school.id);
   const line=node('span',undefined,'mbti-discovery-line');line.append(node('strong',school.name),node('span',school.type,'mbti-discovery-type is-known'));
   a.append(line,node('small',school.region||'지역 정보 미제공'));li.append(a);list.append(li);
  }
  host.append(list);
  if(view.previous||view.next){
   const nav=node('div',undefined,'mbti-type-list-nav'),prev=node('button','이전'),next=node('button','다음');
   prev.type=next.type='button';prev.disabled=!view.previous;next.disabled=!view.next;
   const c=selected;prev.addEventListener('click',()=>open(c,view.page-1));next.addEventListener('click',()=>open(c,view.page+1));
   nav.append(prev,node('span',view.page+' / '+view.last),next);host.append(nav);
  }
 }
 const controller=createTypeListController({getAccess:()=>provider.getAccess(),getDirectory:()=>directory,readPage:v=>provider.readPage(v),render,makeAbort:()=>new AbortController(),schedule:(fn,ms)=>setTimeout(fn,ms),cancelSchedule:id=>clearTimeout(id)});
 function invalidate(){selected=null;controller.reset()}
 function open(card,page=1){if(destroyed||!card?.open||document.hidden)return;selected=card;void controller.load(card.id,page)}
 for(const card of cards){
  const wrap=node('section',undefined,'mbti-type-list'),heading=node('h3',card.id+' 유형의 학교들'),button=node('button','해당 유형 학교 보기'),content=node('div');
  button.type='button';button.setAttribute('aria-expanded','false');content.id='mbtiTypeList-'+card.id;button.setAttribute('aria-controls',content.id);content.hidden=true;content.setAttribute('aria-live','polite');
  wrap.append(heading,button,content);card.querySelector('.mbti-desc').append(wrap);panels.set(card.id,{wrap,button,content});
  const click=()=>{if(selected===card&&button.getAttribute('aria-expanded')==='true')invalidate();else open(card)};
  const toggle=()=>{if(selected===card&&!card.open)invalidate()};
  button.addEventListener('click',click);card.addEventListener('toggle',toggle);
  detach.push(()=>{button.removeEventListener('click',click);card.removeEventListener('toggle',toggle);wrap.remove()});
 }
 // Provider must signal every auth generation change, revocation and expiry.
 let unsub;try{unsub=provider.subscribe(invalidate)}catch{unsub=null}
 if(typeof unsub!=='function'){destroyed=true;invalidate();detach.forEach(f=>f());return null}
 const onHide=()=>{if(document.hidden)invalidate()};
 document.addEventListener('visibilitychange',onHide);window.addEventListener('pagehide',invalidate);
 window.addEventListener('beagu:level-state-change',invalidate);window.addEventListener('beagu:participation-logged-out',invalidate);
 return Object.freeze({destroy(){if(destroyed)return;destroyed=true;invalidate();unsub();document.removeEventListener('visibilitychange',onHide);window.removeEventListener('pagehide',invalidate);window.removeEventListener('beagu:level-state-change',invalidate);window.removeEventListener('beagu:participation-logged-out',invalidate);detach.forEach(f=>f())}});
}
