/* Shared feed layout. Regional pages retain their verified score sources. */
(function(root){
'use strict';
if(!root?.document)return;
const doc=root.document,activations=new WeakMap(),paintJobs=new WeakMap();
const valid=(value,max=100)=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=max;
const element=(tag,cls,text)=>{const node=doc.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=String(text);return node;};
const shortSchool=name=>String(name||'학교').replace(/초등학교(?=\s|$)/g,'초').replace(/초등학교(?=\()/g,'초');
const escapeRegExp=s=>String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const shortOffice=(office,region)=>{const base=String(office||'').replace(/^(?:전남광주통합특별시|서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원특별자치도|충청북도|충청남도|전북특별자치도|전라북도|전라남도|경상북도|경상남도|제주특별자치도)/,'').replace(/교육지원청$/,'');if(!region)return base;const trimmed=base.replace(new RegExp('^'+escapeRegExp(region)),'');return trimmed.length>=2?trimmed:base;};
const metricSpecs=Object.freeze([
 {key:'student_count',label:'학생',full:'학생 수',unit:'명',max:100000,description:'2026 학교알리미 공시 기준의 학생 수입니다.'},
 {key:'teacher_total',label:'교원',full:'교원 수',unit:'명',max:10000,description:'2026 학교알리미 공시의 초등 정교사 수입니다.'},
 {key:'male_teacher_ratio',label:'남교사',full:'남교사 비율',unit:'%',max:100,description:'남성 초등 정교사 수 ÷ 전체 초등 정교사 수 × 100입니다.'},
 {key:'second_grade_teacher_ratio',label:'2급',full:'2급 정교사 비율',unit:'%',max:100,description:'2급 초등 정교사 수 ÷ 전체 초등 정교사 수 × 100입니다. 자격 구성이며 실제 근무 경력을 뜻하지 않습니다.'}
]);
// v2.02.28: 지역 카드(교육지원청·시도교육청·전국)의 네 숫자는 학교별 값을 같은 비중으로
// 평균한 '학교당 평균'(2026 공시)이다. 합계나 교원 수 가중 비율로 읽히지 않게 카드에
// 작게 「학교당 평균(2026)」을 붙이고(성별·자격은 학교별 비율 평균), aria-label도 같은
// 뜻의 이름으로 바꾼다. 숫자·설명·반영 학교 수(n)는 그대로 둔다.
const regionMetricLabels=Object.freeze({
 student_count:'학교당 평균 학생 수',teacher_total:'학교당 평균 초등 정교사 수',
 male_teacher_ratio:'학교별 비율 평균 남교사 비율',second_grade_teacher_ratio:'학교별 비율 평균 2급 정교사 비율'
});
let tooltip=null,currentTip=null,pinned=false,hideTimer=0;
function closeTip(){
 root.clearTimeout(hideTimer);if(tooltip)tooltip.hidden=true;
 if(currentTip){currentTip.removeAttribute('aria-describedby');currentTip.setAttribute('aria-expanded','false');}
 currentTip=null;pinned=false;
}
function positionTip(){
 if(!tooltip||tooltip.hidden||!currentTip?.isConnected){closeTip();return;}
 const rect=currentTip.getBoundingClientRect(),box=tooltip.getBoundingClientRect();
 tooltip.style.left=Math.max(12,Math.min(rect.left,root.innerWidth-box.width-12))+'px';
 tooltip.style.top=(rect.bottom+8+box.height<=root.innerHeight-12?rect.bottom+8:Math.max(12,rect.top-box.height-8))+'px';
}
function showTip(target,pin=false){
 root.clearTimeout(hideTimer);
 if(!tooltip){
  tooltip=element('div','beagu-feed-tooltip');tooltip.id='beaguHomeFeedTooltip';tooltip.setAttribute('role','tooltip');tooltip.hidden=true;doc.body.append(tooltip);
  tooltip.addEventListener('pointerenter',()=>root.clearTimeout(hideTimer));
  tooltip.addEventListener('pointerleave',()=>{if(!pinned)closeTip();});
 }
 if(currentTip!==target)closeTip();
 currentTip=target;pinned=pin;
 tooltip.textContent=target.dataset.feedExplanation||'';tooltip.hidden=false;
 target.setAttribute('aria-describedby',tooltip.id);target.setAttribute('aria-expanded','true');positionTip();
}
function explain(target,text){
 target.dataset.feedExplanation=text;target.setAttribute('aria-expanded','false');target.setAttribute('aria-controls','beaguHomeFeedTooltip');
 target.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')showTip(target);});
 target.addEventListener('pointerleave',()=>{if(!pinned)hideTimer=root.setTimeout(closeTip,100);});
 target.addEventListener('focus',()=>{if(target.matches(':focus-visible'))showTip(target);});
 target.addEventListener('blur',closeTip);
 target.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();if(currentTip===target&&pinned)closeTip();else showTip(target,true);});
}
doc.addEventListener('pointerdown',event=>{if(currentTip&&!currentTip.contains(event.target)&&!tooltip?.contains(event.target))closeTip();});
// Tabbing away must close a pinned explanation even when a feed re-render
// replaces the focused control before its blur handler can run.
doc.addEventListener('focusin',event=>{if(currentTip&&event.target!==currentTip&&!tooltip?.contains(event.target))closeTip();});
doc.addEventListener('keydown',event=>{if(event.key==='Escape')closeTip();});
root.addEventListener('scroll',closeTip,{capture:true,passive:true});root.addEventListener('resize',closeTip);root.addEventListener('pagehide',closeTip);
const formatted=(value,unit,max)=>valid(value,max)?value.toLocaleString('ko-KR',{maximumFractionDigits:unit==='%'?1:Number.isInteger(value)?0:1})+unit:'—';
function meanExplanation(value,region){
 const prefix='배구지수 백분위 역대 평균 · 2023~2026';
 if(!value)return prefix+' 자료를 확인하고 있습니다. 모든 레벨에 같은 값을 표시합니다.';
 if(value.status==='error')return prefix+' 자료를 불러오지 못했습니다. 과거 일부 연도 값으로 대신 표시하지 않습니다.';
 if(value.status==='missing')return prefix+' 중 공개된 유효 백분위가 없습니다. 자료 없음은 0%와 다릅니다.';
 const years=value.years.join('·');
 const basis=region?'학교별 유효 연도 평균을 먼저 구한 뒤, 소속 '+value.schoolCount+'개교를 같은 비중으로 평균했습니다.':'유효한 연도별 백분위를 같은 비중으로 평균했습니다.';
 const coverage=region?' 반영 연도는 포함 학교 전체에서 확인된 연도이며, 학교마다 자료가 있는 연도는 다를 수 있습니다.':'';
 return prefix+'입니다. '+basis+' 반영 연도: '+years+'.'+coverage+' 없는 연도는 제외하며 0%는 포함합니다. 백분위는 해당 연도 산출 대상 내 상대적 위치입니다. 모든 레벨에 같은 값을 표시합니다.';
}
function updateMean(card,value){
 const trigger=card.querySelector('[data-feed-mean]'),number=trigger?.querySelector('.beagu-feed-mean-value');if(!trigger||!number)return;
 const state=value?.status==='ready'&&valid(value.mean)?'ready':value?.status==='missing'?'missing':value?.status==='error'?'error':'loading';
 trigger.dataset.meanState=state;number.textContent=state==='ready'?value.mean.toFixed(1)+'%':state==='loading'?'확인 중':state==='error'?'조회 실패':'자료 없음';
 trigger.dataset.feedExplanation=meanExplanation(state==='ready'||state==='missing'?value:state==='error'?{status:'error'}:null,card.dataset.feedKind!=='school');
 trigger.setAttribute('aria-label','배구지수 백분위 역대 평균 (2023~2026) · '+number.textContent+' · 설명 보기');
 trigger.dataset.meanYears=state==='ready'?value.years.join(','):'';
 if(currentTip===trigger){tooltip.textContent=trigger.dataset.feedExplanation;positionTip();}
}
function create({id,name,kind='school',region='',office='',facts={},counts={},level=0,onOpen,likes,regionPoints=false}={}){
 const school=kind==='school',card=element('article','school-card school-glory-card beagu-feed-card');
 card.dataset.feedCompact='1';card.dataset.feedKind=kind;card.dataset.accessLevel=String(level);
 if(school){card.dataset.schoolId=id;card.dataset.feedCard='school';}else{card.dataset.regionId=id;card.dataset.regionFeedCard='1';card.dataset.regionScope=kind;}
 const header=element('header','beagu-feed-card-header'),heading=element('div','school-name beagu-feed-title-row');
 const label=school?shortSchool(name):kind==='national'?'대한민국':kind==='province'?region+'교육청':(shortOffice(office,region)||name)+'지원청';
 const open=element(school?'a':'button','school-name-text school-name-link beagu-feed-name',label);
 open.title=name;open.setAttribute('aria-label',name+' 상세 보기');
 if(school)open.href='school-report.html?school_id='+encodeURIComponent(id);else{open.type='button';open.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();onOpen?.();});}
 const trophies=element('span','beagu-feed-trophies');heading.append(open,trophies);
 const affiliation=element('span','beagu-feed-affiliation',school?[region,shortOffice(office,region)].filter(Boolean).join(' · '):kind==='national'?'전국':region);
 affiliation.title=school?[region,office].filter(Boolean).join(' · '):name+' 소속 학교의 평균입니다.';
 if(!school)affiliation.append(doc.createTextNode(' · '),element('span','beagu-feed-basis','학교당 평균(2026)'));
 header.append(heading,affiliation);card.append(header);
 const metrics=element('div','beagu-feed-metrics');
 for(const spec of metricSpecs){
  const value=facts[spec.key],metric=element('button','beagu-feed-metric');metric.type='button';metric.dataset.feedMetric=spec.key;
  const display=formatted(value,spec.unit,spec.max),compactDisplay=spec.unit==='명'?display.replace(/명$/,''):display;
  const full=school?spec.full:(regionMetricLabels[spec.key]||spec.full);
  metric.setAttribute('aria-label',full+' '+display+' · 설명 보기');
  const basis=school?'':(' 소속 학교별 값을 같은 비중으로 평균했습니다. '+(Number.isInteger(counts[spec.key])?counts[spec.key]+'개교의 유효 자료를 반영합니다.':''));
  explain(metric,full+' '+display+' · '+spec.description+basis+(display==='—'?' 확인된 자료가 없습니다.':''));
  metric.append(element('span','beagu-feed-metric-label',spec.label),element('strong','beagu-feed-metric-value',compactDisplay));metrics.append(metric);
 }
 card.append(metrics);
 const footer=element('footer','beagu-feed-footer'),mean=element('button','beagu-feed-mean'),meanLabel=element('span','beagu-feed-mean-label','역대 평균');
 meanLabel.append(element('span','beagu-feed-mean-period','2023~2026'));
 mean.type='button';mean.dataset.feedMean='';
 mean.append(meanLabel,element('strong','beagu-feed-mean-value','확인 중'));explain(mean,meanExplanation(null,!school));
 footer.append(mean);
 if(school){
  const engagement=element('div','beagu-feed-likes');if(likes)engagement.append(likes);
  const view=element('span','school-view-count');view.dataset.schoolViewCount='';view.dataset.schoolId=id;
  view.title='검색 및 상세조회 합계 · 유형별 하루 중복 제외';view.setAttribute('role','img');view.setAttribute('aria-label','검색 및 상세조회 합계 확인 중');
  const eye=element('span','school-view-eye');eye.setAttribute('aria-hidden','true');view.append(eye,element('strong','school-view-number','—'));
  engagement.append(view);heading.append(engagement);
  const points=element('span','feed-game-points');const trophy=element('span','','🏆');trophy.setAttribute('aria-hidden','true');points.append(trophy,doc.createTextNode(' 게임포인트'));points.title='학교 게임에서 쌓은 포인트예요';
  const total=element('strong','','—');total.dataset.schoolGamePoints=id;
  points.append(total);footer.append(points);
 }else{
  if(likes){likes.classList.add('beagu-feed-likes');heading.append(likes);}
  // Opt-in only: the region feed owns the directory scope and paints the
  // affiliated-school total; other region-card surfaces keep no dead slot.
  if(regionPoints){
   const points=element('span','feed-game-points');const trophy=element('span','','🏆');trophy.setAttribute('aria-hidden','true');points.append(trophy,doc.createTextNode(' 게임포인트'));points.title='소속학교 게임포인트 총합이에요';
   const total=element('strong','','—');total.dataset.regionGamePoints=id;
   points.append(total);footer.append(points);
  }
 }
 card.append(footer);updateMean(card,null);
 card.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.target.closest('a,button,input,select,summary,details,[role="button"]')||root.getSelection?.()?.toString())return;
  activations.set(open,event);try{open.click();}finally{activations.delete(open);}
 });
 if(school){root.BeaguHonorUI?.historicalCard(card);root.BeaguHonorUI?.publicListTrophies(trophies,id);root.BeaguFirstParticipation?.decorate(card,String(id));}
 return {card,open,heading};
}
// Keep additional regional and level-specific information reachable without
// changing the shared card's resting height or requesting another score.
function addDetails(card,label){
 const details=element('details','beagu-feed-details');
 const toggle=element('summary','','더 보기');
 toggle.setAttribute('aria-label',label+' 추가 정보');
 details.append(toggle);card.append(details);
 return details;
}
function setScopedMean(card,text,ready,explanation){
 const mean=card?.querySelector?.('[data-feed-mean]');if(!mean)return;
 mean.dataset.meanState=ready?'ready':'status';
 mean.querySelector('.beagu-feed-mean-value').textContent=text;
 mean.dataset.feedExplanation=explanation;
 mean.setAttribute('aria-label','역대 평균 · '+text+' · 설명 보기');
 if(currentTip===mean){tooltip.textContent=explanation;positionTip();}
}
async function hydrate(cards,kind,still=()=>true){
 const nodes=cards.map(item=>item.card||item).filter(card=>card?.dataset.feedCompact==='1');if(!nodes.length)return;
 const job={};for(const card of nodes)paintJobs.set(card,job);
 const idOf=card=>kind==='school'?card.dataset.schoolId:card.dataset.regionId;
 try{
  const reader=kind==='school'?root.BeaguHomeFeedMeans?.loadSchools:root.BeaguHomeFeedMeans?.loadRegions;
  if(!reader)throw Error('FEED_MEAN_UNAVAILABLE');
  const values=await reader([...new Set(nodes.map(idOf))]);if(!(values instanceof Map))throw Error('FEED_MEAN_UNAVAILABLE');
  for(const card of nodes)if(still()&&card.isConnected&&paintJobs.get(card)===job)updateMean(card,values.get(idOf(card))||{status:'error'});
 }catch{for(const card of nodes)if(still()&&card.isConnected&&paintJobs.get(card)===job)updateMean(card,{status:'error'});}
}
root.BeaguHomeFeedCard=Object.freeze({create,hydrate,updateMean,addDetails,setScopedMean,closeTip,activationEvent:(node,event)=>activations.get(node)||event});
})(typeof window!=='undefined'?window:null);
