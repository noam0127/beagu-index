(()=>{
'use strict';
const $=id=>document.getElementById(id);
const sections={report:$('culture-list-original'),study:$('culture-list-reading')};
if(!sections.report||!sections.study)return;
const more={report:$('culture-more-original'),study:$('culture-more-reading')};
const search=$('culture-search'),kindButtons=[...document.querySelectorAll('[data-culture-kind]')];
let selectedKind='all';
const normalizeQuery=value=>String(value||'').normalize('NFKC').toLocaleLowerCase('ko-KR').trim();
const matchesQuery=(item,q)=>normalizeQuery([item.title,item.teaser,item.publisher,item.type,item.posted_at].filter(Boolean).join(' ')).includes(normalizeQuery(q));
const detail=$('culture-detail'),grid=$('culture-grid'),toolbar=$('culture-toolbar'),hero=document.querySelector('.culture-hero'),sort=$('culture-sort'),status=$('culture-live-status');
const canonical='https://baeguindex.com/culture-reports.html';
const lounge='https://indischool.com/';
const state={report:[],study:[],teasers:{},featured:[],counts:{},available:false,cmsBusy:false,visitor:'',shown:{report:5,study:5}};
const el=(tag,txt,klass)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=String(txt);if(klass)n.className=klass;return n;};
const append=(parent,...children)=>{parent.append(...children);return parent;};
const link=(label,url,klass)=>{const n=el('a',label,klass);n.href=url;return n;};
const safeId=id=>typeof id==='string'&&/^(?:r\d{3}|ext-[a-z0-9-]{3,50})$/.test(id);
const publicDate=s=>{if(/^\d{4}$/.test(s||''))return s+'년';if(/^\d{4}-\d\d$/.test(s||'')){const a=s.split('-');return a[0]+'년 '+Number(a[1])+'월';}if(!/^\d{4}-\d\d-\d\d$/.test(s||''))return '';return s.split('-').map((v,i)=>i===0?v:String(Number(v))).join('. ')+'.';};
const reportUrl=id=>canonical+'?article='+encodeURIComponent(id);
const sourceUrl=id=>canonical+'?source='+encodeURIComponent(id);
const postUrl=item=>item.kind==='cms'?canonical+'?issue='+encodeURIComponent(item.issue):item.kind==='report'?reportUrl(item.id):sourceUrl(item.id);
const localPostUrl=item=>'culture-reports.html?'+(item.kind==='report'?'article=':'source=')+encodeURIComponent(item.id);
const countText=(item,key)=>{const v=state.counts[item.id]?.[key];return state.available&&Number.isSafeInteger(v)?new Intl.NumberFormat('ko-KR').format(v):'—';};
function browserVisitor(){
 try{let v=localStorage.getItem('beagu_culture_reader_v1');if(!/^[0-9a-f-]{36}$/i.test(v||'')){v=crypto.randomUUID();localStorage.setItem('beagu_culture_reader_v1',v);}return v;}
 catch{try{let v=sessionStorage.getItem('beagu_culture_reader_v1');if(!v){v=crypto.randomUUID();sessionStorage.setItem('beagu_culture_reader_v1',v);}return v;}catch{return '';}}
}
state.visitor=browserVisitor();
const safeStatus=message=>{if(status)status.textContent=message;};
function countEndpoint(cms=false){
 if(typeof SUPABASE_URL!=='string'||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(SUPABASE_URL))return null;
 return SUPABASE_URL+'/functions/v1/'+(cms?'beagu-culture-cms-engagement-v1':'beagu-culture-engagement-v1');
}
async function metrics(method,params,cms=false){
 const endpoint=countEndpoint(cms);if(!endpoint)throw Error('unavailable');
 const url=new URL(endpoint),headers={};
 if(typeof SUPABASE_PUBLISHABLE_KEY==='string')headers.apikey=SUPABASE_PUBLISHABLE_KEY;
 if(method==='GET'){url.searchParams.set('keys',params.keys.join(','));if(state.visitor)url.searchParams.set('visitor',state.visitor);}
 else headers['Content-Type']='application/json';
 const response=await fetch(url,{method,headers,body:method==='POST'?JSON.stringify({...params,visitor:state.visitor}):undefined,credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error('unavailable');
 return response.json();
}
async function refreshMetrics(){
 const keys=[...state.report,...state.study].map(i=>i.id).filter(safeId);
 if(!keys.length)return;
 try{
  const data=await metrics('GET',{keys});
  if(!data||typeof data.counts!=='object'||!data.counts)throw Error('format');
  state.counts=data.counts;state.available=true;safeStatus('조회수와 하트 집계를 확인했습니다.');
 }catch{state.available=false;safeStatus('조회수와 하트 집계가 연결되지 않았습니다. 원문은 정상적으로 읽을 수 있습니다.');}
 render();
}
async function act(item,action){
 if(!state.available||!state.visitor){safeStatus('하트 기록을 이용할 수 없습니다.');return;}
 const cms=item.kind==='cms';if(cms&&state.cmsBusy)return;
 if(cms){state.cmsBusy=true;updateDetailMetrics(item);}
 try{
  const result=await metrics('POST',{key:item.id,action},cms);
  if(!result||!Number.isSafeInteger(result.views)||!Number.isSafeInteger(result.hearts)||(cms&&(result.views<0||result.hearts<0)))throw Error('format');
  state.counts[item.id]={views:result.views,hearts:result.hearts,liked:Boolean(result.liked)};
  safeStatus(action==='view'?'읽은 기록을 반영했습니다.':'공감이 반영되었습니다.');
  if(detail&&!detail.hidden)updateDetailMetrics(item);
  else render();
 }catch{safeStatus('지금은 공감을 반영하지 못했습니다. 다시 시도해 주세요.');}
 finally{if(cms){state.cmsBusy=false;updateDetailMetrics(item);}}
}
async function shareItem(item){
 const url=postUrl(item),title=item.title;
 try{if(navigator.share){await navigator.share({title,text:'함께 읽고 싶은 교직문화 이야기',url});return;}}
 catch(e){if(e.name==='AbortError')return;}
 try{await navigator.clipboard.writeText(url);safeStatus('공유할 글 주소를 복사했습니다.');}
 catch{window.prompt('글 주소를 복사해 주세요.',url);}
}
function button(text,klass,handler){const n=el('button',text,klass);n.type='button';n.addEventListener('click',handler);return n;}
function likeButton(item){
 const c=state.counts[item.id]||{};
 const b=button((c.liked?'♥ ':'♡ ')+'하트 '+countText(item,'hearts'),'culture-action culture-like',()=>act(item,c.liked?'unheart':'heart'));
 b.disabled=!state.available||!state.visitor||(item.kind==='cms'&&state.cmsBusy);
 b.setAttribute('aria-pressed',c.liked?'true':'false');
 b.setAttribute('aria-label',item.title+' 하트 '+(c.liked?'취소':'누르기'));
 b.title=state.available?'이 브라우저에서 한 번씩 공감할 수 있어요':'하트 집계 연결 후 사용할 수 있어요';
 return b;
}
function shareButton(item){return button('공유','culture-action',()=>shareItem(item));}
function loungeButton(){const a=link('인디라운지',lounge,'culture-action');a.target='_blank';a.rel='noopener noreferrer';a.title='인디스쿨로 이동한 뒤 라운지를 선택하세요';a.setAttribute('aria-label','인디스쿨 라운지로 이동 (인디스쿨 첫 화면, 새 탭)');return a;}
function renderItem(item){
 const node=el('article',undefined,'culture-item'),meta=el('div',undefined,'culture-meta');
 const type=el('span',item.kind==='report'?'배구지수 발행':item.type,'culture-type');
 append(meta,type,el('span',item.kind==='report'?'발행 '+publicDate(item.posted_at):'소개 '+publicDate(item.posted_at)));
 if(item.kind!=='report')meta.append(el('span',item.publisher));
 const head=link(item.title,localPostUrl(item),'culture-item-title');
 const summary=el('p',item.teaser,'culture-summary');
 const foot=el('div',undefined,'culture-item-foot'),views=el('div',undefined,'culture-engagement');
 append(views,el('span','조회 '+countText(item,'views')));
 const actions=el('div',undefined,'culture-actions');
 append(actions,likeButton(item),shareButton(item),loungeButton());
 append(foot,views,actions);
 return append(node,meta,head,summary,foot);
}
const featuredRank=id=>{const n=state.featured.indexOf(id);return n<0?999:n;};
function sorted(items,kind){
 const order=sort?.value||'published';
 return items.slice().sort((a,b)=>{
  if(order==='views'||order==='hearts'){
   const diff=(state.counts[b.id]?.[order]||0)-(state.counts[a.id]?.[order]||0);
   if(diff)return diff;
  }
  const d=(b.posted_at||'').localeCompare(a.posted_at||'');if(d)return d;
  if(kind==='report'){const f=featuredRank(a.id)-featuredRank(b.id);if(f)return f;}
  else {const o=(b.source_date||'').localeCompare(a.source_date||'');if(o)return o;}
  return b.id.localeCompare(a.id,'en');
 });
}
function render(){
 for(const kind of ['report','study']){
  const list=sections[kind],items=sorted(state[kind].filter(item=>matchesQuery(item,search?.value)),kind),num=state.shown[kind];
  const column=list.closest('.culture-column');if(column)column.hidden=selectedKind!=='all'&&selectedKind!==kind;
  list.replaceChildren(...items.slice(0,num).map(renderItem));
  if(!items.length)list.append(el('p',search?.value.trim()?'검색 결과가 없습니다. 다른 검색어로 찾아보세요.':'소개할 글을 불러오지 못했습니다.','culture-state'));
  const head=list.previousElementSibling;if(head){let total=head.querySelector('.culture-result-count');if(!total){total=el('p',undefined,'culture-result-count');head.append(total);}total.textContent='리포트 '+items.length+'편';}
  more[kind].hidden=items.length<=num;
  more[kind].textContent=kind==='report'?'자체발행 글 더 읽기':'국내외 연구 더 읽기';
 }
}
for(const kind of ['report','study'])more[kind].addEventListener('click',()=>{state.shown[kind]+=5;render();});
sort?.addEventListener('change',()=>{state.shown.report=5;state.shown.study=5;render();});
search?.addEventListener('input',()=>{state.shown.report=5;state.shown.study=5;render();});
for(const b of kindButtons)b.addEventListener('click',()=>{selectedKind=b.dataset.cultureKind;for(const x of kindButtons)x.setAttribute('aria-pressed',String(x===b));grid.classList.toggle('culture-one-column',selectedKind!=='all');render();});
const sameOrigin=raw=>{try{const u=new URL(raw);return u.origin===new URL(canonical).origin;}catch{return false;}};
function inline(parent,text){
 // A deliberately small, text-only markdown parser. Published text is never passed to innerHTML.
 const parts=String(text).split(/(\*\*[^*]+\*\*)/g);
 for(const part of parts){if(part.startsWith('**')&&part.endsWith('**'))parent.append(el('strong',part.slice(2,-2)));else parent.append(document.createTextNode(part));}
 return parent;
}
function markdown(root,body){
 const lines=String(body||'').replaceAll('\r','').split('\n');
 let pending=[],list=null;
 const flush=()=>{if(pending.length){root.append(inline(el('p'),pending.join(' ')));pending=[];}list=null;};
 for(let i=0;i<lines.length;i++){
  const s=lines[i].trim();if(!s){flush();continue;}
  if(/^---+$/.test(s)){flush();root.append(el('hr'));continue;}
  const h=/^(#{2,4})\s+(.+)$/.exec(s);
  if(h){flush();root.append(inline(el(h[1].length===2?'h2':'h3'),h[2]));continue;}
  if(s.startsWith('|')&&i+1<lines.length&&/^\|?[\s|:-]+\|?$/.test(lines[i+1].trim())&&lines[i+1].includes('-')){
   flush();const table=el('table'),thead=el('thead'),tbody=el('tbody');
   const row=(value,cell)=>{const tr=el('tr');for(const item of value.trim().replace(/^\||\|$/g,'').split('|'))tr.append(inline(el(cell),item.trim()));return tr;};
   thead.append(row(s,'th'));i+=1;
   while(i+1<lines.length&&lines[i+1].trim().startsWith('|'))tbody.append(row(lines[++i],'td'));
   append(table,thead,tbody);const wrap=el('div',undefined,'culture-table-wrap');wrap.append(table);root.append(wrap);continue;
  }
  if(s.startsWith('> ')){flush();root.append(inline(el('blockquote'),s.slice(2)));continue;}
  const li=/^[-*]\s+(.+)$/.exec(s)||/^\d+\.\s+(.+)$/.exec(s);
  if(li){if(pending.length)flush();const type=/^\d/.test(s)?'ol':'ul';if(!list||list.tagName!==type.toUpperCase()){list=el(type);root.append(list);}list.append(inline(el('li'),li[1]));continue;}
  list=null;pending.push(s);
 }
 flush();
}
function updateDetailMetrics(item){
 const span=$('culture-detail-views'),actions=$('culture-detail-actions');
 if(span)span.textContent='조회 '+countText(item,'views');
 if(actions)actions.replaceChildren(likeButton(item),shareButton(item),loungeButton());
}
function openDetailBase(item){
 grid.hidden=true;toolbar.hidden=true;hero.hidden=true;detail.hidden=false;detail.replaceChildren();
 const article=el('article',undefined,'culture-article');
 const back=link('← 교직문화 리포트 목록','culture-reports.html','culture-back');
 const meta=el('div',undefined,'culture-meta');
 meta.append(el('span',item.kind==='report'?'배구지수 자체발행':item.type,'culture-type'));
 meta.append(el('span',item.kind==='report'?'발행 '+publicDate(item.posted_at):'소개 '+publicDate(item.posted_at)));
 if(item.publisher)meta.append(el('span',item.publisher));
 append(article,back,meta,el('h1',item.title),el('p',item.teaser||'','culture-summary'));
 detail.append(article);document.title=item.title+' | 교직문화 리포트 · 배구지수';
 return article;
}
function detailActions(article,item){
 const row=el('div',undefined,'culture-detail-actions');row.id='culture-detail-actions';
 const views=el('span','조회 '+countText(item,'views'),'culture-meta');views.id='culture-detail-views';
 article.append(row,views);updateDetailMetrics(item);
}
async function ownDetail(id){
 const item=state.report.find(x=>x.id===id);if(!item)throw Error('missing');
 const doc=await fetchJson('publications/human/'+encodeURIComponent(id)+'.json');
 if(doc.audience!=='human'||doc.category!=='report'||doc.visibility!=='public'||doc.slug!==id)throw Error('not_public');
 const a=openDetailBase(item),body=el('div',undefined,'culture-article-body');
 markdown(body,doc.body);
 const source=el('details',undefined,'culture-source');
 append(source,el('summary','자료와 해석의 한계'),el('p','자료: '+doc.source),el('p','해석 안내: '+doc.limitations));
 append(a,body,source);
 detailActions(a,item);
 await visitDetail(item);
}
async function studyDetail(id){
 const item=state.study.find(x=>x.id===id);if(!item)throw Error('missing');
 const a=openDetailBase(item),body=el('div',undefined,'culture-article-body');
 append(body,el('h2','이 연구를 소개하는 이유'),el('p',item.teaser),el('h2','함께 읽을 때 기억할 점'),el('p',item.reading_note));
 const source=el('div',undefined,'culture-source');
 append(source,el('p','원문: '+item.source_title),el('p','발행기관·학술지: '+item.publisher),el('p','원자료 발표: '+publicDate(item.source_date)));
 if(/^https:\/\//.test(item.source_url)){const a0=link('원문·발행기관에서 살펴보기',item.source_url,'culture-source-link');a0.target='_blank';a0.rel='noopener noreferrer';source.append(a0);}
 append(a,body,source);detailActions(a,item);
 await visitDetail(item);
}
async function visitDetail(item){
 if(!state.available||!state.visitor)return;
 await act(item,'view');
}
async function fetchJson(url){
 const r=await fetch(url,{cache:'no-cache',credentials:'omit',signal:AbortSignal.timeout(9000)});
 if(!r.ok)throw Error('load_failed');return r.json();
}
// Unlisted CMS routes. Same published data as the existing agent collection.
const cmsIssue=v=>typeof v==='string'&&/^[1-9]\d{0,5}$/.test(v)&&Number(v)>=31?Number(v):null;
const cmsDate=v=>{const t=typeof v==='string'?Date.parse(v):NaN;return Number.isFinite(t)?new Date(t+9*3600000).toISOString().slice(0,10):'';};
function cmsRoute(params){
 const issue=params.get('issue'),archive=params.get('archive'),article=params.get('article'),source=params.get('source');
 if(issue!==null){const id=cmsIssue(issue);return id!==null&&archive===null&&article===null&&source===null&&params.getAll('issue').length===1?{kind:'detail',issue:id}:{kind:'invalid'};}
 if(archive!==null){const p=params.get('page')||'0';return archive==='1'&&params.getAll('archive').length===1&&article===null&&source===null&&/^(?:0|[1-9]\d{0,3})$/.test(p)&&Number(p)<=1000&&params.getAll('page').length<=1?{kind:'archive',page:Number(p)}:{kind:'invalid'};}
 if(typeof article==='string'&&/^r\d{3,6}$/.test(article)&&Number(article.slice(1))>=31){
   const n=Number(article.slice(1));return article==='r'+String(n).padStart(3,'0')&&source===null&&params.getAll('article').length===1?{kind:'detail',issue:n}:{kind:'invalid'};
 }
 return null;
}
function cmsNormalize(r,issue,full){
 if(!r||!Number.isSafeInteger(r.issue)||r.issue<31||r.issue>999999||(issue!==null&&r.issue!==issue)||typeof r.title!=='string'||!r.title.trim()||r.title.length>150||!cmsDate(r.published_at))throw Error('invalid_public_report');
 if(full&&(['body','source','limitations'].some(k=>typeof r[k]!=='string'||!r[k].trim())||r.body.length>30000||r.source.length>2000||r.limitations.length>2000))throw Error('invalid_public_report');
 return {issue:r.issue,title:r.title,posted_at:cmsDate(r.published_at),...(full?{body:r.body,source:r.source,limitations:r.limitations}:{})};
}
const cmsKey=issue=>'r'+String(issue).padStart(3,'0');
async function cmsMetrics(rows){
 const keys=rows.map(row=>cmsKey(row.issue));
 if(!keys.length)return;
 try{
  const data=await metrics('GET',{keys},true);
  if(!data?.counts||keys.some(key=>!Number.isSafeInteger(data.counts[key]?.views)||data.counts[key].views<0||!Number.isSafeInteger(data.counts[key]?.hearts)||data.counts[key].hearts<0))throw Error('format');
  state.counts=data.counts;state.available=true;safeStatus('조회수와 하트 집계를 확인했습니다.');
 }catch{state.available=false;safeStatus('집계 연결을 확인할 수 없습니다. 공개 원문은 계속 읽을 수 있습니다.');}
}
function cmsSetCanonical(query){
 const tag=document.querySelector('link[rel="canonical"]');if(tag)tag.href=canonical+query;
}
async function cmsRead(action,params){
 if(typeof SUPABASE_URL!=='string'||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(SUPABASE_URL))throw Error('cms_unavailable');
 const u=new URL(SUPABASE_URL+'/functions/v1/beagu-culture-board-v1');
 u.searchParams.set('action',action);u.searchParams.set('format','human');
 for(const [k,v] of Object.entries(params))u.searchParams.set(k,String(v));
 const r=await fetch(u,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(9000),headers:typeof SUPABASE_PUBLISHABLE_KEY==='string'?{apikey:SUPABASE_PUBLISHABLE_KEY}:{}});
 if(!r.ok)throw Error(r.status===404?'not_found':'cms_unavailable');
 return r.json();
}
function cmsShell(title){
 grid.hidden=true;toolbar.hidden=true;hero.hidden=true;detail.hidden=false;detail.replaceChildren();
 const a=el('article',undefined,'culture-article');a.append(el('h1',title));detail.append(a);document.title=title+' | 배구지수';return a;
}
async function cmsRender(route){
 if(route.kind==='invalid')throw Error('not_found');
 if(route.kind==='detail'){
  const data=await cmsRead('report',{issue:route.issue});
  const doc=cmsNormalize(data?.item,route.issue,true),a=cmsShell(doc.title);
  const back=link('← 발행 기록으로 돌아가기','culture-reports.html?archive=1','culture-back');a.prepend(back);
  const meta=el('div',undefined,'culture-meta');append(meta,el('span','배구지수 자체발행','culture-type'),el('span','제 '+doc.issue+'편'),el('span','발행 '+publicDate(doc.posted_at)));
  const body=el('div',undefined,'culture-article-body');markdown(body,doc.body);
  const sources=el('section',undefined,'culture-source');append(sources,el('h2','자료와 해석의 한계'),el('p','자료: '+doc.source),el('p','해석 안내: '+doc.limitations));
  append(a,meta,body,sources);
  cmsSetCanonical('?issue='+doc.issue);
  const item={id:cmsKey(doc.issue),issue:doc.issue,title:doc.title,kind:'cms'};
  detailActions(a,item);await cmsMetrics([doc]);updateDetailMetrics(item);
  await visitDetail(item);
  return;
 }
 const data=await cmsRead('reports',{page:route.page});
 if(!Array.isArray(data?.items)||data.items.length>30)throw Error('invalid_public_report');
 const rows=data.items.filter(r=>Number.isSafeInteger(r?.issue)&&r.issue>=31).map(r=>cmsNormalize(r,null,false));
 const a=cmsShell('교직문화 리포트 발행 기록');a.classList.add('culture-archive');
 a.prepend(link('← 교직문화 리포트','culture-reports.html','culture-back'));
 const lead=el('p','학교의 하루를, 함께 읽는 연구로.','culture-tagline');
 const controls=el('div',undefined,'culture-archive-controls');
 const label=el('label',undefined,'culture-search-label'),field=el('input');field.type='search';field.placeholder='이 페이지의 리포트 제목 검색';field.setAttribute('aria-label','현재 페이지 리포트 제목 검색');field.autocomplete='off';label.append(field);
 const orderLabel=el('label','정렬','culture-sort-label'),order=el('select');order.setAttribute('aria-label','현재 페이지 정렬');
 for(const [value,title] of [['published','최신순'],['views','조회순'],['hearts','하트순']]){const option=el('option',title);option.value=value;if(value!=='published')option.disabled=true;order.append(option);}orderLabel.append(order);
 append(controls,label,orderLabel);
 const result=el('p',undefined,'culture-result-count');result.setAttribute('role','status');
 const list=el('div',undefined,'culture-archive-list');
 function paintArchive(){
  const filtered=rows.filter(row=>matchesQuery({title:row.title},field.value)).slice();
  filtered.sort((a,b)=>{if(state.available&&order.value!=='published'){const k=order.value;const d=state.counts[cmsKey(b.issue)][k]-state.counts[cmsKey(a.issue)][k];if(d)return d;}return b.posted_at.localeCompare(a.posted_at)||b.issue-a.issue;});
  result.textContent=''+(route.page+1)+'페이지 · '+filtered.length+'편 (현재 페이지 '+rows.length+'편)';
  list.replaceChildren();
  for(const row of filtered){
   const item={id:cmsKey(row.issue)},card=el('article',undefined,'culture-archive-item');
   const meta=el('div',undefined,'culture-meta');append(meta,el('span','배구지수 자체발행','culture-type'),el('span','제 '+row.issue+'편'),el('span',publicDate(row.posted_at)));
   const title=el('h2');title.append(link(row.title,'culture-reports.html?issue='+row.issue,'culture-item-title'));
   const foot=el('div',undefined,'culture-archive-foot'),counts=el('div',undefined,'culture-engagement');append(counts,el('span','조회 '+countText(item,'views')),el('span','♡ '+countText(item,'hearts')));
   append(foot,counts,link('리포트 읽기 →','culture-reports.html?issue='+row.issue,'culture-read-link'));
   append(card,meta,title,foot);list.append(card);
  }
  if(!filtered.length)list.append(el('p',field.value.trim()?'이 페이지에 일치하는 글이 없습니다.':'현재 이 페이지에 발행된 글이 없습니다.','culture-state'));
 }
 field.addEventListener('input',paintArchive);order.addEventListener('change',paintArchive);
 append(a,lead,el('p','공개 검증을 마치고 발행한 글입니다. 검색과 정렬은 현재 페이지에 적용됩니다.','culture-archive-note'),controls,result,list);
 const nav=el('nav',undefined,'culture-pagination');nav.setAttribute('aria-label','발행 기록 페이지');
 if(route.page>0)nav.append(link('← 이전 페이지','culture-reports.html?archive=1&page='+(route.page-1),'culture-page-link'));
 nav.append(el('span',String(route.page+1)+' 페이지','culture-page-current'));
 if(data.items.length===30&&route.page<1000)nav.append(link('다음 페이지 →','culture-reports.html?archive=1&page='+(route.page+1),'culture-page-link'));
 a.append(nav);paintArchive();
 cmsSetCanonical('?archive=1'+(route.page?'&page='+route.page:''));
 await cmsMetrics(rows);if(state.available)for(const option of order.options)option.disabled=false;paintArchive();
}
function cmsError(error){
 const missing=error?.message==='not_found';
 const a=cmsShell(missing?'공개된 글을 찾을 수 없습니다.':'발행 정보를 확인할 수 없습니다.');
 a.append(el('p',missing?'비공개 또는 미발행 상태일 수 있습니다.':'지금은 서버 연결을 확인할 수 없습니다. 잠시 후 다시 조회해 주세요.'));
 if(missing){let tag=document.querySelector('meta[name="robots"]');if(!tag){tag=document.createElement('meta');tag.name='robots';document.head.append(tag);}tag.content='noindex';}
}

async function init(){
 const route=cmsRoute(new URLSearchParams(location.search));
 if(route){try{await cmsRender(route);}catch(error){cmsError(error);}return;}
 try{
  const [index,catalog]=await Promise.all([fetchJson('publications/human/index.json'),fetchJson('data/culture-magazine-v1.json')]);
  if(index.audience!=='human'||!Array.isArray(index.items)||catalog.visibility!=='human-public-only'||!Array.isArray(catalog.studies))throw Error('invalid');
  state.teasers=catalog.teasers||{};state.featured=catalog.featured||[];
  state.report=index.items.filter(i=>i.audience==='human'&&i.category==='report'&&/^r\d{3}$/.test(i.slug)).map(i=>({id:i.slug,kind:'report',title:i.title,teaser:state.teasers[i.slug]||'선생님들의 하루에 남은 기록을 함께 읽어 봅니다.',posted_at:i.published_at}));
  state.study=catalog.studies.filter(i=>safeId(i.id)&&/^https:\/\//.test(i.source_url)).map(i=>({...i,kind:'study'}));
  render();
  await refreshMetrics();
  const params=new URLSearchParams(location.search),article=params.get('article'),source=params.get('source');
  if(article!==null||source!==null){
   try{if(article!==null&&/^r\d{3}$/.test(article))await ownDetail(article);
       else if(source!==null&&safeId(source))await studyDetail(source);
       else throw Error('invalid');}
   catch{grid.hidden=true;toolbar.hidden=true;hero.hidden=true;detail.hidden=false;detail.replaceChildren();const a=el('article',undefined,'culture-article');a.append(link('← 목록으로 돌아가기','culture-reports.html','culture-back'),el('h1','공개된 글을 찾을 수 없습니다.'),el('p','목록에서 다른 이야기를 골라 읽어 주세요.'));detail.append(a);}
  }
 }catch{sections.report.replaceChildren(el('p','발행 목록을 불러오지 못했습니다. 다시 방문해 주세요.','culture-state'));sections.study.replaceChildren(el('p','연구 소개를 불러오지 못했습니다.','culture-state'));}
}
void init();
})();
