(()=>{'use strict';
const $=id=>document.getElementById(id),el=(tag,t,cls)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=String(t);if(cls)e.className=cls;return e;};
const root=$('beagu-published-reports'),qa=$('beagu-published-questions'),form=$('beagu-question-form');
if(!root&&!qa)return;
const endpoint=()=>SUPABASE_URL+'/functions/v1/beagu-culture-board-v1';
async function api(action,params={},body){const url=new URL(endpoint());url.searchParams.set('action',action);for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);const headers={apikey:SUPABASE_PUBLISHABLE_KEY};if(body)headers['Content-Type']='application/json';const res=await fetch(url,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(12000)});const d=await res.json();if(!res.ok){const err=Error('request_failed');err.status=res.status;throw err;}return d;}
const issueLabel=n=>'제'+String(n).padStart(3,'0')+'호';
const date=s=>{const d=new Date(s);return Number.isFinite(d.getTime())?d.toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}):'';};

// Share only the published report already delivered by the public endpoint.
function reportShare(item){
 const permalink=item.slug?'https://baeguindex.com/'+(item.category==='qa'?'faq.html':'culture-reports.html')+'?article='+encodeURIComponent(item.slug):'https://baeguindex.com/culture-reports.html?issue='+encodeURIComponent(item.issue);
 const label=item.slug?'배구지수 '+(item.category==='qa'?'Q&A':'교직문화 리포트'):'배구지수 교직문화 리포트 '+issueLabel(item.issue);
 const heading='['+label+'] '+item.title;
 const full=[heading,'발행일: '+date(item.published_at),item.body,'[출처 및 분석 기준]',item.source,'[해석의 한계]',item.limitations,'출처: 배구지수 — 전국 초등학교 교직문화 및 근무환경 자발적 인식조사','원문: '+permalink,'배구지수: https://baeguindex.com/'].join('\n\n');
 const wrap=el('div',undefined,'beagu-share-footer');wrap.append(el('h3','출처 및 공유'),el('p',label+' · '+date(item.published_at),'note'));
 const link=el('a',permalink);link.href=permalink;wrap.append(link);
 const row=el('div',undefined,'beagu-share-actions'),status=el('p','','note');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const manual=el('textarea');manual.className='beagu-board-search';manual.readOnly=true;manual.rows=6;manual.hidden=true;manual.setAttribute('aria-label','수동 복사용 텍스트');
 function copy(label,value){
  const b=el('button',label,'beagu-board-button');b.type='button';b.addEventListener('click',async()=>{
   try{if(!navigator.clipboard?.writeText)throw Error('clipboard');await navigator.clipboard.writeText(value);manual.hidden=true;status.textContent='복사했습니다.';}
   catch{manual.value=value;manual.hidden=false;manual.focus();manual.select();status.textContent='자동 복사를 사용할 수 없습니다. 선택된 텍스트를 직접 복사해 주세요.';}
  });row.append(b);
 }
 copy('원문 전체 복사',full);copy('주소 복사',permalink);
 const threads=el('a','Threads 공유','beagu-board-button');const url=new URL('https://www.threads.com/intent/post');url.searchParams.set('text',heading+'\n전국 초등학교 교직문화 및 근무환경 조사 · 배구지수');url.searchParams.set('url',permalink);threads.href=url.toString();threads.target='_blank';threads.rel='noopener noreferrer';threads.setAttribute('aria-label','Threads 공유 (새 탭)');row.append(threads);
 const indi=el('a','인디스쿨 열기','beagu-board-button');indi.href='https://indischool.com/';indi.target='_blank';indi.rel='noopener noreferrer';indi.setAttribute('aria-label','인디스쿨 열기 (새 탭)');row.append(indi);
 wrap.append(row,status,manual,el('p','인디스쿨에 공유하려면 원문 또는 주소를 복사한 뒤 게시판 운영 규칙에 맞는 공간에 직접 게시해 주세요. 홍보 목적의 게시물은 해당 규칙을 확인해 주세요.','note'));return wrap;
}

const show=(r,msg)=>r.replaceChildren(el('p',msg,'note'));
const nextButton=(r,load)=>{const b=el('button','다음 30개');b.type='button';b.className='beagu-board-button';b.addEventListener('click',()=>{b.disabled=true;load();});r.append(b);};

const articleSlug=new URLSearchParams(location.search).get('article');
const humanHost=root||qa;
const slugOK=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(s);
async function staticHuman(path){const res=await fetch(path,{cache:'no-cache',credentials:'omit'});if(!res.ok)throw Error('not_found');return res.json();}
if(humanHost){
 const target=el('div',undefined,'beagu-board-list');humanHost.before(target);
 const pageURL=qa?'faq.html':'culture-reports.html';
 const categoryOK=r=>qa?r.category==='qa':r.category!=='qa';
 if(articleSlug!==null){
  humanHost.hidden=true;show(target,'게시글을 불러오는 중입니다.');
  void(async()=>{try{
    if(!slugOK(articleSlug))throw Error('invalid');
    const index=await staticHuman('publications/human/index.json');
    if(index.audience!=='human'||!Array.isArray(index.items)||!index.items.some(r=>r.slug===articleSlug&&categoryOK(r)))throw Error('not_found');
    const item=await staticHuman('publications/human/'+articleSlug+'.json');
    if(item.audience!=='human'||item.slug!==articleSlug||!categoryOK(item))throw Error('invalid');
    const article=el('article',undefined,'beagu-board-article');
    article.append(el('p',date(item.published_at),'note'),el('h2',item.title),el('p',item.body,'beagu-board-body'),el('h3','출처 및 분석 기준'),el('p',item.source,'beagu-board-body'),el('h3','해석의 한계'),el('p',item.limitations,'beagu-board-body'),reportShare(item));
    target.replaceChildren(article);document.title=item.title+' | 배구지수';
  }catch{show(target,'공개된 게시글을 찾을 수 없습니다.');}const back=el('a','전체 목록');back.href=pageURL;target.prepend(back);})();
 }else if(!new URLSearchParams(location.search).has('issue')){
  void(async()=>{try{const index=await staticHuman('publications/human/index.json');if(index.audience!=='human'||!Array.isArray(index.items))throw Error('invalid');
  for(const item of index.items){if(item.audience!=='human'||!slugOK(item.slug)||!categoryOK(item))continue;const card=el('article',undefined,'beagu-board-item'),a=el('a',item.title);a.href=pageURL+'?article='+encodeURIComponent(item.slug);card.append(a,el('p',date(item.published_at),'note'));target.append(card);}}catch{show(target,'발행 원고 목록을 불러오지 못했습니다.');}})();
 }
}

