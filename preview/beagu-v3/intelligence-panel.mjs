// DEV-0713: isolated, explicit research panel. No live endpoint, token, persistent cache or provider.
// Existing chat/navigation remain unchanged. Server decides actual permissions, never the UI.
import {researchCards,validProjectedResearchGroup,loadResearch,RESEARCH_SOURCE} from './research.mjs';
import {createBedubasePanel} from './bedubase-panel.mjs';
import {withDeadline} from './chat-lifecycle.mjs';
import {schoolCommand,validateSchoolReply} from './school-panel-evidence.mjs';
import {publicDirectory,lookupSchools,schoolLink} from './core.mjs';
import {assertDirectoryFreshness,DirectoryFreshnessError} from './directory-handoff.mjs';
import {readPublicJson} from './public-json.mjs';
const levels=Object.freeze([
 Object.freeze({id:0,title:'안내 지능',description:'공개 정보와 연구 안내'}),
 Object.freeze({id:1,title:'탐색 지능',description:'인증 자료를 활용한 탐색'}),
 Object.freeze({id:2,title:'연구 지능',description:'여러 연도 연구의 근거 확인'}),
 Object.freeze({id:3,title:'동반 지능',description:'동의한 관심사와 맞춤 분석'})
]);
export const intelligenceLevels=levels;
const years=[2023,2024,2025,2026,'change'];
const exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const failure=code=>({ok:false,code});
const errors=['unauthorized','authorization_changed','level_locked','source_locked','source_unavailable','source_stale','reference_changed','cancelled','timeout','busy','rate_limited','unavailable','unsupported'];
const depths=['guide','explore','research'];
function command(mode,year){
 if(!Number.isInteger(mode)||mode<0||mode>2||(!years.includes(year)&&!(year==='all'&&mode===2)))return null;
 return {mode,queries:[year==='all'?{source:'researchDeep',years:[2023,2024,2025,2026]}:{source:'publicResearch',year}]};
}
export function validateIntelligenceResearchReply(req,reply,now=Date.now()){
 if(!req||!Array.isArray(req.queries)||req.queries.length!==1)return failure('unavailable');
 const q=req.queries[0];
 const canonical=command(req.mode,q?.source==='researchDeep'?'all':q?.year);
 if(!canonical||JSON.stringify(canonical)!==JSON.stringify(req))return failure('unavailable');
 if(exact(reply,['ok','code'])&&reply.ok===false&&errors.includes(reply.code))return failure(reply.code);
 if(!exact(reply,['ok','mode','depth','results'])||reply.ok!==true||reply.mode!==req.mode||reply.depth!==depths[req.mode]||!Array.isArray(reply.results)||reply.results.length!==1)return failure('unavailable');
 const r=reply.results[0],selected=q.source==='researchDeep'?q.years:[q.year];
 if(!exact(r,['source','provenance','groups','scope'])||r.source!==q.source||r.provenance!=='public_teacher_research_stories_v1'||typeof r.scope!=='string'||!r.scope.trim()||r.scope.length>1200||!Array.isArray(r.groups)||r.groups.length!==selected.length||!r.groups.every((g,i)=>validProjectedResearchGroup(g,selected[i],now))||new Set(r.groups.map(g=>g.asOf)).size!==1)return failure('unavailable');
 return {ok:true,groups:JSON.parse(JSON.stringify(r.groups)),scope:r.scope};
}
export function createIntelligencePanelController({readLocal,readDirectory=signal=>readPublicJson('directory',fetch,signal),request=null,isCurrent=()=>false,onChange=()=>{},clock=Date.now,deadlineMs=10000,makeController=()=>new AbortController()}={}){
 if(![readLocal,readDirectory,isCurrent,onChange,clock,makeController].every(f=>typeof f==='function')||request!==null&&typeof request!=='function'||!Number.isSafeInteger(deadlineMs)||deadlineMs<1||deadlineMs>12000)throw Error('invalid panel configuration');
 let grant=null,mode=0,year=2026,phase='idle',issue=null,groups=[],scope='',active=null,timer=null,kind='research',candidates=[],selected=[],directoryDate=null,schoolEvidence=null;
 const copy=x=>JSON.parse(JSON.stringify(x));
 const snapshot=()=>({mode,year,maxLevel:grant?.level??0,phase,issue,groups:copy(groups),scope,kind,candidates:copy(candidates),selected:copy(selected),directoryDate,schoolEvidence:copy(schoolEvidence)});
 const emit=()=>{try{onChange(snapshot())}catch{}};
 function cancel(){const t=active;active=null;t?.controller.abort()}
 function clear(){cancel();groups=[];scope='';schoolEvidence=null;phase='idle';issue=null}
 function clearSchools(){candidates=[];selected=[];directoryDate=null;kind='research'}
 function detach(){clearTimeout(timer);timer=null;grant=null;mode=0;year=2026;clear();clearSchools();emit()}
 function live(g){try{return !!g&&g===grant&&g.expiresAt>clock()&&isCurrent(g.lease)===true}catch{return false}}
 function schedule(){clearTimeout(timer);if(!grant)return;if(!live(grant)){detach();return}timer=setTimeout(schedule,Math.min(grant.expiresAt-clock(),2147483647))}
 function attach(next){
  // Only a trusted host may call attach after a live server check. The unmounted service
  // currently verifies Lv0~2, so Lv3 is deliberately not enabled even with a supplied badge.
  detach();
  if(!request||!exact(next,['level','expiresAt','lease'])||![1,2].includes(next.level)||!Number.isSafeInteger(next.expiresAt)||next.expiresAt<=clock()||!next.lease||typeof next.lease!=='object'||!Object.isFrozen(next.lease))return false;
  grant={...next};if(!live(grant)){detach();return false}schedule();emit();return true;
 }
 function select(value){
  if(grant&&!live(grant))detach();
  if(!Number.isInteger(value)||value<0||value>(grant?.level??0))return false;
  clear();clearSchools();mode=value;if(year==='all'&&mode!==2)year=2026;emit();return true;
 }
 function selectYear(value){if(!command(mode,value))return false;clear();year=value;emit();return true}
 function reset(){clear();clearSchools();emit()}
 function selectKind(value){
  if(grant&&!live(grant))detach();
  if(!['research','basic','annual','extended'].includes(value)||value!=='research'&&(mode===0||!live(grant))||value==='extended'&&mode!==2)return false;
  clear();clearSchools();kind=value;emit();return true;
 }
 function fresh(){try{assertDirectoryFreshness(directoryDate,clock());return true}catch{return false}}
 async function searchSchool(input){
  if(grant&&!live(grant)){detach();return false}
  if(kind==='research'||mode===0||!live(grant)||typeof input!=='string'||!input.trim()||input.length>80||!/^[가-힣A-Za-z0-9· .()-]+$/u.test(input))return false;
  const prior=copy(selected),priorDate=directoryDate;clear();candidates=[];selected=[];directoryDate=null;
  const g=grant,t={controller:makeController()};active=t;phase='loading';emit();
  const current=()=>active===t&&!t.controller.signal.aborted&&live(g);
  try{
   const raw=await withDeadline(t.controller.signal,readDirectory,deadlineMs);
   if(!current()){if(active===t)detach();return false}
   assertDirectoryFreshness(raw.generated_at,clock());
   const rows=publicDirectory(raw),found=lookupSchools(rows,input.trim(),'school');
   if(kind==='annual'&&priorDate===raw.generated_at)selected=prior.filter(p=>rows.some(r=>r.id===p.id&&r.name===p.name&&r.region===p.region&&r.district===p.district));
   candidates=[...selected,...found.items.filter(r=>!selected.some(p=>p.id===r.id))];directoryDate=raw.generated_at;phase='idle';issue=found.total?'choose_school':'no_school';return true;
  }catch(e){if(current()){phase='error';issue=e instanceof DirectoryFreshnessError&&e.code==='stale'?'source_stale':e?.message==='timeout'?'timeout':'unavailable'}else if(active===t)detach();return false}
  finally{if(active===t){active=null;emit()}}
 }
 function toggleSchool(id){
  if(!live(grant)){detach();return false}
  if(kind==='research'||!fresh())return false;
  const row=candidates.find(r=>r.id===id);if(!row)return false;
  if(selected.some(r=>r.id===id)){clear();selected=selected.filter(r=>r.id!==id);emit();return true}
  if(selected.length>=(kind==='annual'?2:1))return false;
  clear();selected=[...selected,row];emit();return true;
 }
 async function run(){
  if(active)return false;
  if(grant&&!live(grant)){detach();return false}
  const req=kind==='research'?command(mode,year):schoolCommand(mode,kind,selected.map(r=>r.id)),g=grant;
  if(kind!=='research'&&!fresh()){clear();clearSchools();phase='error';issue='source_stale';emit();return false}
  if(!req||mode>0&&!live(g))return false;
  const t={controller:makeController(),mode,year};active=t;groups=[];scope='';schoolEvidence=null;phase='loading';issue=null;emit();
  const current=()=>active===t&&!t.controller.signal.aborted&&mode===t.mode&&year===t.year&&(t.mode===0||live(g));
  try{
   if(!current())return false;
   const result=await withDeadline(t.controller.signal,async signal=>{
    if(!current()||signal.aborted)return failure('cancelled');
    if(t.mode===0){
     const raw=await readLocal(t.year,signal);
     const group={year:t.year,...researchCards(raw,t.year)};
     return validProjectedResearchGroup(group,t.year,clock())?{ok:true,groups:[group],scope:'공개 연구 원본 · 규칙형 조회'}:failure('unavailable');
    }
    const raw=await request(req,g.lease,signal);
    if(req.queries[0].source.startsWith('school'))return validateSchoolReply(req,raw);
    return validateIntelligenceResearchReply(req,raw,clock());
   },deadlineMs);
   if(!current()){if(active===t&&t.mode>0)detach();return false}
   if(result.ok!==true){
    if(['unauthorized','authorization_changed','level_locked'].includes(result.code)){detach();return false}
    phase='error';issue=result.code;return false;
   }
   if(result.evidence){if(!fresh()){clear();clearSchools();phase='error';issue='source_stale';emit();return false}schoolEvidence=result.evidence;scope=result.evidence.scope}
   else{groups=result.groups;scope=result.scope}
   phase='ready';return true;
  }catch(e){if(current()){phase='error';issue=e?.message==='timeout'?'timeout':'unavailable'}else if(active===t&&t.mode>0)detach();return false}
  finally{if(active===t){active=null;emit()}}
 }
 return Object.freeze({snapshot,attach,detach,select,selectYear,selectKind,searchSchool,toggleSchool,reset,run});
}
const messages={choose_school:'검색 결과에서 학교를 선택하세요.',no_school:'일치하는 학교가 없어요. 추천 학교를 추정하지 않아요.',busy:'다른 조회가 진행 중이에요.',rate_limited:'조회 한도에 도달했어요.',timeout:'조회 시간이 초과됐어요.',source_stale:'자료 갱신이 필요해요.',reference_changed:'자료가 바뀌었어요. 다시 조회해 주세요.',source_locked:'현재 지능에서는 사용할 수 없는 자료예요.',source_unavailable:'아직 연결되지 않은 자료예요.'};
export function createIntelligencePanel({root,readLocal=(year,signal)=>loadResearch(fetch,signal),request=null,watch=null,isCurrent,readDirectory,win=window,doc=document}={}){
 if(!root||!win||!doc)throw Error('panel root required');
 const $=s=>root.querySelector(s),modeBox=$('[data-intelligence-modes]'),period=$('[data-intelligence-period]'),start=$('[data-intelligence-run]'),status=$('[data-intelligence-status]'),results=$('[data-intelligence-results]'),kindBox=$('[data-intelligence-kind]'),schoolBox=$('[data-school-picker]'),schoolInput=$('[data-school-input]'),schoolSearch=$('[data-school-search]'),schoolChoices=$('[data-school-choices]'),periodLabel=$('[data-period-label]');
 if(![modeBox,period,start,status,results,kindBox,schoolBox,schoolInput,schoolSearch,schoolChoices,periodLabel].every(Boolean))throw Error('panel controls required');
 const make=(tag,value)=>{const e=doc.createElement(tag);if(value!==undefined)e.textContent=value;return e};
 const modes=levels.map(l=>{
  const b=make('button',undefined);b.type='button';b.append(make('strong','Lv.'+l.id+' '+l.title),make('small',l.description));b.onclick=()=>controller.select(l.id);return b
 });
 modeBox.replaceChildren(...modes);
 let bedubase=null;
 function render(s){
  if(s.maxLevel===0)bedubase?.detach();
  modes.forEach((b,i)=>{b.disabled=i>s.maxLevel;b.setAttribute('aria-pressed',String(i===s.mode));b.setAttribute('aria-label','Lv.'+i+' '+levels[i].title+(i>s.maxLevel?' · 현재 잠김':''))});
  const options=[...years,...(s.mode===2?['all']:[])];
  if([...period.options].map(o=>o.value).join(',')!==options.join(',')){
   period.replaceChildren(...options.map(y=>{const o=make('option',y==='all'?'4개년 함께 보기':y==='change'?'변화 연구 (잠정)':y+'년');o.value=String(y);return o}));
  }
  period.value=String(s.year);
  kindBox.hidden=s.mode===0;kindBox.value=s.kind;
  for(const o of kindBox.options)o.disabled=o.value==='extended'&&s.mode!==2;
  schoolBox.hidden=s.kind==='research';period.hidden=periodLabel.hidden=s.kind!=='research';
  if(s.kind==='research')schoolInput.value='';
  schoolSearch.disabled=s.phase==='loading';schoolChoices.replaceChildren();
  for(const row of s.candidates){const b=make('button',row.name+' · '+row.region+' '+row.district);b.type='button';b.setAttribute('aria-pressed',String(s.selected.some(r=>r.id===row.id)));b.onclick=()=>controller.toggleSchool(row.id);schoolChoices.append(b)}
  if(s.directoryDate)schoolChoices.append(make('small','명부 기준: '+s.directoryDate.slice(0,10)+' · 선택 '+s.selected.length+'개교'));
  start.disabled=s.phase==='loading'||s.kind!=='research'&&!s.selected.length;status.textContent=s.phase==='loading'?'근거 자료를 확인하고 있어요.':s.phase==='error'?(messages[s.issue]??'자료를 확인하지 못했어요. 수치를 추정하지 않아요.'):s.phase==='ready'?s.scope:s.issue?messages[s.issue]??'자료를 확인하지 못했어요.':s.maxLevel===0?'현재 Lv.0 공개 연구 조회만 가능해요. 나머지 지능은 개발·인증 연결 후 제공됩니다.':'현재 연결된 인증 범위에서 연구 자료를 조회합니다. 학교별 공식자료는 인증 후 학교를 직접 선택하세요.';
  results.replaceChildren();
  const ev=s.schoolEvidence;
  if(ev){
   const label=id=>s.selected.find(r=>r.id===id)?.name??'선택한 학교';
   const schoolHeading=id=>{const a=make('a',label(id)+' · 기존 학교 카드');a.href=schoolLink(id);return a};
   const fact=(name,value,unit,year,source,sampleText)=>{const card=make('article');card.className='intelligence-evidence';card.append(make('strong',name+' · '+(value===null?'미확인':value.toLocaleString('ko-KR')+unit)),make('small','공시·자료 연도: '+year),make('small','출처: '+source),make('small','표본: '+sampleText));return card};
   if(ev.source==='schoolAnnual'){
    for(const school of ev.schools){const section=make('section');section.append(schoolHeading(school.schoolId));
     for(const year of school.years){section.append(make('h3',year.year+'년 자료'),make('small','조사 참여: '+(year.participation==='confirmed'?'확인됨':'미확인')+' · 응답수 미제공'));
      if(!year.officialFacts.length)section.append(make('p','확인 가능한 공식자료 없음'));
      for(const f of year.officialFacts)section.append(fact(f.label,f.value,f.unit,f.referenceYear,f.provenance,f.sample));
     }results.append(section)}
    if(ev.schools.length===2){results.append(make('h3','같은 출처·자료연도 비교'));
     if(!ev.comparable.length)results.append(make('p','비교할 수 있는 동일 기준 자료 없음'));
     for(const c of ev.comparable){const names={students:'학생 수',teachers:'교원 수',classes:'학급 수',students_per_class:'학급당 학생 수'};const card=make('article');card.className='intelligence-evidence';card.append(make('strong',c.year+'년 · '+names[c.key]),...c.values.map(v=>make('p',label(v.schoolId)+' '+v.value.toLocaleString('ko-KR')+c.unit)),make('small','자료 연도: '+c.referenceYear),make('small','출처: '+c.provenance),make('small','표본: '+c.sample));results.append(card)}
    }
   }else{results.append(schoolHeading(ev.schoolId));for(const m of ev.metrics)results.append(fact(m.label,m.value,m.unit,m.year,ev.provenance,m.sample))}
   results.append(make('small','공식 집계는 교직문화 점수나 학교 추천을 뜻하지 않아요.'));
  }
  for(const g of s.groups){
   const group=make('section');group.append(make('h3',g.year==='change'?'변화 연구 (잠정)':g.year+'년 연구'),make('small','확인일: '+g.asOf),make('p',g.scope));
   for(const c of g.cards){
    const card=make('article');card.className='intelligence-evidence';
    card.append(make('h4',c.title),make('p',c.summary),make('strong',c.stat.label+' · '+c.stat.value+c.stat.unit),make('small',c.evidence.kind+' · '+c.evidence.period),make('small','표본: '+c.evidence.sample),make('small','출처: '+c.evidence.source+' · '+c.evidence.analysisId));
    const details=make('details');details.append(make('summary','방법과 해석의 한계'),make('p',c.evidence.method));
    const list=make('ul');for(const text of c.evidence.limitations)list.append(make('li',text));details.append(list);card.append(details);group.append(card);
   }
   results.append(group);
  }
  if(s.groups.length){const a=make('a','공개 연구 원본');a.href=RESEARCH_SOURCE;results.append(a,make('small','자발적 조사이며 전국 교사·학교 전체를 대표하지 않아요. 연도별 문항과 표본이 다를 수 있습니다.'))}
 }
 const controller=createIntelligencePanelController({readLocal,readDirectory,request,isCurrent,onChange:render});
 period.onchange=()=>controller.selectYear(period.value==='all'||period.value==='change'?period.value:Number(period.value));
 start.onclick=()=>void controller.run();
 kindBox.onchange=()=>controller.selectKind(kindBox.value);
 schoolSearch.onclick=()=>void controller.searchSchool(schoolInput.value);
 const bdRoot=$('[data-bedubase-panel]');
 if(bdRoot)bedubase=createBedubasePanel({root:bdRoot,request,watch,isCurrent,doc});
 const detach=()=>{controller.detach();bedubase?.detach()},off=[];
 const listen=(target,event,fn)=>{target.addEventListener(event,fn);off.push(()=>target.removeEventListener(event,fn))};
 // Invalidate on any auth transition, tab visibility change and navigation. No auto reattach.
 for(const event of ['beagu:level-state-change','beagu:level-state-updated','beagu:participation-logged-out','beagu:challenge-access-revoked','pagehide','focus'])listen(win,event,detach);
 listen(win,'pageshow',e=>{if(e.persisted)detach()});
 listen(win,'storage',e=>{if(e.key===null||e.key==='beagu-level-session-v1')detach()});
 listen(doc,'visibilitychange',detach);
 render(controller.snapshot());
 return Object.freeze({attach(next){const ok=controller.attach(next);if(ok)bedubase?.attach(next);return ok},reset(){controller.reset();bedubase?.reset()},invalidateBedubase(){bedubase?.invalidate()},detach,dispose(){off.forEach(f=>f());detach();bedubase?.dispose();start.onclick=null;period.onchange=null;kindBox.onchange=null;schoolSearch.onclick=null;modes.forEach(b=>b.onclick=null)}});
}
