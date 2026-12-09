/* Shared reviewed public regional aggregate: survey map and search preview. */
(()=>{'use strict';
const regionNames=['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
const storyLabels={school_profile:'학교·교원 통계에서 살펴본 특징',recurring:'여러 해 반복된 특징',new_2026:'2026년 새로 살펴본 특징',current_2026:'2026년에 보이는 모습',historical_snapshot:'2025년 기록에서 살펴본 특징'};
const shortText=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
const storyDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)&&Number.isFinite(Date.parse(value));
function validStory(s,profile){
 if(!s||!shortText(s.id,100)||!Object.hasOwn(storyLabels,s.kind)||(profile?s.kind!=='school_profile':s.kind==='school_profile')||!shortText(s.title,100)||!shortText(s.text,600)||!shortText(s.evidence,800)||!Array.isArray(s.years)||!s.years.length||s.years.length>4||new Set(s.years).size!==s.years.length||!s.years.every(y=>Number.isInteger(y)&&y>=2023&&y<=2026))return false;
 if(profile)return true;
 if(s.kind==='historical_snapshot')return s.years.length===1&&s.years[0]===2025;
 return s.kind==='recurring'?s.years.length>=2:s.years.includes(2026);
}
function validRegionalStories(d){
 if(!d||d.schema!==2||d.scope!=='regional_public_stories_v2'||!storyDate(d.asOf)||!storyDate(d.profileAsOf)||!Array.isArray(d.regions)||d.regions.length!==17)return false;
 if((d.note!==undefined&&!shortText(d.note,600))||!shortText(d.profileNote,600))return false;
 if(new Set(d.regions.map(r=>r?.region)).size!==17)return false;
 return d.regions.every(r=>{
  if(!r||!regionNames.includes(r.region)||(r.note!==undefined&&!shortText(r.note,300))||!Array.isArray(r.profileStories)||r.profileStories.length>8||!Array.isArray(r.stories)||r.stories.length>6)return false;
  const stories=[...r.profileStories,...r.stories];
  return new Set(stories.map(s=>s?.id)).size===stories.length&&r.profileStories.every(s=>validStory(s,true))&&r.stories.every(s=>validStory(s,false));
 });
}
let regionalStoriesRequest;
function loadRegionalStories(){
 if(!regionalStoriesRequest)regionalStoriesRequest=(async()=>{
  const response=await fetch('data/regional-culture-stories-v1.json?v=regional-stories-v2',{cache:'no-cache',credentials:'same-origin'});
  if(!response.ok)throw Error('regional stories');
  const d=await response.json();if(!validRegionalStories(d))throw Error('invalid regional stories');
  return d;
 })();
 return regionalStoriesRequest;
}

const $=id=>document.getElementById(id);
function node(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}
let activeRegion='',generation=0;
function sync(){
 const select=$('regionSelect'),panel=$('regionPanel');
 if(!select||!panel)return;
 let card=$('beaguRegionalStoriesPreview');
 const region=!panel.hidden&&regionNames.includes(select.value)?select.value:'';
 if(!region){
  if(activeRegion){activeRegion='';generation++;}
  if(card){card.hidden=true;card.replaceChildren();}
  return;
 }
 if(!card){
  card=node('section','beagu-regional-stories-preview');
  card.id='beaguRegionalStoriesPreview';
  card.setAttribute('aria-live','polite');
  card.setAttribute('aria-label','시도별 교직문화 특징');
  panel.append(card);
 }
 card.hidden=false;
 if(activeRegion===region)return;
 activeRegion=region;
 const request=++generation;
 const heading=node('h3','beagu-regional-preview-title','기록에서 발견한 '+region+'의 모습');
 const scope=node('p','beagu-regional-preview-scope',region+' 전체의 특징이며, 선택한 교육지원청만의 통계는 아니에요.');
 const body=node('div','beagu-regional-preview-body');
 const link=node('a','beagu-regional-preview-link','참여통계에서 '+region+' 더 살펴보기 →');
 link.href='survey.html?region='+encodeURIComponent(region)+'#tc-region-map-title';
 body.append(node('p','beagu-regional-preview-scope','지역의 기록을 살펴보고 있어요.'));
 card.replaceChildren(heading,scope,body,link);
 const stillCurrent=()=>request===generation&&activeRegion===region&&select.value===region&&!panel.hidden;
 void loadRegionalStories().then(data=>{
  if(!stillCurrent())return;
  const r=data.regions.find(x=>x.region===region);
  if(!r)return;
  const groups=[
   {label:'학교와 선생님들의 모습',items:r.profileStories.slice(0,2),note:data.profileNote,asOf:data.profileAsOf},
   {label:'교직문화에서 살펴본 특징',items:r.stories.slice(0,2),note:data.note,asOf:data.asOf}
  ];
  body.replaceChildren();
  const details=node('details','beagu-regional-preview-details');
  details.append(node('summary','','근거와 자료 안내'));
  for(const group of groups){
   if(!group.items.length)continue;
   const section=node('section','beagu-regional-preview-group');
   section.append(node('h4','',group.label));
   const list=node('ul','beagu-regional-preview-list');
   const source=node('section','beagu-regional-preview-source');
   source.append(node('h4','',group.label));
   for(const story of group.items){
    const item=node('li','');
    if(story.kind!=='school_profile')item.append(node('span','beagu-regional-preview-kind',storyLabels[story.kind]));
    item.append(node('span','',story.title));list.append(item);
    source.append(node('strong','',story.title),node('p','',story.text),node('p','',story.evidence));
   }
   const date=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium'}).format(new Date(group.asOf));
   source.append(node('p','beagu-regional-preview-scope',(group.note?group.note+' ':'')+'집계일 '+date));
   details.append(source);section.append(list);body.append(section);
  }
  if(!groups.some(g=>g.items.length)){
   body.append(node('p','beagu-regional-preview-scope','비교할 수 있는 기록이 더 모이면 전해 드릴게요.'));
   return;
  }
  if(r.note)details.append(node('p','beagu-regional-preview-scope',r.note));
  body.append(details);
 }).catch(()=>{
  if(!stillCurrent())return;
  body.replaceChildren(node('p','beagu-regional-preview-scope','지역 특징을 잠시 불러오지 못했어요. 참여통계에서 다시 살펴볼 수 있어요.'));
 });
}
window.BeaguRegionalStories=Object.freeze({regionNames,storyLabels,loadRegionalStories,sync});
})();