if(root&&articleSlug===null){
 let page=0;
 const issue=new URLSearchParams(location.search).get('issue');
 if(issue!==null){
  show(root,'리포트를 불러오는 중입니다.');
  (async()=>{try{const {item}=await api('report',{issue});if(!item||!Number.isInteger(item.issue))throw Error('invalid');const article=el('article',undefined,'beagu-board-article');article.append(el('p',issueLabel(item.issue)+' · '+date(item.published_at),'note'),el('h2',item.title),el('p',item.body,'beagu-board-body'),el('h3','출처 및 분석 기준'),el('p',item.source,'beagu-board-body'),el('h3','해석의 한계'),el('p',item.limitations,'beagu-board-body'));article.append(reportShare(item));const a=el('a','전체 리포트 목록');a.href='culture-reports.html';root.replaceChildren(a,article);document.title=issueLabel(item.issue)+' '+item.title+' | 배구지수';const machine=document.createElement('link');machine.rel='alternate';machine.type='application/json';const machineUrl=new URL(endpoint());machineUrl.searchParams.set('action','report');machineUrl.searchParams.set('format','agent');machineUrl.searchParams.set('issue',String(item.issue));machine.href=machineUrl.toString();document.head.append(machine);}catch(e){show(root,e.status===404?'발행된 리포트가 없습니다.':'리포트를 불러오지 못했습니다. 다시 시도해 주세요.');const a=el('a','전체 리포트 목록');a.href='culture-reports.html';root.append(a);}})();
 }else{
  const load=async()=>{try{const {items}=await api('reports',{page});if(!Array.isArray(items))throw Error('invalid');root.querySelector('button')?.remove();if(page===0)root.replaceChildren();for(const item of items){if(!Number.isInteger(item.issue))continue;const card=el('article',undefined,'beagu-board-item'),a=el('a',issueLabel(item.issue)+' · '+item.title);a.href='culture-reports.html?issue='+encodeURIComponent(item.issue);card.append(a,el('p',date(item.published_at),'note'));root.append(card);}if(!items.length&&page===0)show(root,'아직 발행 등록된 리포트가 없습니다.');if(items.length===30){page++;nextButton(root,load);}}catch{if(page===0)show(root,'리포트 서비스에 연결할 수 없습니다.');else nextButton(root,load);}};show(root,'발행 목록을 불러오는 중입니다.');void load();
 }
}
if(qa&&articleSlug===null){
 let page=0;
 const load=async()=>{try{const {items}=await api('questions',{page});if(!Array.isArray(items))throw Error('invalid');qa.querySelector('button')?.remove();if(page===0)qa.replaceChildren();for(const item of items){const d=el('details',undefined,'beagu-board-item');d.setAttribute('data-beagu-qna','');d.append(el('summary',item.public_question),el('p',item.answer,'beagu-board-body'),el('p',date(item.published_at),'note'));qa.append(d);}if(!items.length&&page===0)show(qa,'새로 공개된 답변이 없습니다.');document.dispatchEvent(new Event('beagu-qna-updated'));if(items.length===30){page++;nextButton(qa,load);}}catch{if(page===0)show(qa,'새 질문 답변을 불러올 수 없습니다. 기존 FAQ는 이용할 수 있습니다.');else nextButton(qa,load);}};void load();
}
if(form){const q=$('beagu-question-text'),consent=$('beagu-question-consent'),status=$('beagu-question-status'),button=$('beagu-question-submit');let busy=false;
form.addEventListener('submit',async e=>{e.preventDefault();if(busy||!consent.checked||!form.reportValidity())return;busy=true;button.disabled=true;status.textContent='등록 결과 확인 중';try{const d=await api('submit_question',{}, {action:'submit_question',question:q.value,consent:true});if(d.accepted!==true)throw Error('invalid');form.reset();status.textContent='질문이 비공개로 접수되었습니다. 관리자가 개인정보를 검토하고 답변을 공개할 수 있습니다.';}catch(err){status.textContent=err.status===429?'현재 접수 한도에 도달했습니다. 나중에 다시 시도해 주세요.':err.status===400?'질문 길이와 개인정보 포함 여부를 확인해 주세요.':'접수 결과를 확인할 수 없습니다. 반복 제출하지 말아 주세요.';}finally{busy=false;button.disabled=false;}});
}
})();