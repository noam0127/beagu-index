/* Beagu Lv.1 approved statistics, 2023-2025. Replaces js/level-search.js.
 * The public legacy percentiles remain public; the protected metrics are
 * fetched exclusively through beagu-level-api after server-side validation.
 * Release: step 4-2, 2026-10-27. No backend or data-table modifications.
 */
(() => {
  'use strict';
  // 2027-01-01 3기준·8분야 표시 명칭 통일(#2415·#2416): 승인 API가 구명칭(label)로 내려도 화면에는 새 표시명을 쓴다.
  // DB 라벨·산식·방향은 그대로이고, 구명칭은 입력 매칭 동의어로 유지한다.
  const DOMAIN_2025_LABELS=Object.freeze(['교직 자율성과 역할','교직원 관계와 문화','근무와 휴가','수업과 업무 부담','업무분장과 학교 운영','교외 체험학습','교사 근무환경','학생·학부모 관계와 대응']);
  const DOMAIN_2025_ALIASES=Object.freeze([
    ['교직관행','교직 관행'],['교직원 문화','교직원문화'],['복무관행','복무 관행'],['업무부하','업무 부하'],
    ['조직운영','조직 운영'],['체험학습 관행','체험학습관행','체험 학습 관행','현장체험학습 관행','현장 체험학습 관행','현장체험학습관행'],['학교환경','학교 환경'],
    ['학생·학부모 문화','학생·학부모문화','학생 학부모 문화']
  ].map(list=>Object.freeze(list)));
  const compactDomain2025=v=>String(v??'').normalize('NFKC').replace(/[·ㆍ•]/g,'·').replace(/\s+/g,'').toLowerCase();
  const DOMAIN_2025_LOOKUP=(()=>{const map=new Map();DOMAIN_2025_LABELS.forEach((label,i)=>{map.set(compactDomain2025(label),i);for(const alias of DOMAIN_2025_ALIASES[i])map.set(compactDomain2025(alias),i);});return map;})();
  function domain2025DisplayLabel(label){const i=DOMAIN_2025_LOOKUP.get(compactDomain2025(label));return i===undefined?label:DOMAIN_2025_LABELS[i];}
  const level = Number(document.documentElement.dataset.beaguLevel);
  const base = `${SUPABASE_URL}/functions/v1/beagu-level-api`;
  const $ = id => document.getElementById(id);
  const key = 'beagu-level-session-v1';
  const memberKey = 'beagu-member-login-session-v2'; // v2.02.33d(#129): 승급한 회원 세션은 이 키에 있다
  const storedToken = () => { try { return localStorage.getItem(key) || localStorage.getItem(memberKey) || ''; } catch (_) { return ''; } };
  const homeEmbed=window.parent!==window&&document.documentElement.dataset.homeSearchEmbed==='1';
  const arcadeTargetId = new URLSearchParams(window.location.search).get('school_id');
  const homeSearchQuery=(new URLSearchParams(location.search).get('q')||'').trim().slice(0,80);
  // Home embed only: the parent passes the page to restore after a
  // back-navigation. Standalone visits keep starting at page 1 (their
  // restore path is the honor-return state), and an out-of-range page
  // is clamped to the last page by searchFresh once the total is known.
  const homeSearchPage=homeEmbed?Math.min(500,Math.max(0,Number.parseInt(new URLSearchParams(location.search).get('page'),10)||0)):0;
  if(homeSearchQuery)$('searchInput').value=homeSearchQuery;
  const arcadeTargetValid = typeof arcadeTargetId==='string'&&/^[A-Z0-9]{7}$/.test(arcadeTargetId);
  let arcadeTargetOpened = false;
  let session = storedToken() || '';
  let authRecoveryToken = '';
  let authGeneration = 0;
  function invalidateSearch(clearOfficeCache=true){ ++serial; ++officeLoadSerial; if(clearOfficeCache){officeDirectoryCache.clear();officeDirectoryPending.clear();pendingSignedReads.clear();localRankInputs=null;localRankPoints=null;localRankPending=null;} clearTimeout(timer); current2026.clear(); visiblePageSchools=[]; geographyComparisons.clear(); arcadeTargetOpened=false; $('results').replaceChildren(); $('resultCount').textContent=''; $('pager').hidden=true; }
  let viewerTier=1;
  const SORT_GROUPS=[["학교 기본정보",[["address","주소",0],["school_name","학교명",0],["promotion_designation","승진 가산점",2]]],["교직문화",[["beagu_percentile_2026","2026 배구지수",1],["beagu_percentile_mean","2023~2025 평균 배구지수",1]]],["학생 환경",[["student_count","학생수",1],["housing_price_won","공동주택 평균 공시가격",2]]],["교사 구성",[["junior_teacher_ratio","2정교사비",1],["male_teacher_ratio","남교사비",1],["september_participation_rate","0904 참여율",2]]],["이용자 반응",[["game_points","게임포인트",1],["view_count","조회수",1],["like_count","좋아요 수",0]]]];
  const sortAllowed=(sort,tier)=>SORT_GROUPS.some(([,items])=>items.some(([key,,min])=>key===sort&&min<=tier));
  function syncSortMenu(){
    const select=$('regionSort'),tier=viewerTier>=2?2:1,previous=select.value;
    if(select.dataset.sortTier!==String(tier)){
      const fragment=document.createDocumentFragment();
      const inlineLocked=key=>['september_participation_rate'].includes(key);
      const append=(label,items,locked=false)=>{if(!items.length)return;const group=document.createElement('optgroup');group.label=label;for(const [key,text,min] of items){const denied=locked||min>tier;const option=new Option((denied?'🔒 ':'')+text+(denied&&inlineLocked(key)?' (Lv.2)':''),key);option.disabled=denied;group.append(option);}fragment.append(group);};
      for(const [label,items] of SORT_GROUPS)append(label,items.filter(([key,,min])=>min<=tier||inlineLocked(key)));
      for(const locked of [1,2].filter(x=>x>tier))append('🔒 LV.'+locked+' 정렬',SORT_GROUPS.flatMap(([,items])=>items).filter(([key,,min])=>min===locked&&!inlineLocked(key)),true);
      select.replaceChildren(fragment);select.dataset.sortTier=String(tier);
    }
    select.value=sortAllowed(previous,tier)?previous:'address';
    if(select.value!==previous){sortDirection='asc';updateSortDirection();}
  }
  function showUpgrade(){
    const isLv2=viewerTier>=2;
    $('lv2UpgradeCard').hidden=isLv2;
    const hint=$('beaguLv2SortHelp'),all=$('beaguAllSorts');if(hint)hint.hidden=isLv2;if(all)all.hidden=!isLv2;
    syncSortMenu();
  }
  let mode = (homeSearchQuery||arcadeTargetValid)?'school':'region', page = homeSearchPage, timer, serial = 0;
  let pagerScrollPending=false;
  $('schoolPanel').hidden=mode!=='school';$('regionPanel').hidden=mode!=='region';$('schoolTab').setAttribute('aria-selected',String(mode==='school'));$('regionTab').setAttribute('aria-selected',String(mode==='region'));
  const LIMIT = 20;
  const YEARS = [2023, 2024, 2025, 2026];
  const conciseQuestion=value=>String(value||'').replace(
    /^\s*\(\d+\s*[~～〜\-–]\s*\d+\)\s*아래는\s*있다\s*,\s*없다\s*혹은\s*모름을\s*체크해\s*주세요\s*/u,
    ''
  ).trim();
  // Exact education office names come from the verified schools table.
  let officeLoadSerial=0;
  // R4: office names are public directory metadata, not survey results.
  // Reuse only successful lists for a short interval within this auth context.
  const officeDirectoryCache=new Map();
  const officeDirectoryPending=new Map();
  const OFFICE_DIRECTORY_TTL=5*60*1000;
  function readOfficeDirectory(region){
    const generation=authGeneration,token=session;
    const current=()=>generation===authGeneration&&token===session&&storedToken()===token;
    const stale=()=>{const e=Error('STALE_OFFICES');e.stale=true;return e;};
    if(!token||!region||!current())return Promise.reject(stale());
    const entry=officeDirectoryCache.get(region);
    if(entry&&entry.generation===generation&&entry.token===token&&Date.now()-entry.at<OFFICE_DIRECTORY_TTL)return Promise.resolve(entry.values);
    const pending=officeDirectoryPending.get(region);
    if(pending&&pending.generation===generation&&pending.token===token)return pending.promise;
    const next={generation,token,promise:null};
    next.promise=(async()=>{
      const result=await api('offices',{region});
      if(!current()||officeDirectoryPending.get(region)!==next)throw stale();
      if(!Array.isArray(result.offices)||result.offices.length>300||result.offices.some(v=>typeof v!=='string'||!v.trim()||v.length>100))throw Error('INVALID_OFFICE_DIRECTORY');
      const values=Object.freeze([...new Set(result.offices)]);
      officeDirectoryCache.set(region,{generation,token,at:Date.now(),values});
      return values;
    })();
    officeDirectoryPending.set(region,next);
    const clear=()=>{if(officeDirectoryPending.get(region)===next)officeDirectoryPending.delete(region);};
    void next.promise.then(clear,clear);
    return next.promise;
  }
  const SORTS=new Set(SORT_GROUPS.flatMap(([,items])=>items.map(([key])=>key)));
  let sortDirection='asc';
  const updateSortDirection=()=>{
    const button=$('regionSortDirection');
    const promotion=$('regionSort').value==='promotion_designation';
    button.disabled=promotion;
    const ascending=sortDirection==='asc';
    button.textContent=promotion?'✓':ascending?'↑':'↓';
    button.setAttribute('aria-label',ascending?'현재 오름차순, 내림차순으로 전환':'현재 내림차순, 오름차순으로 전환');
    button.title=ascending?'현재 오름차순 · 클릭하면 내림차순':'현재 내림차순 · 클릭하면 오름차순';
    if(promotion){button.setAttribute('aria-label','승진 가산점 확인 자료 우선');button.title='확인된 가산점 자료가 있는 학교 우선';}
  };
  // Only the visible name is shortened. The option value remains the verified
  // exact school-support office string used for server-side filtering.
  const shortOfficeName=(full,region)=>{
    const raw=String(full||'').trim();
    if(region==='경남'){
      if(raw==='창원교육지원청')return '창원(본청)';
      if(raw==='창원교육지원청(마산센터)')return '마산센터';
      if(raw==='창원교육지원청(진해센터)')return '진해센터';
    }
    if(!raw.endsWith('교육지원청')){
      if(raw.endsWith('교육청'))return region+'교육청';
      return raw;
    }
    let name=raw.slice(0,-'교육지원청'.length);
    const prefixes=[
      '전남광주통합특별시','강원특별자치도','전북특별자치도','제주특별자치도',
      '세종특별자치시','서울특별시','부산광역시','대구광역시','인천광역시',
      '광주광역시','대전광역시','울산광역시',
      '강원도','경기도','충청북도','충청남도','전라북도','전라남도',
      '경상북도','경상남도','제주도'
    ];
    for(const prefix of prefixes){
      if(name.startsWith(prefix)){name=name.slice(prefix.length);break;}
    }
    if(region==='광주'&&name.startsWith('광주')&&name.length>2)name=name.slice(2);
    return name||raw;
  };
  const escape = v => String(v ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
  const make = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = String(value);
    return node;
  };
  let publicIndex = new Map(), publicStaticAvailable = false, publicLoadError = false;
  let current2026 = new Map();
  let officialBasicsIndex=new Map(),officialBasicsAvailable=false;
  let officialBasicsPending=null;
  function loadOfficialBasics(){
    if(officialBasicsAvailable)return Promise.resolve();
    if(officialBasicsPending)return officialBasicsPending;
    const task=Promise.resolve().then(()=>window.BeaguPublicSchoolBasics2026.index()).then(m=>{
      if(!(m instanceof Map)||!m.size)throw Error('OFFICIAL_BASICS_UNAVAILABLE');
      officialBasicsIndex=m;officialBasicsAvailable=true;
    }).catch(e=>console.warn('2026 공식 기본정보 파일 조회 실패',e));
    officialBasicsPending=task;
    const clear=()=>{if(officialBasicsPending===task)officialBasicsPending=null;};
    void task.then(clear,clear);return task;
  }
  const basicsReady=loadOfficialBasics();
  // Only signed API-approved 2026 values can refresh on an active search page.
  let visiblePageSchools=[];
  let refreshingReleased2026=false;
  // 2026 result snapshots must be invalidated whenever a live recheck fails.
  const approved2026Views=new WeakMap();
  let historicalPresenceByYear={};
  const geographyComparisons=new Map(); // approved national/province benchmarks; never school responses

  function loadHistoricalPresence(){return window.BeaguHonorUI.readPublicHistory()
    .then(data=>{
      const years=data?.schoolIdsByYear;
      if(!years||!['2023','2024','2025'].every(y=>Array.isArray(years[y])&&
          years[y].every(id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id))))return;
      historicalPresenceByYear=Object.fromEntries(
        ['2023','2024','2025'].map(y=>[y,new Set(years[y])]));
    }).catch(e=>{console.warn('조사 기록이 표시되지 않아도 기존 검색은 유지됩니다.',e)});}
  const historicalPresenceReady=loadHistoricalPresence();

  const loaded = fetch('data/public-lv0-percentiles-v1.2.json?v=20261120-all-regions1', {cache:'default'})
    .then(r => { if (!r.ok) throw new Error('PUBLIC_DATA_UNAVAILABLE'); return r.json(); })
    .then(data => { publicIndex = BeaguPublic.buildIndex(data); publicStaticAvailable = true; })
    .catch(error => { console.warn('공개 백분위 파일 미응답, 승인 DB를 사용합니다.', error); });

  async function recoverPublicIndex(list) {
    if(!list.length) return;
    const ids=[...new Set(list.map(s=>String(s.school_id))
      .filter(id=>/^[A-Z0-9]{7}$/.test(id))
      .filter(id=>{
        const item=publicIndex.get(id);
        return !item||!Array.isArray(item.percentiles)||item.percentiles.some(v=>v==null);
      }))];
    if(!ids.length) return;
    const {data,error}=await supabaseClient.from('beagu_school_report_yearly')
      .select('school_id,survey_year,percentile').in('school_id',ids)
      .eq('publication_status','PUBLISHED').in('survey_year',[2023,2024,2025]).limit(100);
    if(error) throw error;
    for(const id of ids) {
      const previous=publicIndex.get(id);
      const values=Array.isArray(previous?.percentiles)?previous.percentiles.slice(0,3):[null,null,null];
      const statuses=Array.isArray(previous?.statuses)?previous.statuses.slice(0,3):
        ['NO_PUBLISHED_VALUE','NO_PUBLISHED_VALUE','NO_PUBLISHED_VALUE'];
      for(const row of data||[]) {
        if(String(row.school_id)!==id || typeof row.percentile!=='number') continue;
        const i=[2023,2024,2025].indexOf(Number(row.survey_year)),n=Number(row.percentile);
        if(i>=0 && Number.isFinite(n) && n>=0 && n<=100&&values[i]===null){
          values[i]=n;statuses[i]='EXISTING_PUBLIC_VALUE_PRESERVED';
        }
      }
      publicIndex.set(id,{percentiles:values,statuses});
    }
    publicLoadError=false;
  }

  function loggedOut(message = '',removeStored=true) {
    const recoveryToken=removeStored?'':storedToken()||'';
    ++authGeneration;
    invalidateSearch();
    session = '';
    arcadeTargetOpened=false;
    $('results').replaceChildren(); $('resultCount').textContent=''; $('pager').hidden=true;
    geographyComparisons.clear();
    visiblePageSchools=[];
    // v2.02.33d(#129): 저장 키 정리는 level 키만 — Lv.0 회원의 memberKey 세션은 지우지 않는다.
    if(removeStored)localStorage.removeItem(key);
    if(removeStored)window.dispatchEvent(new Event('beagu:level-state-change'));
    $('loginPanel').hidden = false;
    $('searchPanel').hidden = true;
    viewerTier=1;
    $('loginMessage').textContent = message;
    authRecoveryToken=recoveryToken;
    delete $('loginPanel').dataset.beaguAuthRecovery;
    if(!removeStored&&recoveryToken){
      // Keep the stored token but fail closed on protected content. A retry is a fresh server check.
      $('loginPanel').dataset.beaguAuthRecovery='true';
      const recoveryGeneration=authGeneration;
      const retry=document.createElement('button');retry.type='button';retry.textContent='인증 다시 확인';
      retry.addEventListener('click',()=>{
        if(recoveryGeneration!==authGeneration||authRecoveryToken!==recoveryToken||storedToken()!==recoveryToken)return;
        retry.disabled=true;session=recoveryToken;
        window.dispatchEvent(new Event('beagu:level-state-change'));void restoreSession();
      },{once:true});
      $('loginMessage').append(' ',retry);
      if(homeEmbed){parent.postMessage({type:'beagu-home-search-unavailable'},location.origin);}
      return;
    }
    // Auth is now in the shared header; never strand logged-out visitors on a blank protected page.
    if(homeEmbed){parent.postMessage({type:'beagu-home-search-unavailable'},location.origin);return;}
    const target=new URL('search.html',location.href);if(homeSearchQuery)target.searchParams.set('q',homeSearchQuery);window.location.replace(target.href);
  }
  function loggedIn(notify=true,restoreQuery=false) {
    authRecoveryToken='';
    delete $('loginPanel').dataset.beaguAuthRecovery;
    if(notify)window.dispatchEvent(new Event('beagu:level-state-change'));
    $('loginPanel').hidden = true;
    $('searchPanel').hidden = false;
    showUpgrade();
    if(typeof loadPromotionExtended==='function')loadPromotionExtended();
    if(typeof loadTransferTiers==='function')loadTransferTiers();
    if(restoreHonorSearch())return;
    if(arcadeTargetValid)void openArcadeTarget();
    else if(homeSearchQuery && $('searchInput').value.trim())void search(page===0,homeEmbed&&new URLSearchParams(location.search).get('confirm')==='1',false);
    else if(restoreQuery&&($('searchInput').value.trim()||$('regionSelect').value))void search(true,false,false);
  }
  function restoreHonorSearch(){
    const helper=window.BeaguHonorReturn,back=helper?.consume('protected');
    if(!back)return false;
    const generation=authGeneration;
    void (async()=>{
      mode=back.mode;$('schoolPanel').hidden=mode!=='school';$('regionPanel').hidden=mode!=='region';$('schoolTab').setAttribute('aria-selected',String(mode==='school'));$('regionTab').setAttribute('aria-selected',String(mode==='region'));
      $('searchInput').value=back.q;
      const region=$('regionSelect'),office=$('officeSelect'),sort=$('regionSort');
      if([...region.options].some(o=>o.value===back.region))region.value=back.region;
      office.replaceChildren(new Option('전체 교육청·교육지원청',''));office.disabled=!region.value;
      if(mode==='region'&&region.value){
        const restoredRegion=region.value,run=++officeLoadSerial;
        office.disabled=true;
        try{
          const values=await readOfficeDirectory(restoredRegion);
          if(run!==officeLoadSerial||generation!==authGeneration||!session||region.value!==restoredRegion||mode!=='region')return;
          for(const value of values)office.add(new Option(shortOfficeName(value,restoredRegion),value));
          if(values.includes(back.office))office.value=back.office;
          office.disabled=false;
        }catch(err){
          if(run!==officeLoadSerial||generation!==authGeneration||err.stale||region.value!==restoredRegion||mode!=='region')return;
          if(err.unauthorized){loggedOut();return;}
          showOfficeRetry(office,restoredRegion);
        }
      }
      if(generation!==authGeneration||!session)return;
      if(SORTS.has(back.sort)&&[...sort.options].some(o=>o.value===back.sort&&!o.disabled))sort.value=back.sort;
      sortDirection=back.direction;updateSortDirection();page=back.page;
      await search(false);if(generation===authGeneration)helper.restoreScroll(back);
    })();
    return true;
  }
  window.BeaguHonorReturn?.bind(()=>({surface:'protected',mode,q:$('searchInput').value,region:$('regionSelect').value,office:$('officeSelect').value,sort:$('regionSort').value,direction:sortDirection,page}));
  async function openArcadeTarget(){
    if(!arcadeTargetValid||arcadeTargetOpened||!session)return;
    arcadeTargetOpened=true;
    const targetGeneration=authGeneration;
    try{
      // Resolve exact school ID; same-name schools must never be mixed up.
      const {data:school,error}=await supabaseClient.from('schools')
        .select('school_id,school_name,sido_standard').eq('school_id',arcadeTargetId).limit(1).maybeSingle();
      if(targetGeneration!==authGeneration)return;
      if(error||!school||String(school.school_id)!==arcadeTargetId)throw Error('SCHOOL_NOT_FOUND');
      mode='school';
      $('searchInput').value=String(school.school_name||'');
      const region=String(school.sido_standard||'');
      let selected=null;
      // Search is paged at 20 entries: scan until exact ID is found.
      for(let candidatePage=0;candidatePage<10;candidatePage++){
        const found=await api('ranked_schools',{searchText:school.school_name,region,office:'',
          sort:'school_name',direction:'asc',page:candidatePage});
        const list=Array.isArray(found.schools)?found.schools:[];
        selected=list.find(item=>String(item.school_id)===arcadeTargetId);
        if(selected||((candidatePage+1)*LIMIT)>=Number(found.total||0))break;
      }
      if(!selected)throw Error('SCHOOL_NOT_IN_RESULTS');
      ++serial;page=0;
      render([selected],1,'school_name_asc',true);
      const trigger=$('results').querySelector('.glory-detail-trigger');
      if(trigger)trigger.click();
      const card=$('results').querySelector('.school-card');
      if(card?.scrollIntoView)card.scrollIntoView({block:'start'});
    }catch(error){
      if(targetGeneration!==authGeneration||error.stale)return;
      console.warn('학교 고유번호 상세조회 실패 · 이름 검색으로 전환합니다.',error);
      if($('searchInput').value.trim())void search(true,false,false);
    }
  }

  // R2: share only in-flight identical signed reads, never completed responses.
  const pendingSignedReads=new Map();
  const coalescedActions=new Set(['verify','offices','ranked_schools','percentiles','school','survey_comparisons']);
  // Screen-local scheduling only: waiting work is not rejected by a count or
  // clock quota. Every actual protected read still goes through the signed API.
  function createScreenReadScheduler(maxActive=3){
    let active=0;const queue=[];
    function drain(){
      while(active<maxActive&&queue.length){
        const entry=queue.shift();
        if(!entry.current()){const e=Error('STALE_SCREEN_READ');e.stale=true;entry.reject(e);continue;}
        active++;
        const run=async()=>{
          try{
            if(!entry.current()){const e=Error('STALE_SCREEN_READ');e.stale=true;throw e;}
            entry.resolve(await entry.send());
          }catch(error){entry.reject(error);}
          finally{active--;drain();}
        };
        void run();
      }
    }
    function submit(send,current){
      return new Promise((resolve,reject)=>{queue.push({send,current,resolve,reject});drain();});
    }
    return Object.freeze({submit,stats:()=>({active,waiting:queue.length})});
  }
  const screenReads=createScreenReadScheduler();
  const screenReadActions=new Set(['school','offices','ranked_schools','percentiles','survey_comparisons','honor_hall']);
  // Retry a server admission rejection once only, with jitter. Do not retry a
  // shared quota 429, auth failure, write, or unknown error; do not replay stale sessions.
  async function recoverBusyRead(sendRead,action,current,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),random=Math.random){
    const first=await sendRead();
    if(first.response.status!==503||first.data?.error!=='READ_BUSY'||
       !['offices','ranked_schools','percentiles','school','survey_comparisons'].includes(action)||!current())return first;
    await pause(2000+Math.floor(random()*1000));
    if(!current()){const stale=Error('STALE_READ_RETRY');stale.stale=true;throw stale;}
    return await sendRead();
  }
  async function api(action, payload = {}, requestSerial=null) {
    const generation=authGeneration, requestToken=session,requestTier=viewerTier;
    const body=JSON.stringify({action,...(action==='school'?{viewLevel:requestTier}:{}),...payload});
    const scopeCurrent=()=>requestSerial===null||requestSerial===serial;
    const requestKey=requestToken&&coalescedActions.has(action)?JSON.stringify([generation,requestToken,requestSerial,body]):null;
    let task=requestKey?pendingSignedReads.get(requestKey):null;
    if(!task){
      task=(async()=>{
        const current=()=>scopeCurrent()&&requestTier===viewerTier&&generation===authGeneration&&requestToken===session&&(!requestToken||requestToken===storedToken());
        const transmit=async()=>{
          const response=action==='verify'&&requestToken&&Object.keys(payload).length===0&&typeof window.BeaguVerifyLevelSession==='function'
            ?await window.BeaguVerifyLevelSession(requestToken):await fetch(base,{
              method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Beagu-Session':requestToken},body
            });
          return {response,data:await response.json().catch(()=>({}))};
        };
        // Do not occupy a slot while waiting for a retry delay. Authentication
        // and writes bypass this queue; each retry is rechecked before sending.
        const sendRead=()=>screenReadActions.has(action)?screenReads.submit(transmit,current):transmit();
        return await recoverBusyRead(sendRead,action,current);
      })();
      if(requestKey){
        pendingSignedReads.set(requestKey,task);
        const release=()=>{if(pendingSignedReads.get(requestKey)===task)pendingSignedReads.delete(requestKey);};
        void task.then(release,release);
      }
    }
    const {response,data}=await task;
    if(!scopeCurrent()||requestTier!==viewerTier||generation!==authGeneration||requestToken!==session||(requestToken&&requestToken!==storedToken())){const stale=new Error('이전 인증 요청 종료');stale.stale=true;throw stale;}
    if (response.status === 401 || (response.status === 403 && data.error !== 'LEVEL2_REQUIRED' && data.error !== 'ACCESS_DENIED')) {
      const error = new Error('인증 만료'); error.unauthorized = true; throw error;
    }
    if (!response.ok) { const error=new Error(data.error || '서버 오류'); error.status=response.status; throw error; }
    if(action==='school'&&(data.school_id!==String(payload.schoolId)||Number(data.level)!==requestTier))throw Error('SCHOOL_CONTEXT_MISMATCH');
    if(action==='school'&&payload.scope!=='history'&&(data.edited2026!==true||!Array.isArray(data.schoolQuestionResults2026)))throw Error('EDITION_UNAVAILABLE');
    return data;
  }

  $('loginForm').addEventListener('submit', async event => {
    event.preventDefault();
    const code = $('levelCode').value.trim();
    $('loginButton').disabled = true;
    $('loginMessage').textContent = '인증 중...';
    const loginTask=window.BeaguLoading?.start('회원번호를 확인하는 중…');
    try {
      const data = await api('login', {code});
      if (!/^[a-f0-9]{64}$/.test(String(data.token||'')) || ![1,2].includes(Number(data.level)) || Number(data.level) < level) {
        $('loginMessage').textContent = '이 등급에서 사용할 수 없는 회원번호입니다.';
        return;
      }
      ++authGeneration; invalidateSearch();
      session = data.token;
      viewerTier=Number(data.level)>=2?2:1;
      geographyComparisons.clear();
      localStorage.setItem(key, session);localStorage.removeItem(memberKey);
      $('levelCode').value = '';
      loggedIn();
      $('searchInput').focus();
    } catch (_) {
      $('loginMessage').textContent = '회원번호를 확인해주세요.';
    } finally {
      $('loginButton').disabled = false;
      window.BeaguLoading?.finish(loginTask);
    }
  });
  $('logoutButton').addEventListener('click', () => { try{if(localStorage.getItem(memberKey)===session)localStorage.removeItem(memberKey);}catch(_){} loggedOut(); });
  window.addEventListener('beagu:participation-authenticated',event=>{
    const next=event.detail;
    if(!next||![1,2].includes(Number(next.level))||Number(next.level)<level||!/^[a-f0-9]{64}$/.test(String(next.token||'')))return;
    if(session!==next.token||viewerTier!==Number(next.level)){++authGeneration;invalidateSearch();}
    session=next.token;
    viewerTier=Number(next.level)>=2?2:1;
    geographyComparisons.clear();
    visiblePageSchools=[];
    loggedIn();
    $('searchInput').focus();
    if($('searchInput').value.trim()||$('regionSelect').value)void search(true,false,false);
  });
  window.addEventListener('beagu:participation-logged-out',()=>loggedOut());
  window.addEventListener('beagu:level-state-updated',event=>{
    const verified=event.detail?.level;
    const saved=storedToken()||'';
    if(session && event.detail?.status==='error'){loggedOut('서버 연결을 확인해 주세요. 기존 인증정보는 유지됩니다.',false);return;}
    if((session||authRecoveryToken) && verified===0 && !saved){loggedOut('인증이 만료되었습니다. 다시 로그인해주세요.');return;}
    // A successful server check can restore the same temporarily locked session.
    // Never revive an old identity after logout or a token replacement.
    if(!session&&authRecoveryToken&&saved===authRecoveryToken&&(verified===1||verified===2)&&verified>=level){
      ++authGeneration;invalidateSearch();session=saved;viewerTier=verified;
      loggedIn(false,true);
      return;
    }
    if(session && saved===session && !$('searchPanel').hidden && (verified===1||verified===2) && verified!==viewerTier){
      ++authGeneration;invalidateSearch();viewerTier=verified;showUpgrade();
      if(!$('searchPanel').hidden)void search(true,false,false);
    }
  });
  $('lv2UpgradeForm').addEventListener('submit',async event=>{
    event.preventDefault();
    if(viewerTier>=2)return;
    const input=$('lv2UpgradeCode'),submit=$('lv2UpgradeSubmit'),message=$('lv2UpgradeMessage');
    const code=input.value.trim(),upgradeGeneration=authGeneration;
    if(!/^[A-Za-z0-9-]{8,120}$/.test(code)){message.textContent='코드 형식을 확인해 주세요.';return;}
    submit.disabled=true;message.textContent='Lv.2 코드를 확인하는 중…';
    try{
      const result=await api('login',{code});
      if(!/^[a-f0-9]{64}$/.test(String(result.token||'')))throw Error('INVALID_SESSION');
      const response=await fetch(base,{method:'POST',cache:'no-store',
        headers:{'Content-Type':'application/json','X-Beagu-Session':result.token},
        body:JSON.stringify({action:'verify'})});
      const checked=await response.json().catch(()=>({}));
      if(upgradeGeneration!==authGeneration)return;
      if(!response.ok||Number(checked.level)!==2){
        message.textContent='아직 Lv.2 권한이 없습니다. 기존 Lv.1 인증은 유지됩니다.';return;
      }
      localStorage.setItem(key,result.token);localStorage.removeItem(memberKey);
      ++authGeneration;invalidateSearch();
      session=result.token;viewerTier=2;showUpgrade();
      window.dispatchEvent(new CustomEvent('beagu:participation-authenticated',
        {detail:{token:result.token,level:2,provisional:checked.provisional===true}}));
      window.dispatchEvent(new Event('beagu:level-state-change'));
      if($('searchInput').value.trim()||$('regionSelect').value)void search(true,false,false);
    }catch(_){message.textContent='코드를 확인해 주세요. 기존 Lv.1 인증은 유지됩니다.';}
    finally{input.value='';submit.disabled=false;}
  });
  function selectMode(nextMode) {
    if(mode===nextMode)return;
    clearTimeout(timer);
    ++officeLoadSerial;
    mode = nextMode;
    $('schoolPanel').hidden = mode !== 'school';
    $('regionPanel').hidden = mode !== 'region';
    // The interest list is independent of the selected search mode.
    $('schoolTab').setAttribute('aria-selected', String(mode === 'school'));
    $('regionTab').setAttribute('aria-selected', String(mode === 'region'));
    if(mode==='region'&&$('regionSelect').value&&$('officeSelect').disabled){
      void loadRegionOffices(null);
    }else void search(true);
  }
  $('schoolTab').addEventListener('click', () => selectMode('school'));
  $('regionTab').addEventListener('click', () => selectMode('region'));

  function showOfficeRetry(select,region){
    select.replaceChildren(new Option(region==='재외한국학교'?'전체 국가':'전체 교육청·교육지원청',''),new Option('목록 조회 실패 · 다시 불러오기','__retry_offices__'));
    select.disabled=false;
  }
  function showTargetOfficeUnavailable(message){
    $('resultCount').textContent=message;
    const wrap=make('div','empty beagu-explore-state');
    wrap.append(make('p','',message));
    const button=make('button','beagu-explore-action','전체 지역 검색');button.type='button';
    button.addEventListener('click',()=>{ $('officeSelect').value='';void search(true); },{once:true});
    wrap.append(button);$('results').replaceChildren(wrap);
  }
  async function loadRegionOffices(target=null,onSelected=null,onlyOffices=false,regionFeedDetail=false){
    const region=$('regionSelect').value,select=$('officeSelect');
    clearTimeout(timer);
    if(target!==null)invalidateSearch(false);
    const run=++officeLoadSerial,generation=authGeneration,token=session;
    const current=()=>run===officeLoadSerial&&generation===authGeneration&&session===token&&storedToken()===token&&$('regionSelect').value===region&&mode==='region';
    select.disabled=true;
    select.replaceChildren(new Option(region?'교육지원청 불러오는 중…':'시도를 먼저 선택하세요',''));
    if(target===null&&!onlyOffices)void search(true);
    else if(target!==null){$('resultCount').textContent='교육지원청 확인 중…';$('pager').hidden=true;}
    if(!region||!token||mode!=='region')return;
    try{
      const values=await readOfficeDirectory(region);
      if(!current())return;
      select.replaceChildren(new Option(region==='재외한국학교'?'전체 국가':'전체 교육청·교육지원청',''));
      for(const value of values)select.add(new Option(shortOfficeName(value,region),value));
      select.disabled=false;
      if(target!==null){
        if(!values.includes(target)){
          showTargetOfficeUnavailable('해당 교육지원청을 찾을 수 없습니다.');return;
        }
        select.value=target;
        if(typeof onSelected==='function')onSelected();
        void search(true);if(!regionFeedDetail)$('results').scrollIntoView({block:'start',behavior:'auto'});
      }
      window.BeaguRegionExplore?.sync();
    }catch(err){
      if(!current()||err.stale)return;
      if(err.unauthorized){loggedOut('인증이 만료되었습니다. 다시 로그인해주세요.');return;}
      showOfficeRetry(select,region);
      if(target!==null)showTargetOfficeUnavailable('교육지원청 목록을 불러오지 못했습니다. 목록을 다시 불러오거나 전체 지역을 검색해 주세요.');
      window.BeaguRegionExplore?.sync();
    }
  }
  $('regionSelect').addEventListener('change',event=>{
    const target=typeof event.detail?.rankingOffice==='string'?event.detail.rankingOffice:null;
    void loadRegionOffices(target,event.detail?.onSelected,false,event.detail?.regionFeedDetail===true);
  });
  $('officeSelect').addEventListener('change',()=>{
    if($('officeSelect').value==='__retry_offices__'){
      $('officeSelect').value='';
      void loadRegionOffices(null,null,true);
      return;
    }
    void search(true);
  });
  $('beaguRegionReset')?.addEventListener('click',()=>{clearTimeout(timer);++officeLoadSerial;$('regionSelect').value='';$('officeSelect').replaceChildren(new Option('시도를 먼저 선택하세요',''));$('officeSelect').disabled=true;$('regionSort').value='address';sortDirection='asc';updateSortDirection();void search(true);$('regionSelect').focus();});
  window.BeaguRegionExplore?.sync();
  // 지역 찾기만 선택형 정렬을 사용합니다. 서버는 페이지 나누기 전에 정렬합니다.
  $('regionSort').addEventListener('change',()=>{
    if(!SORTS.has($('regionSort').value)||!sortAllowed($('regionSort').value,viewerTier)){syncSortMenu();return;}
    sortDirection=['address','school_name'].includes($('regionSort').value)?'asc':'desc';
    updateSortDirection();
    void search(true);
  });
  $('regionSortDirection').addEventListener('click',()=>{
    if($('regionSort').value==='promotion_designation')return;
    sortDirection=sortDirection==='asc'?'desc':'asc';
    updateSortDirection();
    void search(true);
  });
  updateSortDirection();
  $('searchInput').addEventListener('input', () => {
    clearTimeout(timer); timer = setTimeout(() => search(true), 250);
  });
  $('searchInput').addEventListener('keydown',event=>{
    if(event.key!=='Enter'||event.isComposing||!$('searchInput').value.trim())return;
    event.preventDefault();clearTimeout(timer);void search(true,true);
  });
  $('prevPage').addEventListener('click', () => {if($('pager').hidden||$('prevPage').disabled||page<=0)return;page--;pagerScrollPending=true;void search(false);});
  $('nextPage').addEventListener('click', () => {if($('pager').hidden||$('nextPage').disabled)return;page++;pagerScrollPending=true;void search(false);});

  function addRow(host,label,value,comparison=null){
    const div=make('div','data-row');
    const factKey=String(comparison?.factKey||'');
    const official=comparison?.group==='편집본 공식 학교정보';
    const domain=comparison?.group==='2025년 조사 영역별 점수 · 응답 표본 참고';
    const schoolOnly=official&&(comparison?.schoolOnly===true||
      ['establishment_type','vice_principals','lead_teachers','meal_place','milk_lunch'].includes(factKey));
    if(schoolOnly){
      div.classList.add('beagu-school-only-row');
      const key=make('span','beagu-school-only-label',label);
      const val=make('strong','beagu-school-only-value');
      const presence=['vice_principals','lead_teachers','milk_lunch'].includes(factKey);
      const symbol=presence&&['O','X'].includes(String(value).trim())?String(value).trim():null;
      if(symbol){
        const pill=make('span','beagu-ox-pill is-'+(symbol==='O'?'yes':'no'),symbol);
        pill.setAttribute('aria-label',symbol==='O'?'있음':'없음');
        val.append(pill,make('span','beagu-school-only-meaning',symbol==='O'?'있음':'없음'));
      }else val.textContent=String(value||'자료 없음');
      div.append(key,val);
    }else if(official||domain){
      div.classList.add('beagu-comparison-row');
      div.append(make('h5','compare-label',label));
      const grid=make('div','compare-grid');
      const kind=domain?'평균':comparison?.comparisonKind==='mode'?'최빈 보기':'평균';
      for(const [name,v,role] of [
        ['우리 학교',value,'school'],
        ['지역 '+kind,comparison?.regionalAverage||(comparison?.regionalError?'조회 실패':'비교 자료 없음'),'regional'],
        ['전국 '+kind,comparison?.nationalAverage||(comparison?.nationalError?'조회 실패':'비교 자료 없음'),'national']
      ]){
        const cell=make('div','compare-value '+role);
        cell.append(make('span','compare-value-label',name),make('strong','compare-value-text',v));
        grid.append(cell);
      }
      div.append(grid);
      if(Number.isInteger(comparison?.referenceYear))
        div.append(make('small','beagu-compare-source',comparison.referenceYear+'년 자료 기준 · '+(domain?'승인된 학교별 점수 평균 참고값':'검수된 학교 집계값')));
    }else{
      div.append(make('span','',label),make('strong','',value));
    }
    host.append(div);
  }

  function asPublicPercentiles(school) {
    try { return BeaguPublic.values(publicIndex.get(String(school.school_id))); }
    catch (_) { return [null, null, null]; }
  }
  function isDuplicatePublicPercentile(metric, year, value) {
    if (value === null || typeof metric?.label !== 'string' || typeof metric?.value !== 'string') return false;
    if (!metric.label.includes(String(year)) || !metric.label.includes('백분위')) return false;
    const match = metric.value.trim().match(/^(\d{1,3}(?:\.\d+)?)\s*%$/);
    return !!match && Math.abs(Number(match[1]) - value) < 0.005;
  }

  // Reviewed aggregated historical benchmarks. A region's result must never be
  // represented as this particular school's response.
  function loadGeographyComparisons(year,region){
    if(![2023,2024,2025].includes(year)||typeof region!=='string'||
       !/^[가-힣A-Za-z·\s]{2,24}$/.test(region))return Promise.resolve(null);
    const cacheKey=year+'|'+region;
    if(geographyComparisons.has(cacheKey))return geographyComparisons.get(cacheKey);
    const promise=api('survey_comparisons',{year,region}).then(result=>{
      if(Number(result.year)!==year||result.region!==region||!result.items||
         typeof result.items!=='object'||Array.isArray(result.items))throw Error('BAD_COMPARISON_RESULT');
      return result;
    }).catch(error=>{geographyComparisons.delete(cacheKey);throw error;});
    geographyComparisons.set(cacheKey,promise);
    return promise;
  }
  // National ordering is a bounded read through the existing verified session.
  // Never allow a late response to survive a route or authentication change.
  const NATIONAL_SORT_LEVELS={address:0,like_count:0,promotion_designation:2,view_count:1,game_points:1,beagu_percentile_2026:2,housing_price_won:2,september_participation_rate:2};
  window.BeaguNationalRank=Object.freeze({read:async(sort,direction,page)=>{
    const onNational=()=>new URLSearchParams(location.hash.slice(1)).get('region-detail')==='national';
    if(!onNational()||!session||session!==storedToken()||!Object.hasOwn(NATIONAL_SORT_LEVELS,sort)||viewerTier<NATIONAL_SORT_LEVELS[sort]||!['asc','desc'].includes(direction)||!Number.isSafeInteger(page)||page<0||page>749)throw Error('ACCESS_DENIED');
    const generation=authGeneration,token=session,tier=viewerTier;
    const result=await api('ranked_schools',{scope:'national',sort,direction,page,summary:false});
    if(generation!==authGeneration||token!==session||token!==storedToken()||tier!==viewerTier||!onNational())throw Error('STALE_NATIONAL');
    return result;
  }});
  // v2.02.33d(#130): 지역 청/교육지원청(시도·지원청) 소속학교도 전국과 같은 정렬 기준을 쓸 수 있게,
  // 검증 세션으로 ranked_schools(region·office 범위)를 읽는 어댑터를 공개한다.
  // 지역 범위의 ranked_schools 는 검증 세션(Lv.1 이상)이 필요하므로 Lv.0 에서는 못 쓴다.
  const REGION_SORT_LEVELS={address:1,like_count:1,promotion_designation:2,view_count:1,game_points:1,beagu_percentile_2026:2,housing_price_won:2,september_participation_rate:2};
  window.BeaguRegionRank=Object.freeze({read:async(region,office,sort,direction,page)=>{
    const regionOk=typeof region==='string'&&region.length>=1&&region.length<=24&&/^[가-힣A-Za-z·\s]+$/.test(region);
    const officeOk=office===undefined||office===null||typeof office==='string'&&office.length<=100&&!/[\x00-\x1f]/.test(office);
    if(!regionOk||!officeOk||!session||session!==storedToken()||!Object.hasOwn(REGION_SORT_LEVELS,sort)||viewerTier<REGION_SORT_LEVELS[sort]||!['asc','desc'].includes(direction)||!Number.isSafeInteger(page)||page<0||page>500)throw Error('ACCESS_DENIED');
    const generation=authGeneration,token=session,tier=viewerTier;
    const result=await api('ranked_schools',{searchText:'',region,office:office||'',sort,direction,page});
    if(generation!==authGeneration||token!==session||token!==storedToken()||tier!==viewerTier)throw Error('STALE_REGION_RANK');
    return result;
  }});
  function verifiedOptions(year,questionId){
    const authoritative=window.BeaguHistoricalQuestionnaire?.[String(year)]?.[questionId];
    if(Array.isArray(authoritative)&&authoritative.length)return {values:authoritative,source:'verified'};
    return {values:[],source:'missing'};
  }
  // One card per original question: school / region / nation together with
  // the verified rounded distribution. No separate duplicated question list.
  function renderHistoricalBenchmarks(host,year,school,modes,comparison,loadStatus,selections=[]){
    const questions=window.BeaguHistoricalOriginalQuestions?.[String(year)]||{};
    const qids=Object.keys(questions).filter(id=>/^Q\d{2}$/.test(id)).sort();
    if(!qids.length)return;
    const section=make('section','data-section beagu-question-section');
    const header=make('div','beagu-questions-header');
    header.append(make('h4','','문항별 결과'),make('span','beagu-question-count',qids.length+'개 문항'));
    section.append(header);
    section.append(make('p','beagu-question-intro',
      '학교별 검증된 선택 결과를 표시합니다. 전국·지역은 참여 표본의 참고값입니다.'));
    const details=make('details','beagu-source-note');
    details.append(make('summary','','자료 해석 안내'));
    details.append(make('p','',
      '학교 고유 결과는 별도 공개 심사를 통과한 경우에만 표시합니다. 그 외에는 학교가 속한 시도 및 전국의 자발적 참여 표본 집계값을 참고값으로 제공합니다. 지역·전국 기준값은 해당 학교의 응답이나 모집단 전체의 대표값이 아닙니다. 응답 건수와 보기별 분포·비율은 표시하지 않습니다. 2025년 행정업무·학교행사 문항의 체크 목록은 해당 학교 응답에서 확인된 항목의 합집합으로, 모든 응답자가 같은 항목을 선택했다는 뜻은 아닙니다. 응답이 하나인 학교에서는 표시값이 그 응답과 같을 수 있습니다.'));
    section.append(details);
    const all=comparison?.items&&typeof comparison.items==='object'?comparison.items:{};
    const nationalCount=qids.filter(id=>typeof all[id]?.national?.mean==='string'||typeof all[id]?.national?.mode==='string').length;
    const regionalCount=qids.filter(id=>typeof all[id]?.regional?.mean==='string'||typeof all[id]?.regional?.mode==='string').length;
    const overview=make('p','beagu-comparison-status',
      loadStatus==='loading'?'전국·지역 비교값을 불러오는 중…':
      loadStatus==='error'?'비교값 연결 실패 · 다른 연도를 선택한 뒤 다시 시도하세요':
      '전국 '+nationalCount+'/'+qids.length+' · 지역 '+regionalCount+'/'+qids.length+' 문항 비교');
    overview.setAttribute('role','status');
    section.append(overview);
    const vetted=new Map((Array.isArray(modes)?modes:[])
      .filter(d=>Number(d.year)===year&&/^Q\d{2}$/.test(String(d.questionId||''))&&
        window.BeaguHistoricalClosedChoice?.(year,d.questionId,d.modeOption))
      .map(d=>[d.questionId,window.BeaguHistoricalClosedChoice(year,d.questionId,d.modeOption)]));
    const region=String(school?.sido_standard||school?.sido||'지역');
    // Review-approved checkbox choices are a school-level union of selected
    // original options, never an individual answer or raw response combination.
    const selectedOptions=new Map((Array.isArray(selections)?selections:[])
      .filter(item=>year===2025&&item?.year===2025&&['Q03','Q04'].includes(item.questionId)
        &&Array.isArray(item.selectedOptions)&&item.selectedOptions.length>0
        &&item.selectedOptions.every(v=>typeof v==='string'&&v.trim().length>0&&v.length<=180))
      .map(item=>[item.questionId,[...new Set(item.selectedOptions.map(v=>window.BeaguHistoricalClosedChoice?.(year,item.questionId,v)).filter(Boolean))]]).filter(([,values])=>values.length));
    const answerBadge=(value)=>{
      // Transform only exact yes/no/unknown choice labels. Explanatory
      // phrases such as "조금 있다" are never collapsed into O/X.
      const v=String(value||'').trim().replace(/[.!]$/,'');
      if(v==='있다')return {symbol:'O',label:'있다',kind:'yes'};
      if(v==='없다')return {symbol:'X',label:'없다',kind:'no'};
      if(v==='모름'||v==='잘 모름'||v==='잘모름')return {symbol:'?',label:'모름',kind:'unknown'};
      return null;
    };
    const circledOption=value=>{
      if(typeof value!=='string')return null;
      const raw=value.trim();
      // Never convert numeric scores, rates, dates, quantities or measurement units.
      if(/(?:점|%|명|명당|원|㎡|학급|개|년|월|일)$/.test(raw))return null;
      const circles=['','①','②','③','④','⑤','⑥','⑦','⑧','⑨','⑩'];
      const exact=raw.match(/^([1-9]|10)\s*[,，.]?$/);
      if(exact)return circles[Number(exact[1])];
      const labelled=raw.match(/^([1-9]|10)\s*[.)、]\s*(\S[\s\S]*)$/);
      if(labelled)return circles[Number(labelled[1])]+' '+labelled[2];
      if(/^(?:10|[1-9])(?:\s*[,，]\s*(?:10|[1-9]))+$/.test(raw))
        return raw.split(/\s*[,，]\s*/).map(x=>circles[Number(x)]).join(' ');
      return null;
    };
    // A stored school choice may be "1 1회미만" although the original
    // questionnaire option is "① 1회미만". Require an exact option match,
    // so scores, counts, dates and unrelated free text are never reformatted.
    const circledCatalogOption=(value,options)=>{
      if(typeof value!=='string'||!Array.isArray(options)||!options.length)return null;
      const match=value.trim().match(/^(10|[1-9])\s+(\S[\s\S]*)$/);
      if(!match)return null;
      const circle=['','①','②','③','④','⑤','⑥','⑦','⑧','⑨','⑩'][Number(match[1])];
      const label=match[2].trim();
      const normalize=text=>text.replace(/\s+/g,'').trim();
      const exact=options.some(option=>{
        if(typeof option!=='string')return false;
        const original=option.trim().match(/^([①②③④⑤⑥⑦⑧⑨⑩])\s*(\S[\s\S]*)$/);
        return original&&original[1]===circle&&normalize(original[2])===normalize(label);
      });
      return exact?circle+' '+label:null;
    };
    const list=make('div','beagu-question-list');
    const blocks=[];
    for(const id of qids){
      const block=make('article','historical-question-row');
      const question=conciseQuestion(questions[id]);
      const title=make('h5','beagu-question-title');
      title.append(make('span','beagu-question-number',id),document.createTextNode(question));
      block.append(title);
      const comparisonValues=all[id]||{};
      const optionData=verifiedOptions(year,id);
      const benchmark=m=>{
        if(!m||typeof m!=='object')return null;
        const preferred=m.kind==='most_frequent'||m.kind==='mode'?m.mode||m.mean:m.mean||m.mode;
        return window.BeaguHistoricalClosedChoice?.(year,id,preferred)??null;
      };
      const checkboxQuestion=year===2025&&(id==='Q03'||id==='Q04');
      const checked=checkboxQuestion?selectedOptions.get(id)||null:null;
      const cells=[
        ['우리 학교',checkboxQuestion?(checked?.length?'확인된 체크 항목':''):vetted.get(id)||null,'school'],
        [region,benchmark(comparisonValues.regional),'region'],
        ['전국',benchmark(comparisonValues.national),'nation']
      ];
      const grid=make('div','historical-benchmark-grid');
      for(const [label,value,role] of cells){
        const cell=make('div','historical-benchmark-value '+role);
        const top=make('span','beagu-benchmark-label',label);
        const hasValue=typeof value==='string'&&!!value.trim();
        const display=hasValue?value:role==='school'?
          (checkboxQuestion?'검증된 체크 항목 없음':'학교별 문항 집계 미공개'):'비교 자료 없음';
        let val;
        if(role==='school'&&checkboxQuestion&&checked?.length){
          val=make('ul','beagu-selected-options');
          val.setAttribute('aria-label','해당 학교 응답에서 체크된 항목');
          for(const choice of checked){
            const li=make('li','beagu-selected-choice');
            li.append(make('span','beagu-selected-mark','✓'),document.createTextNode(choice));
            val.append(li);
          }
        }else{
          const ordinal=role==='school'&&!checkboxQuestion
            ? (circledOption(value)??circledCatalogOption(value,optionData.values)) :null;
          const displayValue=ordinal??display;
          const flag=answerBadge(value);
          if(flag){
            val=make('div','beagu-benchmark-result beagu-answer-symbol');
            const pill=make('span','beagu-ox-pill is-'+flag.kind,flag.symbol);
            pill.setAttribute('aria-label',flag.label);
            val.append(pill,make('span','beagu-ox-text',flag.label));
          }else{
            val=make('strong','beagu-benchmark-result',displayValue);
          }
        }
        if(!hasValue)cell.classList.add('is-unavailable');
        cell.append(top,val);
        grid.append(cell);
      }
      block.append(grid);
      if(optionData.values.length){
        const optionTitle=make('h6','beagu-options-title',
          optionData.source==='verified'?'원본 설문 보기':'원자료에서 확인된 보기 (전체 목록 미확인)');
        const optionList=make('ul','historical-answer-choices');
        for(const value of optionData.values){
          if(typeof value!=='string'||value.length>180)continue;
          optionList.append(make('li','',value));
        }
        if(checkboxQuestion){
          const folded=make('details','beagu-checkbox-original-options');
          folded.append(make('summary','','전체 설문 보기 확인'));
          folded.append(optionTitle,optionList);
          block.append(folded);
        }else{
          block.append(optionTitle,optionList);
        }
      }else{
        block.append(make('p','beagu-options-empty',
          '해당 문항의 원본 선택지는 아직 검증되지 않았습니다.'));
      }
      blocks.push(block);
      list.append(block);
    }
    if(qids.length>14){
      const finder=make('div','beagu-question-finder');
      const input=make('input','beagu-question-input');
      input.type='search';
      input.placeholder='문항 검색';
      input.setAttribute('aria-label',year+'년 문항 검색');
      const count=make('span','beagu-question-match','전체 '+qids.length+'개');
      const empty=make('p','beagu-question-empty','일치하는 문항이 없습니다.');
      empty.hidden=true;
      input.addEventListener('input',()=>{
        const q=input.value.trim().toLocaleLowerCase('ko-KR');
        let visible=0;
        for(const block of blocks){
          const match=!q||block.textContent.toLocaleLowerCase('ko-KR').includes(q);
          block.hidden=!match;
          if(match)visible++;
        }
        count.textContent=q?'검색 '+visible+'개':'전체 '+qids.length+'개';
        empty.hidden=visible!==0;
      });
      finder.append(input,count);
      section.append(finder,empty);
    }
    section.append(list);
    host.append(section);
  }

  function renderYear(host, year, rows, publicValue, schoolId, modes=[], school=null,comparison=null,loadStatus='loading',selections=[],results2026=[],viewerTier=1,historyErrors={}) {
    host.replaceChildren();
    if(year===2026&&Number(viewerTier)<1){host.append(make('p','beagu-year-release-note','2026년 조사자료는 Lv.1 인증 후 열람할 수 있습니다.'));return;}
    const heading=make('div','beagu-year-header');
    heading.append(make('h3','beagu-year-title',year+'년 조사 결과'));
    heading.append(make('span','beagu-year-caption',year===2026?'등록 편집본':'문항·학교정보 비교'));
    host.append(heading);
    if(year===2026&&Number(viewerTier)>=1){
      host.append(make('p','beagu-year-release-note',
        'Lv.'+viewerTier+' · 2026년 최신 조사: 학교별 공개 결과를 대표 보기로 표시하며 응답 수와 비율은 표시하지 않습니다.'));
    }
    // Fail closed on refresh errors. Never preserve an old 2026 school answer
    // after the signed API cannot re-confirm that the exact version is approved.
    if(year===2026 && loadStatus==='error'){
      host.append(make('p','beagu-year-error',
        '2026년 자료 조회에 일시적으로 실패했습니다. 다시 조회해 주세요.'));
      const retry=make('button','year-2026-button','2026년 자료 다시 조회');
      retry.type='button';
      retry.addEventListener('click',async()=>{
        retry.disabled=true;
        try{
          const fresh=await api('school',{schoolId:String(schoolId),scope:'latest'},serial);
          const owner=host.closest('.school-detail');
          const sync=owner&&approved2026Views.get(owner);
          if(sync)sync(fresh,false);
          else renderYear(host,2026,fresh.rows,null,schoolId,fresh.schoolQuestionModes,null,null,
            'ready',fresh.schoolQuestionSelections,fresh.schoolQuestionResults2026,Number(fresh.level));
        }catch(e){
          if(e.stale||!host.isConnected)return;
          if(e.unauthorized){loggedOut('인증이 만료되었습니다. 다시 로그인해주세요.');return;}
          retry.disabled=false;
        }
      });
      host.append(retry);
      return;
    }
    // Lv.1 results expand inside the selected search card; no page change.
    if(year === 2026) {
      // 2026 questions come exclusively from the registered edition projection.
      const hasQuestions=window.Beagu2026ApprovedResults?.render(host,results2026,{level:viewerTier});
      if(!hasQuestions){
        host.append(make('p','beagu-year-empty',
          '현재 조회 가능한 2026년 학교별 조사자료가 없습니다. 참여 여부와 자료 등록 상태는 다를 수 있습니다.'));
        const survey=make('a','beagu-year-survey-link','2026 조사 참여하기');
        survey.href='/go/survey/';
        survey.target='_blank';
        survey.rel='noopener noreferrer';
        survey.setAttribute('aria-label','2026 배구지수 설문조사 참여하기 (새 창)');
        host.append(survey);
        host.append(make('p','beagu-year-survey-help',
          '참여한 자료는 최종 편집본에 등록되어 조회 가능해지면 표시됩니다.'));
      }
      const reload = make('button','year-2026-button','2026년 자료 새로고침');
      reload.type='button';
      reload.addEventListener('click',async()=>{
        reload.disabled=true;
        reload.textContent='자료 확인 중...';
        try {
          const fresh=await api('school',{schoolId:String(schoolId),scope:'latest'},serial);
          const owner=host.closest('.school-detail');
          const sync=owner&&approved2026Views.get(owner);
          if(sync)sync(fresh,false);
          else renderYear(host,2026,fresh.rows,null,schoolId,fresh.schoolQuestionModes,null,null,
            'ready',fresh.schoolQuestionSelections,fresh.schoolQuestionResults2026,Number(fresh.level));
        } catch(e) {
          if(e.stale||!host.isConnected)return;
          if(e.unauthorized){loggedOut('인증이 만료되었습니다. 다시 로그인해주세요.');return;}
          const owner=host.closest('.school-detail');
          const sync=owner&&approved2026Views.get(owner);
          if(sync)sync(null,true);
          else renderYear(host,2026,[],null,schoolId,[],null,null,'error',[],[],viewerTier);
        }
      });
      host.append(reload);
      return;
    }
    // The already-visible year grid above carries the public percentile; do
    // not repeat the same value as a second section in the expanded detail.
    const yearRows=(Array.isArray(rows)?rows:[]).filter(row=>
      Number(row.year)===year && Number(row.access_level)<=Number(viewerTier));
    const releasedMetrics=[];
    let hadRestricted=false,hadMismatch=false;
    for(const row of yearRows){
      if(row.insufficient){hadRestricted=true;continue;}
      // Only display sanitized summary.metrics released by the signed API.
      for(const metric of Array.isArray(row.summary?.metrics)?row.summary.metrics:[]){
        if(typeof metric?.label!=='string'||typeof metric?.value!=='string')continue;
        if(['district_housing_price_mean','september_participation_rate'].includes(metric.factKey)&&Number(viewerTier)<2)continue;
        if(Number(viewerTier)===1&&year!==2025&&(metric.key==='percentile'||/백분위/.test(metric.label)))continue;
        if(isDuplicatePublicPercentile(metric,year,publicValue))continue;
        if(metric.label.includes(String(year))&&metric.label.includes('백분위')&&publicValue!==null)
          hadMismatch=true;
        releasedMetrics.push({
          label:metric.group==='2025년 조사 영역별 점수 · 응답 표본 참고'?domain2025DisplayLabel(metric.label):metric.label,value:metric.factKey==='district_housing_price_mean'?BeaguSchoolSearchCard.formatHousingPrice(metric.value):metric.value,group:metric.group,
          nationalAverage:metric.factKey==='district_housing_price_mean'&&metric.nationalAverage!=null?BeaguSchoolSearchCard.formatHousingPrice(metric.nationalAverage):metric.nationalAverage,regionalAverage:metric.factKey==='district_housing_price_mean'&&metric.regionalAverage!=null?BeaguSchoolSearchCard.formatHousingPrice(metric.regionalAverage):metric.regionalAverage,
          comparisonKind:metric.comparisonKind,referenceYear:metric.referenceYear,
          nationalError:Boolean(historyErrors[metric.group==='편집본 공식 학교정보'?(metric.comparisonKind==='mode'?'officialCategories':'officialNumbers'):'domains']),
          regionalError:Boolean(historyErrors.region||historyErrors[metric.group==='편집본 공식 학교정보'?(metric.comparisonKind==='mode'?'officialCategories':'officialNumbers'):'domains']),
          factKey:metric.factKey,schoolOnly:metric.schoolOnly
        });
      }
    }
    if(releasedMetrics.length||hadRestricted||hadMismatch){
      const section=make('section','data-section beagu-approved-section');
      section.append(make('h4','','학교별 승인 자료'));
      if(year===2025 && releasedMetrics.some(m=>m.group==='2025년 조사 영역별 점수 · 응답 표본 참고')){
        section.append(make('p','beagu-source-caption',
          '영역별 점수는 참여 응답을 요약한 참고값으로, 학교 전체 교사의 의견을 대표하지 않습니다.'));
      }
      BeaguDetailGroups.appendGrouped(section,releasedMetrics,(body,m)=>addRow(body,m.label,m.value,m));
      // Explain the direction of the domain scores where the scores appear.
      // Only the 2025 '분야별 점수' group receives this short note.
      const domainBody=section.querySelector('.beagu-detail-group[data-topic="domains"] .beagu-detail-body');
      if(domainBody){
        domainBody.insertBefore(
          make('p','beagu-domain-score-note','점수가 높을수록 교사 부담이 증가합니다.'),
          domainBody.firstChild
        );
      }
      section.querySelectorAll('.beagu-detail-group').forEach(group=>{group.open=true;});
      if(hadMismatch)section.append(make('p','beagu-source-caption','출처별 백분위 값이 달라 원본 검수가 필요합니다.'));
      if(hadRestricted)section.append(make('p','beagu-source-caption','일부 세부 항목은 승인 범위에 따라 제공되지 않습니다.'));
      host.append(section);
    }
    renderHistoricalBenchmarks(host,year,school,modes,comparison,loadStatus,selections);
  }


  function metricValue(m) { return String(m.value)+(m.unit && !String(m.value).endsWith(m.unit) ? m.unit : ''); }
  const valid2026=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100;
  let rankPaintSerial=-1;
  function rank2026State(value,tier){
    return [1,2].includes(tier)&&valid2026(value)?{status:'published',value}:{status:'loading'};
  }
  function sync2026SortPrimary(card,current,tier){
    const node=card.querySelector('[data-sort-key="beagu_percentile_2026"] .school-sort-primary-value');
    if(node)node.textContent=tier<1?'Lv.1 전용':valid2026(current?.value)?current.value.toFixed(1)+'%':
      BeaguSchoolSearchCard.currentLabel(current?.status||'loading',card.dataset.schoolId);
  }
  function rank2026NeedsRefresh(list,states,tier){
    return [1,2].includes(tier)&&list.some(s=>{
      if(!Object.hasOwn(s,'beagu_percentile_2026'))return false;
      const state=states.get(String(s.school_id));
      return state?.status==='error'||(state&&((valid2026(s.beagu_percentile_2026)?s.beagu_percentile_2026:null)!==(valid2026(state.value)?state.value:null)));
    });
  }
  function updateRank2026Notice(list){
    const host=$('resultCount');host.querySelector('[data-rank-2026-notice]')?.remove();
    if(mode!=='region'||$('regionSort').value!=='beagu_percentile_2026'||!rank2026NeedsRefresh(list,current2026,viewerTier))return;
    const button=make('button','beagu-explore-action','2026 순위 다시 조회');button.type='button';button.dataset.rank2026Notice='1';
    button.addEventListener('click',()=>void search(false),{once:true});host.append(button);
  }
  function percentilePanel(school) {
    const id=String(school.school_id);
    const index=publicIndex.get(id),current=current2026.get(id);
    return BeaguSchoolSearchCard.percentiles({
      schoolId:id,publicValues:asPublicPercentiles(school),
      publicLoading:!publicStaticAvailable&&!publicLoadError&&!index,
      recordedYears:['2023','2024','2025'].filter(y=>historicalPresenceByYear[y]?.has(id)),
      statuses:index?.statuses || [],
      publicError:publicLoadError,
      value2026:current?.value ?? null,
      status2026:current?.status || 'loading',
      locked:false,viewerTier
    });
  }
  // Independently public official-source facts are shown to verified Lv.1 and Lv.2. The existing
  // card and survey disclosure remain unchanged; no survey approvals are implied.
  // Reuse the three existing facts, not a second expandable profile.
  // Source years are explicit. The historical sort cache uses 2024 teacher
  // ratios; the 2026 full-staff projection is NOT a certified elementary
  // teacher denominator and must not silently replace those ratios.
  function renderOfficial2026(card,profile,status,school,publicOnly=false){
    if(![1,2].includes(viewerTier)||Number(card.dataset.accessLevel)!==viewerTier)return;
    const facts=card.querySelector('.glory-facts');
    if(!facts)return;
    const official=officialBasicsIndex.get(String(school?.school_id));
    if(publicOnly&&!official)return;
    const ranked=school?.staticFactsOnly===true;
    const ready=!ranked&&profile?.source_year===2026;
    const number=(v,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
    const legacy=(v,max)=>v!==null&&v!==undefined&&v!==''&&number(Number(v),max)?Number(v):null;
    const fields=[
      ['student_count',official?.student_count??(ready&&number(profile.student_count,100000)?profile.student_count:null),ranked?null:legacy(school?.student_count,100000),Number(school?.student_reference_year),'명'],
      ['male_teacher_ratio',official?.male_teacher_ratio??(ready&&profile.ratio_basis==='ELEMENTARY_TEACHER_CERTIFIED'&&number(profile.male_teacher_ratio,100)?profile.male_teacher_ratio:null),ranked?null:legacy(school?.male_teacher_ratio,100),2024,'%'],
      ['junior_teacher_ratio',official?.second_grade_teacher_ratio??(ready&&profile.ratio_basis==='ELEMENTARY_TEACHER_CERTIFIED'&&number(profile.second_grade_teacher_ratio,100)?profile.second_grade_teacher_ratio:null),ranked?null:legacy(school?.junior_teacher_ratio,100),2024,'%'],
      ['teacher_total',official?.teacher_total??null,null,2026,'명']
    ];
    if(!facts.querySelector('[data-fact-key="teacher_total"]')){
      const item=make('div','glory-fact');item.dataset.factKey='teacher_total';
      item.append(make('span','glory-fact-label','교원 수'),make('strong','glory-fact-value','자료 없음'));facts.append(item);
    }
    let all2026=true;
    for(const [key,latest,previous,previousYear,unit] of fields){
      const item=facts.querySelector('[data-fact-key="'+key+'"]');
      if(!item)continue;
      // A delayed public file may fill its own fields, but cannot erase a
      // newer signed value or failure for fields absent from that file.
      if(publicOnly&&latest===null){
        if((item.dataset&&item.dataset.factYear)!=='2026')all2026=false;
        continue;
      }
      const value=latest!==null?latest:previous;
      const year=latest!==null?2026:previousYear;
      const known=Number.isInteger(year)&&year>=2000&&year<=2026;
      if(value===null||year!==2026)all2026=false;
      item.querySelector('.glory-fact-value').textContent=value===null?'자료 없음':value.toLocaleString('ko-KR',{maximumFractionDigits:2})+unit;
      const publicKey=key==='junior_teacher_ratio'?'second_grade_teacher_ratio':key;
      if(year===2026&&official&&value!==null&&value===official[publicKey])window.BeaguPublicMetricCompare?.linkValue(item.querySelector('.glory-fact-value'),String(school.school_id),publicKey,2026,value);
      if(key==='junior_teacher_ratio')window.BeaguPublicSchoolBasics2026?.decorateTeacherDecile(item,item.querySelector('.glory-fact-value'),String(school.school_id),year===2026&&official&&value===official[publicKey]?value:null);
      // v2.02.45b(석담님 2027-01-01 23:39 지시): 반복되는 「2026년 기준」 라벨 삭제.
      // 2026 값은 제목(「2026 학교 기본정보」)이 기준연도를 말하므로 칸 아래에 다시 적지 않는다.
      // 이전 연도 값(예: 2024년 기준)만 근거 연도를 작게 남긴다.
      if(item.dataset)item.dataset.factYear=known?String(year):'';
      let source=item.querySelector('.glory-fact-year');
      if(year===2026){if(source&&typeof source.remove==='function')source.remove();}
      else{
        if(!source){source=make('span','glory-fact-year');item.append(source);}
        source.textContent=value===null?'공식 자료 미확인':known?year+'년 기준':'기준연도 미확인';
      }
    }
    let heading=card.querySelector('.official-school-basics-2026');
    if(!heading){heading=make('h3','official-school-basics-2026');facts.before(heading);}
    heading.textContent=all2026?'2026 학교 기본정보':'학교 기본정보';
    heading.title=official?'학교알리미 2026 공식 자료':ranked?'2026년 정적 공개 자료 기준':status==='UNAVAILABLE'?'2026 공식자료 조회 실패':status==='LOADING'?'2026 공식자료 확인 중':'확인된 기준연도의 세 가지 지표만 표시';
  }
  function paintRemoteSchoolDesignation(card,designation,failed=false){
    // v2.02.45: 승진가산점(도서·벽지·접적 포함)은 Lv.2 이상만 — Lv.1 카드에는 표시하지 않는다.
    if(viewerTier!==2)return;
    const old=card.querySelector('[data-beagu-remote-designation]');if(old)hideRemoteDesignation(old);
    if(document.hidden)return;
    const placeholder=card.querySelector('.beagu-promotion-meta .glory-context-value');
    if(!placeholder)return;
    const labels={도서:'도서지역',벽지:'벽지지역',접적:'접적지역'};
    // v2.02.28o: 승진 가산점은 비회원 포함 전 레벨 공개 — 서버 응답이 없으면 공개 지정 목록으로 채운다.
    const local=window.BeaguSchoolSearchCard?.promotionDesignation2026?.(card.dataset.schoolId);
    const value=typeof designation==='string'?designation:local;
    // v2.02.45b(석담님 2027-01-01 23:39 지시): 🔬/🎓 확정 배지가 1개라도 있으면 도서·벽지용 「해당 없음」을 표시하지 않는다.
    // (배지도 없고 법정 지정도 없는 학교만 「해당 없음」 표시 · 조회 실패는 지정 없음과 구분)
    const tags=card.querySelector('.beagu-promotion-meta .glory-context-tags');
    const hasExtended=!!(tags&&tags.querySelector('[data-beagu-promotion-extended]'));
    if(value||hasExtended){placeholder.hidden=true;placeholder.textContent='';}
    else{placeholder.hidden=false;placeholder.textContent=failed&&!local?'조회 실패':'해당 없음';}
    if(typeof value!=='string'||!Object.hasOwn(labels,value))return;
    const facts=card.querySelector('.glory-facts');if(!facts)return;
    const line=make('p','beagu-remote-designation','승진 가산점 참고 · '+labels[value]);
    line.dataset.beaguRemoteDesignation='1';
    if(tags){if(placeholder)placeholder.hidden=true;line.classList.add('glory-context-tag');line.textContent=labels[value];tags.append(line);const row=tags.closest('.glory-context-row');row.hidden=false;row.closest('.glory-context').hidden=false;}
    // v2.02.31f: Lv.1 이상이면 확정 추가 자료 배지(🔬26/🔬27 · 🎓 · 추가 지역가산점)를 다시 붙인다.
    window.BeaguPromotionExtended?.decorateCard?.(card);
  }
  function hideRemoteDesignation(el){
    const placeholder=el.closest('.glory-context-row')?.querySelector('.glory-context-value');
    el.remove();
    if(placeholder){placeholder.hidden=false;placeholder.textContent='확인 중';}
  }
  // v2.02.45: 승진가산점 확정 추가 자료(연구학교 🔬26/🔬27 · 교육실습 🎓 · 추가 지역가산점)는 Lv.2 이상만
  // 서버 게이트(beagu-level-api promotion_extended)로 받아 카드에 붙인다. Lv.0·비회원·Lv.1은 받지 않는다.
  function loadPromotionExtended(){
    const helper=window.BeaguPromotionExtended;
    if(!helper||viewerTier<2||!session)return;
    if(helper.isLoaded?.()){helper.decorateCards?.(document);return;}
    void helper.load(session).then(ok=>{if(ok&&session===storedToken())helper.decorateCards?.(document);}).catch(()=>{});
  }
  window.addEventListener('beagu:promotion-extended',()=>window.BeaguPromotionExtended?.decorateCards?.(document));
  // v2.02.45: 전보 급지는 Lv.1 이상이면 서버 게이트(beagu-level-api transfer_tiers)로 받아 별도 배지로 붙인다.
  function loadTransferTiers(){
    const helper=window.BeaguTransferTier;
    if(!helper||viewerTier<1||!session)return;
    if(helper.isLoaded?.()){helper.decorateCards?.(document);return;}
    void helper.load(session).then(ok=>{if(ok&&session===storedToken())helper.decorateCards?.(document);}).catch(()=>{});
  }
  window.addEventListener('beagu:transfer-tiers',()=>window.BeaguTransferTier?.decorateCards?.(document));
  function paintSeptemberParticipation(card,result){
    if(viewerTier!==2||card.dataset.accessLevel!=='2'||document.hidden)return;
    const row=card.querySelector('[data-beagu-september-participation]');if(!row)return;
    const values=result?.septemberParticipationRate2023,id=card.dataset.schoolId;
    const n=values&&Object.hasOwn(values,id)?values[id]:null;
    const valid=result?.septemberParticipationStatus==='OK'&&typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100;
    row.querySelector('.glory-context-value')?.remove();
    const label=valid?n.toLocaleString('ko-KR',{maximumFractionDigits:2})+'%':
     result?.septemberParticipationStatus!=='OK'||!values?'조회 실패':Object.hasOwn(values,id)?'자료 없음':'자료 미확인';
    row.append(make('strong','glory-fact-value glory-context-value',label));
    row.hidden=false;row.dataset.beaguSeptemberState=result?.septemberParticipationStatus==='OK'?'resolved':'unresolved';
    const section=row.closest('.glory-context');if(section)section.hidden=!section.querySelector('.glory-context-row:not([hidden])');
  }
  function clearRemoteSchoolDesignations(){
    document.querySelectorAll('[data-beagu-remote-designation]').forEach(hideRemoteDesignation);
    document.querySelectorAll('.school-card[data-access-level="2"] [data-beagu-september-participation]').forEach(row=>{
      const field=row.querySelector('.glory-context-value');if(field)field.textContent='확인 중';row.dataset.beaguSeptemberState='unresolved';
      const section=row.closest('.glory-context');if(section)section.hidden=!section.querySelector('.glory-context-row:not([hidden])');
    });
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearRemoteSchoolDesignations();});
  window.addEventListener('beagu:level-state-change',clearRemoteSchoolDesignations);
  window.addEventListener('pagehide',clearRemoteSchoolDesignations);
  window.addEventListener('storage',e=>{if(e.storageArea===localStorage&&(e.key===key||e.key===memberKey||e.key===null))clearRemoteSchoolDesignations();});
  let honorBatchGeneration=0;
  function invalidateHonorBatch(){honorBatchGeneration++;document.querySelectorAll('[data-beagu-participation][data-beagu-honor-protected]').forEach(n=>n.remove());}
  window.addEventListener('pagehide',invalidateHonorBatch);
  window.addEventListener('beagu:level-state-change',invalidateHonorBatch);
  window.addEventListener('storage',e=>{if(e.storageArea===localStorage&&(e.key===key||e.key===memberKey||e.key===null))invalidateHonorBatch();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)invalidateHonorBatch();});
  // Hydrate only missing Lv.2 prices on the visible page. Never cache protected prices in directory data.
  function searchHousingIds(list,tier){
    return tier===2?[...new Set(list.filter(s=>!Object.prototype.hasOwnProperty.call(s,'housing_price_won')).map(s=>String(s.school_id)).filter(id=>/^[A-Z0-9]{7}$/.test(id)))].slice(0,20):[];
  }
  function paintSearchHousing(ids,result,requestId,generation,token){
    if(!ids.length||viewerTier!==2||serial!==requestId||authGeneration!==generation||session!==token||storedToken()!==token)return;
    const ok=result?.housingPricesStatus==='OK'&&result.housingPrices&&typeof result.housingPrices==='object'&&!Array.isArray(result.housingPrices);
    const values=ok?result.housingPrices:{};
    for(const card of $('results').querySelectorAll('.school-card')){
      const id=card.dataset.schoolId;
      if(!ids.includes(id)||card.dataset.accessLevel!=='2')continue;
      const v=Object.prototype.hasOwnProperty.call(values,id)?values[id]:null;
      const label=ok?BeaguSchoolSearchCard.formatHousingPrice(typeof v==='number'&&Number.isFinite(v)&&v>0?v:null):'조회 실패';
      const fact=card.querySelector('[data-fact-key="housing_price_won"] .glory-fact-value');
      if(fact)fact.textContent=label;
      const preview=card.querySelector('.beagu-housing-amount');
      if(preview)preview.textContent=label;
    }
  }
  let pagePercentileGeneration=0;
  function loadPagePercentiles(list,requestId,includeHousing=false){
    const ids=[...new Set(list.map(s=>String(s.school_id)).filter(id=>/^[A-Z0-9]{7}$/.test(id)))];
    if(!ids.length)return;
    const batchGeneration=++pagePercentileGeneration;
    const honorGeneration=++honorBatchGeneration,honorToken=session,housingGeneration=authGeneration;
    const housingIds=includeHousing?searchHousingIds(list,viewerTier):[];
    // A late response must not resurrect an older released value after a
    // newer check (including a failed check) has superseded this batch.
    const batchCurrent=()=>batchGeneration===pagePercentileGeneration&&serial===requestId&&authGeneration===housingGeneration&&session===honorToken&&storedToken()===honorToken;
    const honorCurrent=()=>honorGeneration===honorBatchGeneration&&serial===requestId&&session===honorToken&&storedToken()===honorToken&&!document.hidden;
    const refresh=()=>{
      if(serial!==requestId)return;
      for(const school of list){
        const id=String(school.school_id);
        for(const card of $('results').querySelectorAll('.school-card')){
          if(card.dataset.schoolId!==id)continue;
          sync2026SortPrimary(card,current2026.get(id),viewerTier);
          const old=card.querySelector('.percentile-panel');
          if(old){
            old.replaceWith(percentilePanel(school));
            BeaguSchoolSearchCard.updateRecordedYears(card);
          }
          const history=card.querySelector('.beagu-yearly-percentiles');
          if(history)history.replaceChildren(...yearlyPercentileHistory(school,viewerTier).childNodes);
          break;
        }
      }
      updateRank2026Notice(list);
    };
    // Restore only unresolved rows on the existing refresh path (e.g. back/forward cache).
    const includeSeptember=viewerTier===2&&(includeHousing||[...$('results').querySelectorAll('.school-card')].some(card=>ids.includes(card.dataset.schoolId)&&card.dataset.accessLevel==='2'&&card.querySelector('[data-beagu-september-participation]')?.dataset.beaguSeptemberState!=='resolved'));
    const payload={schoolIds:ids,viewLevel:viewerTier,...(housingIds.length?{housingSchoolIds:housingIds}:{}),...(includeSeptember?{includeSeptemberParticipation2023:true}:{})};
    return api('percentiles',payload,requestId).then(result=>{
      if(!batchCurrent())return;
      paintSearchHousing(housingIds,result,requestId,housingGeneration,honorToken);
      if(honorCurrent())window.BeaguHonorUI?.authorizedCards([...$('results').querySelectorAll('.school-card')].filter(c=>ids.includes(c.dataset.schoolId)),viewerTier,historicalPresenceByYear,viewerTier===2?result.honorParticipation2026:null);
      for(const id of ids){
        current2026.set(id,BeaguSchoolSearchCard.currentResult(result,id,viewerTier));
      }
      refresh();
      if([1,2].includes(viewerTier)){
        for(const card of $('results').querySelectorAll('.school-card')){
          const id=card.dataset.schoolId;
          if(ids.includes(id)){
            renderOfficial2026(card,result.official2026?.[id]||null,
              result.official2026_status==='UNAVAILABLE'?'UNAVAILABLE':'OK',list.find(s=>String(s.school_id)===id));
            paintRemoteSchoolDesignation(card,result.remoteSchoolDesignations2026?.[id],!result.remoteSchoolDesignations2026);
            if(includeSeptember&&honorCurrent())paintSeptemberParticipation(card,result);
          }
        }
      }
    }).catch(err=>{
      if(!batchCurrent())return;
      if(err.unauthorized){loggedOut('인증이 만료되었습니다. 다시 로그인하세요.');return;}
      paintSearchHousing(housingIds,null,requestId,housingGeneration,honorToken);
      if(honorCurrent())window.BeaguHonorUI?.authorizedCards([...$('results').querySelectorAll('.school-card')].filter(c=>ids.includes(c.dataset.schoolId)),viewerTier,historicalPresenceByYear,null);
      for(const id of ids)current2026.set(id,{status:'error'});
      refresh();
      if([1,2].includes(viewerTier))for(const card of $('results').querySelectorAll('.school-card'))
        if(ids.includes(card.dataset.schoolId)){
          renderOfficial2026(card,null,'UNAVAILABLE',list.find(s=>String(s.school_id)===card.dataset.schoolId));
          paintRemoteSchoolDesignation(card,undefined,true);
          if(includeSeptember&&honorCurrent())paintSeptemberParticipation(card,null);
        }
    });
  }
  function yearlyPercentileHistory(school,tier){
    const section=make('section','beagu-yearly-percentiles');
    section.append(make('h3','school-history-heading','연도별 배구지수 백분위'));
    const historical=asPublicPercentiles(school),current=current2026.get(String(school.school_id));
    const valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100;
    const values=[1,2].includes(tier)?[...historical,tier>=1&&valid(current?.value)?current.value:null]:historical.slice(0,3);
    const years=[1,2].includes(tier)?YEARS:[2023,2024,2025];
    const grid=make('div','percentile-grid');
    for(const year of years){
      const cell=make('div','percentile-cell');cell.dataset.year=String(year);
      const value=values[year-2023];
      const label=valid(value)?value.toFixed(1)+'%':year===2026?
        (tier<1?'Lv.1 전용':BeaguSchoolSearchCard.currentLabel(current?.status||'loading',school.school_id)):publicLoadError?'조회 실패':historicalPresenceByYear[String(year)]?.has(String(school.school_id))?'조사 기록 있음':'자료 없음';
      cell.append(make('span','',year+'년'),make('strong','',label));grid.append(cell);
    }
    section.append(grid);
    if(typeof percentileChart==='function'){
      const chart=make('div','percentile-graph');
      // Generated only from validated numeric values and fixed year labels.
      chart.style.cssText='width:100%;max-width:440px;margin:0 auto';
      chart.innerHTML=percentileChart(values,{blank2026:!valid(values[3])});
      section.append(chart);
    }
    section.append(make('p','beagu-school-basic-note','연도마다 조사 문항과 비교 기준이 다르므로 백분위를 직접적인 추세로 해석하지 않습니다.'));
    return section;
  }
  function showDetails(host,rows,school,modes=[],selections=[],results2026=[],viewerTier=1,initialResponse=null) {
    if(![1,2].includes(viewerTier)){host.replaceChildren(make('p','beagu-detail-feedback','Lv.1 인증 후 상세조회할 수 있습니다.'));return;}
    const facilities=make('section','beagu-facilities');
    window.BeaguSchoolFacilities?.render(facilities,modes,results2026,viewerTier,selections);
    if(!window.BeaguSchoolFacilities)facilities.hidden=true;
    host.replaceChildren(facilities,yearlyPercentileHistory(school,viewerTier));
    const historySection=host.querySelector('.beagu-yearly-percentiles');
    const allowedYears=[1,2].includes(viewerTier)?YEARS:[];
    const section=make('section','detail beagu-history-detail');
    let vals=asPublicPercentiles(school);
    const prefix='beagu-history-'+String(school.school_id);
    historySection.id=prefix+'-history';historySection.tabIndex=-1;
    section.id=prefix+'-survey';section.tabIndex=-1;
    const jumps=make('nav','beagu-detail-jumps beagu-inline-detail-jumps');jumps.setAttribute('aria-label','학교 상세정보 바로가기');
    const basics=host.closest('.school-card')?.querySelector('.official-school-basics-2026,.glory-facts');
    if(basics){basics.id=prefix+'-basics';basics.tabIndex=-1;}
    for(const [label,target] of [['기본정보',basics],['역대자료',historySection],['조사 결과',section]]){if(!target)continue;const link=make('a','',label);link.href='#'+target.id;link.addEventListener('click',event=>{event.preventDefault();target.scrollIntoView({block:'start',behavior:'auto'});target.focus({preventScroll:true});});jumps.append(link);}
    host.prepend(jumps);
    section.append(make('h3','school-history-heading','연도별 상세자료'));
    const tabs=make('div','year-tabs');
    tabs.setAttribute('role','tablist');
    tabs.setAttribute('aria-label','조사 연도 선택');
    const content=make('div','school-year-details');
    content.id=prefix+'-panel';
    content.setAttribute('role','tabpanel');
    content.tabIndex=0;
    let currentYear=null;
    let latest2026Status=initialResponse?.latestStatus==='UNAVAILABLE'?'error':'ready';
    let historyStatus=initialResponse?.scope==='latest'?'idle':initialResponse?.historyStatus==='UNAVAILABLE'?'error':initialResponse?.historyStatus==='PARTIAL'?'partial':'ready';
    let historyErrors=initialResponse?.historyErrors||{},historyRead=null;
    const detailSerial=serial,detailGeneration=authGeneration,detailToken=session;
    const detailCurrent=()=>detailSerial===serial&&detailGeneration===authGeneration&&detailToken===session&&detailToken===storedToken()&&host.isConnected&&section.isConnected&&!host.hidden;
    function loadHistory(){
      if(historyRead)return historyRead;
      historyStatus='loading';
      historyRead=api('school',{schoolId:school.school_id,scope:'history'},detailSerial).then(fresh=>{
        if(!detailCurrent())return;
        if(fresh.historyStatus==='UNAVAILABLE'||!Array.isArray(fresh.rows)||!Array.isArray(fresh.schoolQuestionModes))throw Error('HISTORY_UNAVAILABLE');
        rows=fresh.rows;modes=fresh.schoolQuestionModes;
        selections=Array.isArray(fresh.schoolQuestionSelections)?fresh.schoolQuestionSelections:[];
        historyErrors=fresh.historyErrors||{};historyStatus=fresh.historyStatus==='PARTIAL'?'partial':'ready';
        window.BeaguSchoolFacilities?.render(facilities,modes,results2026,viewerTier,selections);
      }).catch(error=>{
        if(!detailCurrent()||error.stale)return;
        if(error.unauthorized){loggedOut('인증이 만료되었습니다. 다시 로그인해주세요.');return;}
        historyStatus='error';
      }).finally(()=>{historyRead=null;});
      return historyRead;
    }
    const readyByYear=new Map();
    function markSelectedYear(year){
      const card=host.closest('.school-card');
      card?.querySelectorAll('.percentile-cell').forEach(cell=>
        cell.classList.toggle('is-current-year',Number(cell.dataset.year)===year));
    }
    let yearChosen=false;
    function choose(year,userChoice=false){
      if(!allowedYears.includes(year))return;
      if(userChoice)yearChosen=true;
      currentYear=year;
      for(const button of tabs.children){
        const selected=Number(button.dataset.year)===year;
        button.setAttribute('aria-selected',String(selected));
        button.tabIndex=selected?0:-1;
        if(selected)content.setAttribute('aria-labelledby',button.id);
      }
      markSelectedYear(year);
      const draw=(data,status)=>{
        content.removeAttribute('aria-busy');
        renderYear(content,year,rows,viewerTier===1&&year!==2025?null:vals[year-2023]??null,
          school.school_id,modes,school,data,status,selections,results2026,viewerTier,historyErrors);
        window.BeaguSchoolFacilities?.fold(content,year);
        if(year!==2026&&['partial','error'].includes(historyStatus)){
          const note=make('p','beagu-detail-feedback is-error',historyStatus==='error'?'과거 연도 자료 조회 실패 · 2026년 결과는 유지됩니다.':'일부 과거 비교자료 조회 실패 · 확인된 학교 자료는 유지됩니다.');
          const retry=make('button','year-2026-button','과거 자료 다시 조회');retry.type='button';
          retry.addEventListener('click',()=>{retry.disabled=true;void loadHistory().then(()=>{if(detailCurrent()&&currentYear===year)choose(year);});});
          note.append(retry);content.prepend(note);
        }
      };
      if(year===2026){draw(null,latest2026Status);return;}
      if(historyStatus==='idle'||historyStatus==='loading'){
        content.setAttribute('aria-busy','true');content.replaceChildren(make('p','beagu-detail-feedback','선택한 연도 결과를 불러오는 중…'));
        void loadHistory().then(()=>{if(detailCurrent()&&currentYear===year)choose(yearChosen?year:preferredYear());});return;
      }
      if(readyByYear.has(year)){draw(readyByYear.get(year),'ready');return;}
      const region=String(school.sido_standard||school.sido||'');
      content.setAttribute('aria-busy','true');
      const busy=make('p','beagu-detail-feedback','선택한 연도 결과를 불러오는 중…');
      busy.setAttribute('role','status');
      content.replaceChildren(busy);
      loadGeographyComparisons(year,region).then(result=>{
        if(currentYear!==year||!content.isConnected||host.hidden||!session)return;
        readyByYear.set(year,result);
        draw(result,'ready');
      }).catch(error=>{
        if(error.unauthorized){loggedOut('인증이 만료되었습니다. 다시 로그인해주세요.');return;}
        if(currentYear===year&&content.isConnected&&!host.hidden)draw(null,'error');
      });
    }
    for(const [index,year] of allowedYears.entries()){
      const button=make('button','',year===2026&&Number(viewerTier)>=1?'2026년 · 최신':year+'년');
      button.id=prefix+'-tab-'+year;
      button.type='button';
      button.dataset.year=String(year);
      button.setAttribute('role','tab');
      button.setAttribute('aria-controls',content.id);
      button.setAttribute('aria-selected','false');
      button.tabIndex=-1;
      button.addEventListener('click',()=>choose(year,true));
      button.addEventListener('keydown',event=>{
        let next=null;
        if(event.key==='ArrowRight')next=allowedYears[(index+1)%allowedYears.length];
        else if(event.key==='ArrowLeft')next=allowedYears[(index+allowedYears.length-1)%allowedYears.length];
        else if(event.key==='Home')next=allowedYears[0];
        else if(event.key==='End')next=allowedYears[allowedYears.length-1];
        if(next===null)return;
        event.preventDefault();
        choose(next,true);
        Array.from(tabs.children).find(b=>Number(b.dataset.year)===next)?.focus();
      });
      tabs.append(button);
    }
    section.append(tabs,content);
    host.append(section);
    void loaded.then(()=>{
      if(!detailCurrent())return;
      vals=asPublicPercentiles(school);
      const refreshed=yearlyPercentileHistory(school,viewerTier);
      // Section links retain this exact target; only replace its graph contents.
      historySection.replaceChildren(...refreshed.childNodes);
      if(currentYear!==null)markSelectedYear(currentYear);
      if(currentYear!==2026&&currentYear!==null)choose(currentYear);
    });
    approved2026Views.set(host,(fresh,failed)=>{
      if(failed){
        rows=(Array.isArray(rows)?rows:[]).filter(row=>Number(row.year)!==2026);
        results2026=[];
        latest2026Status='error';
      }else{
        // Latest-only responses deliberately omit history. Refreshing 2026 must
        // retain already verified historical tabs and facilities.
        if(fresh?.scope!=='latest'){
          if(Array.isArray(fresh?.rows))rows=fresh.rows;
          if(Array.isArray(fresh?.schoolQuestionModes))modes=fresh.schoolQuestionModes;
          if(Array.isArray(fresh?.schoolQuestionSelections))selections=fresh.schoolQuestionSelections;
        }
        results2026=Array.isArray(fresh?.schoolQuestionResults2026)?fresh.schoolQuestionResults2026:[];
        viewerTier=Number(fresh?.level)||viewerTier;
        latest2026Status='ready';
      }
      window.BeaguSchoolFacilities?.render(facilities,modes,results2026,failed?viewerTier:Number(fresh?.level),selections);
      if(currentYear===2026)choose(2026);
    });
    // A school can have approved historical question distributions even when
    // it has no separately released summary metrics or percentile.
    // Select its most recent available survey year instead of a blank 2025 tab.
    function preferredYear(){
      const reviewedYears=new Set((Array.isArray(modes)?modes:[])
        .filter(item=>[2023,2024,2025].includes(Number(item?.year))&&/^Q\d{2}$/.test(String(item?.questionId||''))&&
          typeof item?.modeOption==='string'&&item.modeOption.length>0)
        .map(item=>Number(item.year)));
      if(latest2026Status!=='error'&&(results2026.length||current2026.get(String(school.school_id))?.status==='published'))reviewedYears.add(2026);
      const firstAvailable=[2026,2025,2024,2023].find(year=>
        reviewedYears.has(year)||(year<2026&&historicalPresenceByYear[String(year)]?.has(String(school.school_id)))||
        (year<2026&&valid2026(vals[year-2023]))||
        (Array.isArray(rows)?rows:[]).some(row=>
          Number(row.year)===year&&year<2026&&Number(row.access_level)<=viewerTier&&
          (Array.isArray(row.summary?.metrics)?row.summary.metrics:[]).length>0));
      return firstAvailable??2025;
    }
    // Preserve explicit navigation and later user choices when public/history reads finish.
    const requestedYear=Number(new URLSearchParams(location.search).get('year'));
    choose(allowedYears.includes(requestedYear)?requestedYear:preferredYear(),allowedYears.includes(requestedYear));
    void historicalPresenceReady.then(()=>{if(detailCurrent()&&!yearChosen){const next=preferredYear();if(next!==currentYear)choose(next);}});
  }

  async function readSchoolDetail(schoolId,requestId,current){
    try{return await api('school',{schoolId,scope:'latest'},requestId);}
    catch(error){
      // History has its own signed authorization. Never recover an auth denial,
      // a superseded search or a collapsed panel with a different data scope.
      if(error.stale||error.unauthorized||error.status===401||error.status===403||!current())throw error;
      const history=await api('school',{schoolId,scope:'history'},requestId);
      if(!current()){const stale=Error('STALE_DETAIL');stale.stale=true;throw stale;}
      if(history.historyStatus==='UNAVAILABLE'||!Array.isArray(history.rows)||!Array.isArray(history.schoolQuestionModes))throw Error('HISTORY_UNAVAILABLE');
      return {...history,schoolQuestionResults2026:[],latestStatus:'UNAVAILABLE'};
    }
  }

  function render(list, total, sortValue='school_name_asc', inlineArcade=false, deferAuxiliary=false) {
    if(rankPaintSerial!==serial){current2026=new Map();rankPaintSerial=serial;}
    // Only a fresh signed ranking response seeds the first paint. A later
    // repaint must never resurrect values removed by a live recheck.
    if([1,2].includes(viewerTier)&&sortValue.startsWith('beagu_percentile_2026_')){
      for(const school of list){const id=String(school.school_id);if(!current2026.has(id))current2026.set(id,rank2026State(school.beagu_percentile_2026,viewerTier));}
    }
    visiblePageSchools=Array.isArray(list)?list:[];
    const host = $('results'); host.dataset.searchMode=mode; host.replaceChildren();
    const pages = Math.ceil(total / LIMIT);
    $('resultCount').textContent = `검색 결과 ${total.toLocaleString()}개${pages > 1 ? ` · ${page * LIMIT + 1}~${page * LIMIT + list.length}번째` : ''}`;
    if(mode==='region'&&sortValue.startsWith('beagu_percentile_mean_')){
      $('resultCount').append(make('div','beagu-mean-sort-note','2023~2025년 평균으로 정렬합니다. 카드의 역대 평균에는 2026년 백분위도 반영합니다.'));
    }
    $('pager').hidden = pages <= 1;
    $('pageInfo').textContent = `${page + 1} / ${pages || 1} 페이지`;
    $('prevPage').disabled = page === 0;
    $('nextPage').disabled = page + 1 >= pages;
    $('prevPage').setAttribute('aria-label',page===0?'이전 페이지 없음':`이전 페이지 · ${page} / ${pages} 페이지로 이동`);
    $('nextPage').setAttribute('aria-label',page+1>=pages?'다음 페이지 없음':`다음 페이지 · ${page+2} / ${pages} 페이지로 이동`);
    // Report the settled page (after any last-page clamp) to the home
    // parent so its return state matches what is on screen. Only a
    // pager click asks the parent to scroll; the initial restore and
    // detail repaints must not move the page. Standalone, scroll the
    // results top into view for the same reason.
    if(homeEmbed)parent.postMessage({type:'beagu-home-search-page',page,scroll:pagerScrollPending},location.origin);
    else if(pagerScrollPending)$('resultCount').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    pagerScrollPending=false;
    if (!list.length) { if(window.BeaguRegionExplore)window.BeaguRegionExplore.empty(host,mode,()=>{$('officeSelect').value='';void search(true);});else host.append(make('div','empty','검색 결과가 없습니다.')); return; }
    for (const school of list) {
      const {card,open:button,detail,experience}=BeaguSchoolSearchCard.createCard(school,{
        level:viewerTier,
        directDetail:!inlineArcade,
        percentile:percentilePanel(school),
        sortBy:mode==='region'&&sortValue.startsWith('housing_price_won_')?'school_name_asc':sortValue
      });
      sync2026SortPrimary(card,current2026.get(String(school.school_id)),viewerTier);
      if([1,2].includes(viewerTier))renderOfficial2026(card,null,'LOADING',school);
      let housing=null;
      if(mode!=='region'&&viewerTier>=2){
      housing=make('section','beagu-housing-preview');
      housing.append(make('strong','beagu-housing-label','공동주택 평균 공시가격'));
      const amount=make('div','beagu-housing-amount');
      amount.textContent=BeaguSchoolSearchCard.formatHousingPrice(school.housing_price_won);
      housing.append(amount,make('p','beagu-housing-note',
        '해당 학교가 위치한 행정동의 공동주택 평균 공시가격입니다. 학교 자체나 개별 주택의 가격이 아닙니다.'));
      // Existing level-specific housing information belongs in detailed view.
      }
      const trigger=button;
      if(!trigger)throw Error('SCHOOL_LINK_MISSING');
      if(!inlineArcade){
        if(homeEmbed)trigger.target='_top';
        trigger.addEventListener('click',event=>{
          window.BeaguSearchTelemetry?.selected(String(school.school_id),1,'search-lv1',BeaguSchoolSearchCard.activationEvent(trigger,event));
        });
      }else{
      if(!detail)throw Error('LV1_HISTORY_PANEL_MISSING');
      let detailRead=0;
      async function toggleHistory(event){
        const read=++detailRead;
        const opening=detail.hidden;
        detail.hidden=!opening;
        trigger.setAttribute('aria-expanded',String(opening));
        // Keep the school name visible; aria-expanded communicates the detail state.
        trigger.setAttribute('aria-label',String(school.school_name||'학교')+' 역대 조사결과 '+(opening?'접기':'펼치기'));
        if(!opening){
          delete detail.dataset.loaded;delete detail.dataset.loading;detail.removeAttribute('aria-busy');approved2026Views.delete(detail);detail.replaceChildren();
          return;
        }
        if(detail.dataset.loading==='1')return;
        // Reopening a previously rendered protected panel always rechecks the
        // currently registered edition, rather than showing a closed snapshot.
        if(detail.dataset.loaded){delete detail.dataset.loaded;approved2026Views.delete(detail);}
        const action=window.BeaguSearchTelemetry?.selected(String(school.school_id),1,'search-lv1',BeaguSchoolSearchCard.activationEvent(trigger,event));
        detail.dataset.loading='1';
        detail.setAttribute('aria-busy','true');
        detail.replaceChildren(make('p','beagu-detail-feedback','상세 결과를 불러오는 중…'));
        const detailTask=window.BeaguLoading?.start('역대 조사결과를 불러오는 중…');
        const generation=authGeneration,requestId=serial,requestToken=session,requestTier=viewerTier;
        const current=()=>read===detailRead&&generation===authGeneration&&requestId===serial&&requestTier===viewerTier&&requestToken===session&&requestToken===storedToken()&&detail.isConnected&&!detail.hidden;
        try{
          const data=await readSchoolDetail(school.school_id,requestId,current);
          // The signed-session API enforces access rights and release status.
          if(!current())return;
          if(data.latestStatus==='UNAVAILABLE'){
            current2026.set(String(school.school_id),{status:'error'});
            card.querySelector('.percentile-panel')?.replaceWith(percentilePanel(school));
            sync2026SortPrimary(card,current2026.get(String(school.school_id)),viewerTier);
          }
          showDetails(detail,data.rows,school,data.schoolQuestionModes,data.schoolQuestionSelections,data.schoolQuestionResults2026,Number(data.level),data);
          if(housing)detail.prepend(housing);
          const schoolTools=make('a','beagu-school-ai-link','Lv.'+(Number(data.level)===2?2:1)+' 학교정보 제공 · AI 질문');
          schoolTools.href='school-report.html?school_id='+encodeURIComponent(String(school.school_id));
          schoolTools.classList.add('beagu-detail-ai-link');
          detail.prepend(schoolTools);
          const reportFooter=make('div','school-report-footer');reportFooter.append(BeaguSchoolSearchCard.createReportFlag(school));detail.append(reportFooter);
          detail.dataset.loaded='1';
          if(action)window.BeaguSearchTelemetry?.detailViewed(String(school.school_id),1,'search-lv1',action);
        }catch(error){
          if(error.stale||!current())return;
          if(error.unauthorized){loggedOut('인증이 만료되었습니다. 다시 입력하세요.');return;}
          detail.replaceChildren(make('p','beagu-detail-feedback is-error','불러오지 못했습니다. 접었다가 다시 펼치면 재시도합니다.'));
        }finally{
          if(read===detailRead){delete detail.dataset.loading;detail.removeAttribute('aria-busy');}
          window.BeaguLoading?.finish(detailTask);
        }
      }
      trigger.addEventListener('click',toggleHistory);
      }
      const recorded=['2023','2024','2025'].filter(y=>
        historicalPresenceByYear[y]?.has(String(school.school_id)));
      BeaguSchoolSearchCard.updateRecordedYears(card,recorded);
      window.BeaguHonorUI?.historicalCard(card,historicalPresenceByYear);
      host.append(card);
    }
    updateRank2026Notice(list);
    if(!deferAuxiliary)refreshCardAuxiliary(list,serial);
  }
  function refreshCardAuxiliary(list,requestId){
    if(requestId!==serial||!session)return;
    const host=$('results');
    void loadPagePercentiles(list,requestId,true);
    if(window.BeaguSchoolMBTI)void BeaguSchoolMBTI.decorateCards(host,session);
    void window.BeaguSchoolLikes?.refreshCards(host);
    void window.BeaguSchoolViewCounts?.refreshCards(host);
    void window.BeaguSchoolGamePoints?.refreshCards(host);
  }
  function refreshCardPublicData(list,requestId){
    if(requestId!==serial||!session||session!==storedToken())return;
    const schools=new Map(list.map(s=>[String(s.school_id),s]));
    for(const card of $('results').querySelectorAll('.school-card')){
      const id=card.dataset.schoolId,school=schools.get(id);
      if(!school||Number(card.dataset.accessLevel)!==viewerTier)continue;
      // Keep the existing card and its signed decorations. The current map
      // already reflects the latest batch, including withdrawal or failure.
      card.querySelector('.percentile-panel')?.replaceWith(percentilePanel(school));
      sync2026SortPrimary(card,current2026.get(id),viewerTier);
      const history=card.querySelector('.beagu-yearly-percentiles');
      if(history){
        const next=yearlyPercentileHistory(school,viewerTier);
        const selected=card.querySelector('.year-tabs button[aria-selected="true"]')?.dataset.year;
        if(selected)for(const cell of next.querySelectorAll('.percentile-cell'))
          cell.classList.toggle('is-current-year',cell.dataset.year===selected);
        history.replaceChildren(...next.childNodes);
      }
      BeaguSchoolSearchCard.updateRecordedYears(card,['2023','2024','2025'].filter(y=>historicalPresenceByYear[y]?.has(id)));
      window.BeaguHonorUI?.historicalCard(card,historicalPresenceByYear);
      renderOfficial2026(card,null,'OK',school,true);
    }
  }
  // R5: only public directory/point inputs are reused; protected rank
  // responses always come from a fresh signed request.
  let localRankInputs=null,localRankPoints=null,localRankPending=null;
  const LOCAL_RANK_TTL=30000;
  function checkedRankPage(result,requestedPage){
    if(!result||!Array.isArray(result.schools)||!Number.isSafeInteger(result.total)||result.total<0||result.total>10000)throw Error('INVALID_RANK_PAGE');
    const expected=Math.max(0,Math.min(LIMIT,result.total-requestedPage*LIMIT));
    if(result.schools.length!==expected)throw Error('INCOMPLETE_RANK_PAGE');
    const ids=new Set();
    for(const row of result.schools){const id=String(row?.school_id||'');if(!/^[A-Z0-9]{7}$/.test(id)||ids.has(id))throw Error('INVALID_RANK_PAGE');ids.add(id);}
    return result;
  }
  async function localPublicRank(q,region,office,sort,direction,request,requestedPage){
    const token=session,generation=authGeneration,tier=viewerTier;
    const current=()=>request===serial&&generation===authGeneration&&token===session&&token===storedToken()&&tier===viewerTier;
    const ensureCurrent=()=>{if(!current()){const e=Error('STALE_SEARCH');e.stale=true;throw e;}};
    const checked=await api('verify');
    ensureCurrent();
    if(![1,2].includes(Number(checked.level))||Number(checked.level)<level){const e=Error('AUTH_REQUIRED');e.unauthorized=true;throw e;}
    if(Number(checked.level)!==tier){const e=Error('LEVEL_CHANGED');e.stale=true;throw e;}
    if(sort!=='game_points'){
      await basicsReady;
      if(!officialBasicsAvailable)await loadOfficialBasics();
      ensureCurrent();
      if(!officialBasicsAvailable)throw Error('OFFICIAL_BASICS_UNAVAILABLE');
    }
    const scope=JSON.stringify([generation,tier,q,region,office]);
    const reusable=entry=>entry&&entry.scope===scope&&Date.now()-entry.at<LOCAL_RANK_TTL;
    let rows,total;
    if(reusable(localRankInputs)){({rows,total}=localRankInputs);}
    else{
      let pending=localRankPending;
      if(!pending||pending.scope!==scope||pending.token!==token){
        pending={scope,token,promise:null};
        const entry=pending;
        const ensureScope=()=>{
          if(localRankPending!==entry||generation!==authGeneration||token!==session||token!==storedToken()||tier!==viewerTier){const e=Error('STALE_DIRECTORY');e.stale=true;throw e;}
        };
        localRankPending=entry;
        entry.promise=Promise.resolve().then(async()=>{
      const rows=[];const seen=new Set(),size=500;let total=null;
      for(let from=0;from===0||from<total;from+=size){
        ensureScope();
        let query=supabaseClient.from('schools').select('school_id,school_name,sido,sido_standard,support_office,address,establishment,status',{count:'exact'}).eq('status','운영');
        if(q)query=query.ilike('school_name','%'+q.replace(/[%_\\]/g,'')+'%');
        if(region)query=query.eq('sido_standard',region);
        if(office)query=query.eq('support_office',office);
        const result=await query.order('school_id',{ascending:true}).range(from,from+size-1);
        ensureScope();
        if(result.error)throw result.error;
        if(!Array.isArray(result.data)||!Number.isSafeInteger(result.count)||result.count<0||result.count>10000||(total!==null&&result.count!==total))throw Error('DIRECTORY_CHANGED');
        total=result.count;
        if(result.data.length!==Math.min(size,Math.max(0,total-from)))throw Error('INCOMPLETE_DIRECTORY');
        for(const school of result.data){const id=String(school.school_id);if(!/^[A-Z0-9]{7}$/.test(id)||seen.has(id))throw Error('DIRECTORY_CHANGED');seen.add(id);rows.push(school);}
      }
      if(rows.length!==total)throw Error('INCOMPLETE_DIRECTORY');

          ensureScope();
          const result={scope,at:Date.now(),rows,total};
          localRankInputs=result;localRankPoints=null;return result;
        });
        const clear=()=>{if(localRankPending===entry)localRankPending=null;};
        void entry.promise.then(clear,clear);
      }
      ({rows,total}=await pending.promise);
      ensureCurrent();
    }
    let ordered;
    if(sort==='game_points'){
      if(!reusable(localRankPoints)){
        const totals=await window.BeaguSchoolGamePoints.readTotals(rows.map(s=>s.school_id));ensureCurrent();
        localRankPoints={scope,at:Date.now(),totals};
      }
      ordered=window.BeaguSchoolGamePoints.rank(rows,localRankPoints.totals,direction);
    }else ordered=window.BeaguPublicSchoolBasics2026.rank(rows,sort,direction,officialBasicsIndex,publicIndex);
    ensureCurrent();
    return {schools:ordered.slice(requestedPage*LIMIT,(requestedPage+1)*LIMIT),total};
  }
  // R3: share an entire in-progress search, not only the signed fetch.
  // A completed protected result is never reused; a fresh search rechecks release state.
  let activeSearch=null;
  function search(reset,explicitEnter=false,retryPublicHistory=true){
    if (reset||!Number.isSafeInteger(page)||page<0||page>500){page=0;pagerScrollPending=false;}
    const searchKey=JSON.stringify([authGeneration,viewerTier,mode,page,
      mode==='school'?$('searchInput').value.trim():$('regionSelect').value,
      mode==='region'?$('officeSelect').value:'',
      mode==='region'?$('regionSort').value:'',
      mode==='region'?sortDirection:'asc']);
    if(activeSearch&&activeSearch.key===searchKey&&activeSearch.token===session&&
       activeSearch.request===serial&&session===storedToken()){
      activeSearch.explicitEnter ||= explicitEnter;
      activeSearch.retryPublicHistory ||= retryPublicHistory;
      return activeSearch.promise;
    }
    const entry={key:searchKey,token:session,request:null,explicitEnter,retryPublicHistory,promise:null};
    activeSearch=entry;
    entry.promise=searchFresh(false,entry);
    entry.request=serial;
    const clear=()=>{if(activeSearch===entry)activeSearch=null;};
    void entry.promise.then(clear,clear);
    return entry.promise;
  }
  async function searchFresh(reset,entry) {
    if (reset||!Number.isSafeInteger(page)||page<0||page>500)page=0;
    if(!session || $('searchPanel').hidden)return;
    const q = mode === 'school' ? $('searchInput').value.trim() : '';
    const region = mode === 'region' ? $('regionSelect').value : '';
    const selectedOffice = mode === 'region' ? $('officeSelect').value : '';
    const office=selectedOffice==='__retry_offices__'?'':selectedOffice;
    const request = ++serial;
    window.BeaguRegionExplore?.sync();
    if ((mode === 'school' && !q) || (mode === 'region' && !region)) {
      visiblePageSchools=[];
      $('results').replaceChildren(); $('resultCount').textContent = ''; $('pager').hidden = true; return;
    }
    $('resultCount').textContent = '검색 중...';$('pager').hidden=true;visiblePageSchools=[];current2026.clear();window.BeaguRegionExplore?.loading($('results'));
    const searchTask=window.BeaguLoading?.start('학교 검색 결과를 불러오는 중…');
    const perfStarted=performance.now();let perfSucceeded=false;
    try {
      const sortValue=mode==='region'&&SORTS.has($('regionSort').value)&&sortAllowed($('regionSort').value,viewerTier)?`${$('regionSort').value}_${sortDirection}`:'school_name_asc';
      const sort=sortValue.replace(/_(?:asc|desc)$/,'');
      const direction=sortValue.endsWith('_desc')?'desc':'asc';
      const requestToken=session,requestGeneration=authGeneration,requestTier=viewerTier;
      const stillCurrent=()=>request===serial&&requestToken===session&&requestToken===storedToken()&&requestGeneration===authGeneration&&requestTier===viewerTier;
      const local=sort==='game_points'||['student_count','junior_teacher_ratio','male_teacher_ratio'].includes(sort);
      const readPage=async requestedPage=>checkedRankPage(local?await localPublicRank(q,region,office,sort,direction,request,requestedPage):await api('ranked_schools',{searchText:q,region,office,sort,direction,page:requestedPage},request),requestedPage);
      let requestedPage=page,response=await readPage(requestedPage);
      if(!stillCurrent())return;
      const lastPage=Math.max(0,Math.ceil(response.total/LIMIT)-1);
      if(requestedPage>lastPage){requestedPage=lastPage;response=await readPage(requestedPage);if(!stillCurrent())return;}
      if(requestedPage>Math.max(0,Math.ceil(response.total/LIMIT)-1))throw Error('DIRECTORY_CHANGED');
      page=requestedPage;
      const data=response.schools,count=response.total;
      if(!stillCurrent())return;
      if(entry.explicitEnter&&q&&count===1&&data.length===1)
        window.BeaguSearchTelemetry?.searchConfirmed(String(data[0].school_id),1,'search-lv1');
      const historyReady=entry.retryPublicHistory?loadHistoricalPresence():historicalPresenceReady;
      // Do not wait for 750KB public snapshot before drawing the selected schools.
      // Start signed and auxiliary reads once, immediately after first paint.
      // Public history and official files hydrate the existing cards later.
      render(data,count,sortValue,false,true);
      perfSucceeded=true;
      refreshCardAuxiliary(data,request);
      void (async()=>{
        await Promise.all([loaded,historyReady,basicsReady]);
        if(!stillCurrent())return;
        if(!publicStaticAvailable){
          try{await recoverPublicIndex(data)}
          catch(e){publicLoadError=true;console.warn('Lv.1 백분위 DB 재조회 실패',e)}
        }
        if(!stillCurrent())return;
        refreshCardPublicData(data,request);
      })().catch(error=>{
        console.warn('레벨1 공개 보조자료 표시 실패',error);
      });
    } catch (error) {
      pagerScrollPending=false;
      if (request !== serial || error.stale) return;
      if(error.unauthorized){loggedOut('인증이 만료되었습니다. 회원번호로 다시 로그인해주세요.');return;}
      console.error(error);
      $('resultCount').textContent = error.status===429?'조회 요청이 많습니다. 잠시 후 다시 검색해 주세요.':'';
      $('pager').hidden=true;if(window.BeaguRegionExplore)window.BeaguRegionExplore.error($('results'),()=>void search(false));else $('results').replaceChildren(make('div', 'empty', '검색에 실패했습니다.'));
    } finally {
      if(request===serial)
        window.BeaguPerf?.record('school_search',performance.now()-perfStarted,perfSucceeded);
      window.BeaguLoading?.finish(searchTask);
    }
  }
  // Poll only the registered edition through the signed API.
  // Registration and withdrawal checks remain authoritative.
  // Never poll private Google Sheets or expose school-specific response counts.
  async function refreshApproved2026OnScreen(){
    if(![1,2].includes(viewerTier)||refreshingReleased2026||!session||$('searchPanel').hidden||
       document.visibilityState!=='visible'||!visiblePageSchools.length)return;
    refreshingReleased2026=true;
    const requestId=serial;
    try{
      // A single signed batch request refreshes 2026 cards on the current page.
      await loadPagePercentiles(visiblePageSchools,requestId);
      if(serial!==requestId||!session||document.hidden)return;
      const details=[...$('results').querySelectorAll('.school-card')].filter(card=>{
        const detail=card.querySelector('.school-detail');
        return [1,2].includes(viewerTier)&&detail&&!detail.hidden&&detail.dataset.loaded==='1'&&
          detail.querySelector('.year-tabs button[data-year="2026"][aria-selected="true"]')&&
          detail.querySelector('.school-year-details');
      });
      // Refresh only actively expanded 2026 panels; never overwrite other-year tabs.
      // Background work must not enqueue every open detail at once. Keep room
      // for an interactive search or detail read while still rechecking all panels.
      let detailIndex=0;
      const refreshDetail=async card=>{
        const id=String(card.dataset.schoolId||'');
        if(!/^[A-Z0-9]{7}$/.test(id))return;
        try{
          const fresh=await api('school',{schoolId:id,scope:'latest'},requestId);
          if(serial!==requestId||!card.isConnected||!session)return;
          const detail=card.querySelector('.school-detail');
          const tab=detail?.querySelector('.year-tabs button[data-year="2026"][aria-selected="true"]');
          const content=detail?.querySelector('.school-year-details');
          if(!detail||detail.hidden||!tab||!content)return;
          const sync=approved2026Views.get(detail);
          if(sync)sync(fresh,false);
          else renderYear(content,2026,fresh.rows,null,id,fresh.schoolQuestionModes,null,null,
            'ready',fresh.schoolQuestionSelections,fresh.schoolQuestionResults2026,Number(fresh.level));
        }catch(error){
          if(error.stale)return;
          if(error.unauthorized){loggedOut('인증이 만료되었습니다. 다시 로그인해주세요.');return;}
          if(serial!==requestId||!card.isConnected||!session)return;
          // A network failure may coincide with a withdrawn school release.
          // Clear the in-memory 2026 snapshot, including tab-switch reuse.
          const detail=card.querySelector('.school-detail');
          approved2026Views.get(detail)?.(null,true);
          console.warn('2026 승인 상태 재확인 실패 · 과거 승인값 숨김',error);
        }
      };
      const refreshNext=async()=>{
        while(detailIndex<details.length){
          if(serial!==requestId||!session||document.hidden)return;
          const card=details[detailIndex++];
          if(!card.isConnected||card.querySelector('.school-detail')?.hidden||!card.querySelector('.year-tabs button[data-year="2026"][aria-selected="true"]'))continue;
          await refreshDetail(card);
        }
      };
      await Promise.all(Array.from({length:Math.min(2,details.length)},()=>refreshNext()));
      if(serial===requestId&&session&&window.BeaguSchoolMBTI){
        window.BeaguSchoolMBTI.invalidateCache?.();
        await window.BeaguSchoolMBTI.decorateCards($('results'),session);
      }
    }finally{refreshingReleased2026=false;}
  }
  // Google Forms responses are privately ingested independently. This timer
  // only refreshes the registered edition on a visible authenticated page.
  window.addEventListener('pageshow',event=>{if(event.persisted)void refreshApproved2026OnScreen();});
  window.setInterval(()=>{void refreshApproved2026OnScreen()},60000);
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible')void refreshApproved2026OnScreen();
  });
  async function restoreSession() {
    if (!session) { loggedOut(); return; }
    const generation=authGeneration, verifyingToken=session;
    try {
      const state = await api('verify');
      if(generation!==authGeneration||session!==verifyingToken)return;
      if ([1,2].includes(Number(state.level)) && Number(state.level) >= level) {viewerTier=Number(state.level);loggedIn(false,!!authRecoveryToken);}
      else loggedOut('현재 코드가 이 등급에 미달합니다.',localStorage.getItem(key)===verifyingToken);
    } catch (error) { if(generation===authGeneration&&session===verifyingToken){if(error.unauthorized===true){try{if(localStorage.getItem(memberKey)===verifyingToken)localStorage.removeItem(memberKey);}catch(_){}}loggedOut(error.unauthorized?'인증을 다시 진행해주세요.':'서버 연결을 확인해 주세요. 기존 인증정보는 유지됩니다.',error.unauthorized===true);} }
  }
  void restoreSession();
})();
