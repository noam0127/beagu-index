(()=>{
'use strict';
const $=id=>document.getElementById(id);
const board=$('culture-board'),boardCount=$('culture-board-count');
if(!board||!boardCount)return;
const search=$('culture-search'),kindButtons=[...document.querySelectorAll('[data-culture-kind]')];
let selectedKind='all';
const normalizeQuery=value=>String(value||'').normalize('NFKC').toLocaleLowerCase('ko-KR').trim();
const matchesQuery=(item,q)=>normalizeQuery([item.title,item.teaser,item.publisher,item.type,item.posted_at,item.description,item.conclusion,item.source_date,item.editorial_date,item.issue_date].filter(Boolean).join(' ')).includes(normalizeQuery(q));
const detail=$('culture-detail'),toolbar=$('culture-toolbar'),hero=document.querySelector('.culture-hero'),sort=$('culture-sort'),status=$('culture-live-status');
const canonical='https://baeguindex.com/culture-reports.html';
const lounge='https://indischool.com/';
const state={report:[],study:[],guide:[],teasers:{},featured:[],counts:{},available:false,cmsBusy:false,visitor:''};
const el=(tag,txt,klass)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=String(txt);if(klass)n.className=klass;return n;};
const append=(parent,...children)=>{parent.append(...children);return parent;};
const link=(label,url,klass)=>{const n=el('a',label,klass);n.href=url;return n;};
const safeId=id=>typeof id==='string'&&/^(?:r\d{3}|ext-[a-z0-9-]{3,50})$/.test(id);
const publicDate=s=>{if(/^\d{4}$/.test(s||''))return s+'년';if(/^\d{4}-\d\d$/.test(s||'')){const a=s.split('-');return a[0]+'년 '+Number(a[1])+'월';}if(!/^\d{4}-\d\d-\d\d$/.test(s||''))return '';return s.split('-').map((v,i)=>i===0?v:String(Number(v))).join('. ')+'.';};
const reportUrl=id=>canonical+'?article='+encodeURIComponent(id);
const sourceUrl=id=>canonical+'?source='+encodeURIComponent(id);
const postUrl=item=>item.kind==='cms'?canonical+'?issue='+encodeURIComponent(item.issue):item.kind==='report'?reportUrl(item.id):sourceUrl(item.id);
const localPostUrl=item=>item.kind==='cms'?'culture-reports.html?issue='+item.issue:'culture-reports.html?'+(item.kind==='report'?'article=':'source=')+encodeURIComponent(item.id);
const countValue=(item,key)=>{const v=state.counts[item.id]?.[key];return Number.isSafeInteger(v)&&v>=0?v:null;};
const countText=(item,key)=>{const v=countValue(item,key);return v===null?'미확인':new Intl.NumberFormat('ko-KR').format(v);};
function metricCompare(a,b,key){const av=countValue(a,key),bv=countValue(b,key);if(av===null)return bv===null?0:1;if(bv===null)return -1;return bv-av;}
const exactDate=value=>{if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d$/.test(value))return '';const t=Date.parse(value+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===value?value:'';};
const editorialDate=item=>{const d=exactDate(item.editorial_date);return d&&d!==item.posted_at?d:'';};
const safeSource=raw=>{try{const url=new URL(raw);return url.protocol==='https:'&&!url.username&&!url.password?url.href:'';}catch{return '';}};
function sourceLink(raw,label='공식 원문 보기'){const url=safeSource(raw);if(!url)return null;const a=link(label,url,'culture-source-link');a.target='_blank';a.rel='noopener noreferrer';return a;}
function engagementLine(item){const box=el('span',undefined,'culture-row-counts');box.append(el('span','조회 '+countText(item,'views')),el('span','좋아요 '+countText(item,'hearts')));return box;}
function validatedMetrics(keys,counts){const result={};if(!counts||typeof counts!=='object')return result;for(const key of keys){const c=counts[key];if(Number.isSafeInteger(c?.views)&&c.views>=0&&Number.isSafeInteger(c?.hearts)&&c.hearts>=0)result[key]={views:c.views,hearts:c.hearts,liked:Boolean(c.liked)};}return result;}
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
 const keys=[...state.report,...state.study].filter(i=>i.kind!=='cms').map(i=>i.id).filter(safeId);
 if(!keys.length)return;
 try{
  const data=await metrics('GET',{keys});
  if(!data||typeof data.counts!=='object'||!data.counts)throw Error('format');
  Object.assign(state.counts,validatedMetrics(keys,data.counts));state.available=true;
 }catch{state.available=false;}
 render();
}
async function act(item,action){
 if(!(item.listed?state.cmsAvailable:state.available)||!state.visitor){safeStatus('하트 기록을 이용할 수 없습니다.');return;}
 const cms=item.kind==='cms';if(cms&&state.cmsBusy)return;
 if(cms){state.cmsBusy=true;updateDetailMetrics(item);}
 try{
  const result=await metrics('POST',{key:item.id,action},cms);
  if(!result||!Number.isSafeInteger(result.views)||!Number.isSafeInteger(result.hearts)||result.views<0||result.hearts<0)throw Error('format');
  state.counts[item.id]={views:result.views,hearts:result.hearts,liked:Boolean(result.liked)};
  if(action!=='view')safeStatus('공감이 반영되었습니다.');
  if(detail&&!detail.hidden)updateDetailMetrics(item);
  else render();
 }catch{safeStatus('지금은 공감을 반영하지 못했습니다. 다시 시도해 주세요.');}
 finally{if(cms){state.cmsBusy=false;if(item.listed)render();else updateDetailMetrics(item);}}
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
 const ready=item.listed?state.cmsAvailable:state.available;
 b.disabled=!ready||countValue(item,'hearts')===null||!state.visitor||(item.kind==='cms'&&state.cmsBusy);
 b.setAttribute('aria-pressed',c.liked?'true':'false');
 b.setAttribute('aria-label',item.title+' 하트 '+(c.liked?'취소':'누르기'));
 if(ready)b.title='이 브라우저에서 한 번씩 공감할 수 있어요';
 return b;
}
function shareButton(item){return button('공유','culture-action',()=>shareItem(item));}
function loungeButton(){const a=link('인디라운지',lounge,'culture-action');a.target='_blank';a.rel='noopener noreferrer';a.title='인디스쿨로 이동한 뒤 라운지를 선택하세요';a.setAttribute('aria-label','인디스쿨 라운지로 이동 (인디스쿨 첫 화면, 새 탭)');return a;}
function rowKind(item){
 if(item.kind==='guide')return 'guide';
 if(item.kind==='study'||item.category==='study')return 'study';
 return 'report';
}
const kindLabel=kind=>kind==='guide'?'실전 가이드':kind==='study'?'국내외 연구':'자체발행';
function rowHref(item){
 if(item.kind==='guide')return item.href;
 return localPostUrl(item);
}
function metaText(item){
 if(item.boardKind==='guide')return '가이드';
 if(item.kind==='cms')return '제 '+item.issue+'편 · 발행 '+publicDate(item.posted_at);
 if(item.boardKind==='report')return item.issue_date?'호 기준일 '+publicDate(item.issue_date)+' · 첫 공개 '+publicDate(item.posted_at):'발행 '+publicDate(item.posted_at);
 if(item.kind==='study')return [item.publisher,item.source_date&&'원자료 발표 '+publicDate(item.source_date),item.posted_at&&'소개 '+publicDate(item.posted_at)].filter(Boolean).join(' · ');
 return '';
}
function renderRow(item){
 const kind=item.boardKind;
 const row=el('article',undefined,'culture-row');
 row.dataset.cultureKind=kind;
 const head=el('div',undefined,'culture-row-head');
 head.append(el('span',kindLabel(kind),'culture-row-badge culture-row-badge-'+kind),link(item.title,rowHref(item),'culture-row-title'));
 const conclusion=kind==='study'&&typeof item.conclusion==='string'?item.conclusion.trim():'';
 const teaser=conclusion||item.teaser||item.description||'';
 const summary=el('p',teaser,'culture-row-teaser');
 const meta=el('div',undefined,'culture-row-meta');
 meta.append(el('span',metaText(item),'culture-row-date'));
 if(editorialDate(item))meta.append(el('span','편집 기준 '+publicDate(editorialDate(item)),'culture-row-date'));
 if(kind!=='guide')meta.append(engagementLine(item));
 if(kind==='study'&&item.kind==='study'&&safeSource(item.source_url))head.append(sourceLink(item.source_url,'원문 보기'));
 row.append(head,summary,meta);
 return row;
}
const featuredRank=id=>{const n=state.featured.indexOf(id);return n<0?999:n;};
function allItems(){
 const list=[];
 for(const kind of ['report','study','guide'])for(const item of state[kind])list.push({...item,boardKind:rowKind(item)});
 return list;
}
function sorted(items){
 const order=sort?.value||'published';
 return items.slice().sort((a,b)=>{
  if(order==='views'||order==='hearts'){
   const diff=metricCompare(a,b,order);
   if(diff)return diff;
  }
  if(a.boardKind==='guide'&&b.boardKind==='guide')return (a.order||0)-(b.order||0);
  // Assigned issue dates organize the series; publication receipts remain unchanged.
  const d=(b.issue_date||b.posted_at||'').localeCompare(a.issue_date||a.posted_at||'');if(d)return d;
  if(a.boardKind==='report'&&b.boardKind==='report'){const f=featuredRank(a.id)-featuredRank(b.id);if(f)return f;}
  else if(a.boardKind==='study'&&b.boardKind==='study'){const o=(b.source_date||'').localeCompare(a.source_date||'');if(o)return o;}
  return String(b.id||'').localeCompare(String(a.id||''),'en');
 });
}
function render(){
 if(!board)return;
 const q=search?.value||'';
 const items=sorted(allItems().filter(item=>selectedKind==='all'||item.boardKind===selectedKind).filter(item=>matchesQuery(item,q)));
 board.replaceChildren(...items.map(renderRow));
 if(!items.length)board.append(el('p',q.trim()?'검색 결과가 없습니다. 다른 검색어로 찾아보세요.':'소개할 글을 불러오지 못했습니다.','culture-state'));
 boardCount.textContent='글 '+items.length.toLocaleString('ko-KR')+'편';
}
sort?.addEventListener('change',()=>render());
search?.addEventListener('input',()=>render());
for(const b of kindButtons)b.addEventListener('click',()=>{selectedKind=b.dataset.cultureKind;for(const x of kindButtons)x.setAttribute('aria-pressed',String(x===b));render();});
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
/* Reading aids only: never change the published article or its receipt. */
const STAT_GLOSSARY=[
 ['odds','누적 오즈비·오즈비',/(?:누적\s*)?오즈비/,'오즈는 어떤 결과의 확률을 그 결과가 나타나지 않을 확률로 나눈 값입니다. 오즈비는 두 오즈의 비율입니다. 누적 오즈비는 순서가 있는 응답의 누적 범주를 비교하는 모형의 지표입니다. 오즈비 2는 확률이 2배라는 뜻이 아닙니다. 비교의 방향과 단위는 연구 방법을 확인하세요.'],
 ['pp','퍼센트포인트(%p)',/퍼센트포인트|%포인트|%p\b/,'두 비율의 차이입니다. 30%에서 40%로 변했다면 10%포인트 증가한 것입니다. 상대적인 증가율 33.3%와는 다릅니다.'],
 ['interval','95% 구간·신뢰구간',/95\s*%\s*(?:신뢰\s*)?구간|신뢰구간/,'추정치의 불확실성을 나타내는 범위입니다. 95% 신뢰구간은 같은 표집·계산 절차를 반복하면 계산된 구간의 약 95%가 참값을 포함하도록 설계됩니다. 표집 편향이나 인과관계까지 해결하지는 않습니다.'],
 ['multiple','다중비교·q값',/다중\s*(?:비교|검정)|q\s*값|q\s*=\s*(?:0?\.\d+|\d+)/,'여러 가설을 검정하면 우연한 발견도 늘어날 수 있습니다. q값은 다중검정에서 거짓 발견을 고려하는 지표입니다. q=.03은 이 결과가 틀릴 확률이 3%라는 뜻이 아닙니다. 구체적인 보정 방법은 연구 방법을 확인하세요.'],
 ['p','p값',/p\s*값|p\s*=\s*(?:0?\.\d+|\d+)/,'귀무가설과 분석 전제가 맞다고 할 때 관찰된 결과만큼 또는 그보다 극단적인 결과가 나올 확률입니다. 귀무가설이 참일 확률이나 효과의 크기는 아닙니다.'],
 ['significance','통계적 유의성',/(?:통계적(?:으로)?\s*)?유의(?:성|한|하게|하지|미한|했|합니|하다|하였)/,'정해진 통계적 기준에서 관찰된 결과가 귀무가설과 얼마나 양립하기 어려운지를 판단하는 개념입니다. 유의하다고 효과가 크거나 인과관계가 입증된 것은 아니며, 유의하지 않다고 효과가 없다고 확정할 수도 없습니다.'],
 ['sample','표본·표본수',/표본\s*수|표본/,'전체 조사 대상 가운데 실제 분석에 포함된 응답, 사람 또는 학교 등입니다. 응답 건수와 학교 수는 다를 수 있으며, 표본이 크다고 대표성이 자동으로 보장되지 않습니다.'],
 ['pair','학교쌍·학교 묶음',/학교\s*쌍|학교\s*묶음/,'학교쌍은 두 시기의 자료를 동일 학교로 연결한 비교 단위입니다. 학교 묶음은 식별 기준에 따라 응답을 학교별로 모은 단위입니다. 잠정 연결과 공식 학교코드 검증을 구별해야 하며 동일 교사 추적을 뜻하지 않습니다.'],
 ['weight','동일가중',/동일\s*가중|학교마다 같은 비중/,'학교마다 응답자 수가 달라도 같은 비중으로 평균을 계산하는 방식입니다. 응답 한 건마다 같은 비중을 주는 평균과 결과가 다를 수 있습니다.'],
 ['cross','횡단면 분석',/횡단면(?:적)?|횡단\s*(?:관련성|분석|연구)/,'특정 시점이나 조사 기간의 자료에서 변수 사이의 관계를 살펴보는 분석입니다. 시간에 따른 변화나 개입의 원인을 직접 입증하지 않습니다.'],
 ['effect','인과관계·인과효과',/인과\s*(?:효과|관계|추론|성)/,'어떤 요인이 실제로 다른 결과를 변화시켰는지를 뜻합니다. 두 변수가 함께 달라지는 관련성만으로 인과관계를 확정할 수 없습니다.'],
 ['confounding','교란변수·교란요인',/교란\s*(?:변수|요인)/,'관심 요인과 결과 모두에 관련되어 둘의 관계를 다르게 보이게 만들 수 있는 다른 요인입니다. 학교 규모나 지역 여건 등이 분석에서 고려될 수 있습니다.'],
 ['regression','회귀모형·회귀계수·경로모형',/회귀\s*(?:모형|분석|계수)|경로모형/,'변수와 결과 사이의 관계를 수식이나 경로로 표현하는 분석입니다. 계수는 해당 모형의 조건과 척도에 따른 관련성의 크기와 방향을 뜻하며 그 자체로 인과효과는 아닙니다.'],
 ['multilevel','위계선형모형',/위계\s*선형\s*모형|다층\s*모형|다수준\s*모형/,'교사가 학교에 속하듯 자료가 여러 층위에 묶여 있는 구조를 고려하는 모형입니다. 같은 학교의 응답들이 서로 독립적이지 않을 수 있다는 점을 고려합니다.'],
 ['mediation','매개효과·직접/간접 경로',/매개\s*(?:효과|경로)|간접\s*(?:효과|경로)|직접\s*경로/,'한 요인과 결과 사이의 관련성이 중간 변수와 연결되는 경로를 매개 또는 간접 경로라고 부릅니다. 직접 경로는 그 중간 경로를 거치지 않는 모형상의 관계입니다. 관찰자료의 경로만으로 인과적 작동을 확정하지 않습니다.'],
 ['moderation','조절효과',/조절\s*(?:효과|변수)/,'한 요인과 결과 사이 관계의 크기나 방향이 다른 조건에 따라 달라지는 현상을 분석하는 개념입니다. 실제 조절효과가 관찰됐는지는 검정 결과를 확인해야 합니다.'],
 ['direction','정적·부적 관계',/(?<![가-힣])(?:정적|부적)(?:으로|\s*(?:관계|관련|상관))/,'정적 관계는 한 변수가 높을 때 다른 변수도 높은 경향, 부적 관계는 다른 변수가 낮은 경향을 뜻합니다. 좋고 나쁨을 평가하거나 원인을 입증하는 말은 아닙니다.'],
 ['meta','메타분석',/메타\s*분석/,'여러 연구에서 보고한 효과나 관련성의 크기를 통계적으로 종합하는 분석입니다. 연구 대상과 방법, 품질, 연구 간 차이도 함께 확인해야 합니다.'],
];
function statNotePlan(value,seen){
 const text=String(value),pieces=[];let pos=0;
 while(pos<text.length){
  let best=null;
  for(const [key,label,pattern,note] of STAT_GLOSSARY){
   if(seen.has(key))continue;
   pattern.lastIndex=0;
   const match=pattern.exec(text);
   // A term already passed cannot be the next new occurrence.
   if(!match)continue;
   const start=match.index;
   if(start<pos)continue;
   if(!best||start<best.start||(start===best.start&&match[0].length>best.text.length))best={key,label,note,start,text:match[0]};
  }
  if(!best){pieces.push({text:text.slice(pos)});break;}
  if(best.start>pos)pieces.push({text:text.slice(pos,best.start)});
  const entry={number:seen.size+1,label:best.label,note:best.note};
  seen.set(best.key,entry);pieces.push({text:best.text,entry});pos=best.start+best.text.length;
 }
 return pieces;
}
function statisticsNotes(roots,bodyText){
 if(/^#{2,4}\s+(?:통계\s*용어\s*(?:주석|풀이|해설)|통계\s*주석)\s*$/m.test(String(bodyText||'')))return null;
 const seen=new Map(),refs=new Map();
 for(const root of roots.filter(Boolean)){
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes=[];
  while(walker.nextNode())if(!walker.currentNode.parentElement?.closest('a,code,pre,script,style'))nodes.push(walker.currentNode);
  for(const node of nodes){
   const parts=statNotePlan(node.nodeValue,seen);
   if(!parts.some(p=>p.entry))continue;
   const frag=document.createDocumentFragment();
   for(const part of parts){
    frag.append(document.createTextNode(part.text));
    if(!part.entry)continue;
    const n=part.entry.number,sup=el('sup'),a=link('['+n+']','#culture-stat-note-'+n);
    a.id='culture-stat-ref-'+n;a.setAttribute('aria-label',part.entry.label+' 주석 '+n+' 보기');
    sup.append(a);frag.append(sup);refs.set(n,a);
   }
   node.parentNode.replaceChild(frag,node);
  }
 }
 if(!seen.size)return null;
 const section=el('section',undefined,'culture-source culture-stat-notes'),heading=el('h2','통계용어 주석');
 heading.id='culture-stat-note-heading';section.setAttribute('aria-labelledby',heading.id);
 const list=el('ol');
 for(const entry of seen.values()){
  const li=el('li');li.id='culture-stat-note-'+entry.number;
  const back=link('본문으로','#culture-stat-ref-'+entry.number);
  back.setAttribute('aria-label',entry.label+' 주석에서 본문으로 돌아가기');
  back.addEventListener('click',()=>{const details=refs.get(entry.number)?.closest('details');if(details)details.open=true;});
  append(li,el('strong',entry.label+' — '),document.createTextNode(entry.note+' '),back);list.append(li);
 }
 append(section,heading,el('p','연구 수치를 이해하기 위한 일반적인 설명입니다. 해당 연구의 자료와 해석 한계도 함께 확인해 주세요.'),list);
 return section;
}

function updateDetailMetrics(item){
 const span=$('culture-detail-views'),actions=$('culture-detail-actions');
 if(span)span.textContent='조회 '+countText(item,'views');
 if(actions)actions.replaceChildren(likeButton(item),shareButton(item),loungeButton());
}
function openDetailBase(item){
 board.hidden=true;boardCount.hidden=true;toolbar.hidden=true;hero.hidden=true;detail.hidden=false;detail.replaceChildren();
 const article=el('article',undefined,'culture-article');
 const back=link('← 교직문화 리포트 목록','culture-reports.html','culture-back');
 const meta=el('div',undefined,'culture-meta');
 meta.append(el('span',item.kind==='report'?'배구지수 자체발행':item.type,'culture-type'));
 meta.append(el('span',item.kind==='report'?(item.issue_date?'호 기준일 '+publicDate(item.issue_date)+' · 첫 공개 '+publicDate(item.posted_at):'발행 '+publicDate(item.posted_at)):'소개 '+publicDate(item.posted_at)));
 if(item.publisher)meta.append(el('span',item.publisher));
 if(editorialDate(item))meta.append(el('span','편집 기준 '+publicDate(editorialDate(item))));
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
 const statNotes=statisticsNotes([body,source.lastElementChild],doc.body);if(statNotes)a.append(statNotes);
 detailActions(a,item);
 await visitDetail(item);
}
async function studyDetail(id){
 const item=state.study.find(x=>x.id===id);if(!item)throw Error('missing');
 const a=openDetailBase(item),body=el('div',undefined,'culture-article-body');
 const source=el('div',undefined,'culture-source culture-source-top');
 append(source,el('p','원문: '+item.source_title),el('p','원자료 발표: '+publicDate(item.source_date)));
 const original=sourceLink(item.source_url);if(original)source.append(original);
 const result=el('section',undefined,'culture-research-conclusion');
 result.append(el('h2',item.conclusion_label==='공개 요약에서 확인한 연구 내용'?item.conclusion_label:'연구의 핵심 결론'),el('p',typeof item.conclusion==='string'&&item.conclusion.trim()?item.conclusion:'공식 원문에서 확인한 결론은 아직 등록되지 않았습니다.'));
 if(typeof item.conclusion==='string'&&item.conclusion.trim()&&typeof item.conclusion_basis==='string'&&item.conclusion_basis.trim())result.append(el('p','근거: '+item.conclusion_basis,'culture-meta'));
 append(body,el('h2','이 연구를 소개하는 이유'),el('p',item.teaser),el('h2','함께 읽을 때 기억할 점'),el('p',item.reading_note));
 append(a,source,result,body);detailActions(a,item);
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
// All published CMS entries are discoverable; only the explicit external-study prefix selects that category.
function cmsCategory(row){
 if(row.title.startsWith('[외부 연구] '))return 'study';
 return 'report';
}
function cmsType(row){return cmsCategory(row)==='study'?'외부 연구':'배구지수 자체발행';}
function cmsOriginalUrls(source){return String(source||'').split(/\r?\n/).map(field=>/^원문 (https:\/\/\S+)$/.exec(field.trim())).filter(Boolean).map(m=>safeSource(m[1])).filter(Boolean);}
function cmsConclusion(body){
 // Only explicit conclusions already in the public CMS article are shown; never infer from the teaser.
 const chunks=String(body||'').split(/\r?\n/);
 let active=false,level=0,result=[];
 for(const line of chunks){
  const heading=/^(#{2,4})\s+(.+?)\s*$/.exec(line.trim());
  if(heading){
   if(active&&heading[1].length<=level)break;
   if(!active&&/^(?:(?:[0-9]+[.)]|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+[.])\s*)?(?:연구의\s*)?(?:핵심\s*)?(?:결론(?:\s*(?:및\s*제언|요약))?|핵심 결과|주요 연구 결과|연구 결과 요약)$/.test(heading[2])){active=true;level=heading[1].length;continue;}
  }
  if(active)result.push(line);
 }
 return result.join('\n').trim();
}
function cmsSources(section,source){
 for(const field of source.split(/\r?\n/)){
  const original=/^원문 (https:\/\/\S+)$/.exec(field);
  if(original){
   try{
    const url=new URL(original[1]);
    if(url.protocol==='https:'&&!url.username&&!url.password){
     const a=link('원문에서 살펴보기',url.href,'culture-source-link');
     a.target='_blank';a.rel='noopener noreferrer';section.append(a);continue;
    }
   }catch{}
  }
  if(field.trim())section.append(el('p',field));
 }
}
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
 return {issue:r.issue,title:r.title,posted_at:cmsDate(r.published_at),editorial_date:exactDate(r.editorial_date),...(full?{body:r.body,source:r.source,limitations:r.limitations,conclusion:typeof r.conclusion==='string'&&r.conclusion.length<=8000?r.conclusion.trim():''}:{})};
}
const cmsKey=issue=>'r'+String(issue).padStart(3,'0');
async function cmsMetrics(rows,listed=false){
 const keys=rows.map(row=>cmsKey(row.issue));
 if(!keys.length)return;
 try{
  const data=await metrics('GET',{keys},true);
  if(!data?.counts||typeof data.counts!=='object')throw Error('format');
  const valid=validatedMetrics(keys,data.counts);Object.assign(state.counts,valid);
  const allValid=keys.every(key=>Object.hasOwn(valid,key));
  if(listed){state.cmsAvailable=allValid;return;}
  state.available=allValid;
 }catch{if(listed)state.cmsAvailable=false;else state.available=false;}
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
 board.hidden=true;boardCount.hidden=true;toolbar.hidden=true;hero.hidden=true;detail.hidden=false;detail.replaceChildren();
 const a=el('article',undefined,'culture-article');a.append(el('h1',title));detail.append(a);document.title=title+' | 배구지수';return a;
}
async function cmsRender(route){
 if(route.kind==='invalid')throw Error('not_found');
 if(route.kind==='detail'){
  const data=await cmsRead('report',{issue:route.issue});
  const doc=cmsNormalize(data?.item,route.issue,true),a=cmsShell(doc.title);
  const back=cmsCategory(doc)?link('← 목록으로 돌아가기','culture-reports.html','culture-back'):link('← 발행 기록으로 돌아가기','culture-reports.html?archive=1','culture-back');a.prepend(back);
  const meta=el('div',undefined,'culture-meta');append(meta,el('span',cmsType(doc),'culture-type'),el('span','제 '+doc.issue+'편'),el('span','발행 '+publicDate(doc.posted_at)));
  if(editorialDate(doc))meta.append(el('span','편집 기준 '+publicDate(editorialDate(doc))));
  const body=el('div',undefined,'culture-article-body');markdown(body,doc.body);
  const sources=el('section',undefined,'culture-source');sources.append(el('h2','자료와 해석의 한계'));
  cmsSources(sources,doc.source);
  sources.append(el('p','해석 안내: '+doc.limitations));
  a.append(meta);
  if(cmsCategory(doc)==='study'){
   const top=el('div',undefined,'culture-source culture-source-top');
   for(const url of [...new Set(cmsOriginalUrls(doc.source))])top.append(sourceLink(url));
   if(top.childElementCount) a.append(top);
   else a.append(el('p','공식 원문 링크 미등록','culture-meta'));
   const box=el('section',undefined,'culture-research-conclusion');
   box.append(el('h2','연구의 핵심 결론'));
   const conclusion=doc.conclusion||cmsConclusion(doc.body);
   if(conclusion){const result=el('div',undefined,'culture-article-body');markdown(result,conclusion);box.append(result);}
   else box.append(el('p','공식 원문에서 확인한 결론은 아직 별도로 등록되지 않았습니다.'));
   a.append(box);
  }
  append(a,body,sources);
  const statNotes=statisticsNotes([body,sources.lastElementChild],doc.body);if(statNotes)a.append(statNotes);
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
  const filtered=rows.filter(row=>matchesQuery(row,field.value)).slice();
  filtered.sort((a,b)=>{if(state.available&&order.value!=='published'){const k=order.value;const d=metricCompare({id:cmsKey(a.issue)},{id:cmsKey(b.issue)},k);if(d)return d;}return b.posted_at.localeCompare(a.posted_at)||b.issue-a.issue;});
  result.textContent=''+(route.page+1)+'페이지 · '+filtered.length+'편 (현재 페이지 '+rows.length+'편)';
  list.replaceChildren();
  for(const row of filtered){
   const item={id:cmsKey(row.issue)},card=el('article',undefined,'culture-archive-item');
   const meta=el('div',undefined,'culture-meta');append(meta,el('span',cmsType(row),'culture-type'),el('span','제 '+row.issue+'편'),el('span',publicDate(row.posted_at)));
   if(editorialDate(row))meta.append(el('span','편집 기준 '+publicDate(editorialDate(row))));
   const title=el('h2');title.append(link(row.title,'culture-reports.html?issue='+row.issue,'culture-item-title'));
   const foot=el('div',undefined,'culture-archive-foot'),counts=el('div',undefined,'culture-engagement');append(counts,el('span','조회 '+countText(item,'views')),el('span','좋아요 '+countText(item,'hearts')));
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

async function addCmsHeadlines(){
 // The public API exposes at most 30 headlines per page; fetch all ordinary batches without private data.
 const seen=new Set();
 try{
  for(let page=0;page<10;page++){
   const data=await cmsRead('reports',{page});
   if(!Array.isArray(data?.items)||data.items.length>30)throw Error('invalid_public_report');
   const rows=data.items.filter(r=>Number.isSafeInteger(r?.issue)&&r.issue>=31).map(r=>cmsNormalize(r,null,false)).filter(row=>!seen.has(row.issue));
   if(!rows.length)break;
   for(const row of rows){
    if(seen.has(row.issue))continue;
    seen.add(row.issue);const category=cmsCategory(row);
    state[category].push({...row,id:cmsKey(row.issue),kind:'cms',type:cmsType(row),category,listed:true});
   }
   render();
   await cmsMetrics(rows,true);render();
   if(data.items.length<30)break;
  }
 }catch{/* Previous successfully loaded public rows remain available. */}
}

async function loadGuideItems(){
 try{
  const data=await fetchJson('data/guide-index-v1.json');
  const items=(Array.isArray(data?.items)?data.items:[]).filter(i=>i&&/^guide-[a-z-]+\.html$/.test(i.url||'')).sort((a,b)=>(a.order||0)-(b.order||0));
  state.guide=items.map(i=>({id:'guide-'+(i.slug||i.url),kind:'guide',title:i.title,description:i.description||'',teaser:i.description||'',href:i.url,order:i.order||0,posted_at:''}));
 }catch{state.guide=[];}
}

async function init(){
 const params=new URLSearchParams(location.search);
 const route=cmsRoute(params);
 if(route){try{await cmsRender(route);}catch(error){cmsError(error);}return;}
 try{
  const [indexResult,catalogResult]=await Promise.allSettled([fetchJson('publications/human/index.json'),fetchJson('data/culture-magazine-v1.json'),loadGuideItems()]);
  const index=indexResult.status==='fulfilled'&&indexResult.value?.audience==='human'&&Array.isArray(indexResult.value.items)?indexResult.value:null;
  const catalog=catalogResult.status==='fulfilled'&&catalogResult.value?.visibility==='human-public-only'&&Array.isArray(catalogResult.value.studies)?catalogResult.value:null;
  if(!index&&!catalog)throw Error('invalid');
  state.teasers=catalog?.teasers||{};state.featured=catalog?.featured||[];
  state.report=(index?.items||[]).filter(i=>i.audience==='human'&&i.category==='report'&&(!Object.hasOwn(i,'visibility')||i.visibility==='public')&&/^r\d{3}$/.test(i.slug)).map(i=>({id:i.slug,kind:'report',title:i.title,teaser:state.teasers[i.slug]||'선생님들의 하루에 남은 기록을 함께 읽어 봅니다.',posted_at:i.published_at,issue_date:exactDate(catalog?.issue_dates?.[i.slug]),editorial_date:exactDate(catalog?.editorial_dates?.[i.slug])||exactDate(i.editorial_date)||(i.updated_at!==i.published_at?exactDate(i.updated_at):'')}));
  state.study=(catalog?.studies||[]).filter(i=>safeId(i.id)&&safeSource(i.source_url)).map(i=>({...i,kind:'study'}));
  render();
  const article=params.get('article'),source=params.get('source');
  if(article===null&&source===null){
   void addCmsHeadlines();
   await refreshMetrics();
   return;
  }
  await refreshMetrics();
  try{if(article!==null&&/^r\d{3}$/.test(article))await ownDetail(article);
      else if(source!==null&&safeId(source))await studyDetail(source);
      else throw Error('invalid');}
  catch{board.hidden=true;boardCount.hidden=true;toolbar.hidden=true;hero.hidden=true;detail.hidden=false;detail.replaceChildren();const a=el('article',undefined,'culture-article');a.append(link('← 목록으로 돌아가기','culture-reports.html','culture-back'),el('h1','공개된 글을 찾을 수 없습니다.'),el('p','목록에서 다른 이야기를 골라 읽어 주세요.'));detail.append(a);}
 }catch{board.replaceChildren(el('p','발행 목록을 불러오지 못했습니다. 다시 방문해 주세요.','culture-state'));boardCount.textContent='';}
}
void init();
})();
