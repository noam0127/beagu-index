/* Search presentation only; existing request serial and permission checks are authoritative. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
// 2026-12-09 KST: official slogans when explicitly published; otherwise current education vision.
const OFFICE_MOTTOS=Object.freeze({
  "서울": [
    "서울특별시교육청",
    "모두를 위한 기본교육 행복한 협력교육",
    "교육비전",
    "https://www.kgea.kr/page/gov/sub1_5.php"
  ],
  "부산": [
    "부산광역시교육청",
    "다함께 미래로! 앞서가는 부산교육",
    "교육비전",
    "https://www.pen.go.kr/dep03/na/ntt/selectNttInfo.do?mi=31148&nttSn=1183953"
  ],
  "대구": [
    "대구광역시교육청",
    "미래를 배운다 함께 성장한다",
    "교육비전",
    "https://www.dge.go.kr/manifesto/cm/cntnts/cntntsView.do?cntntsId=3247&mi=6790"
  ],
  "인천": [
    "인천광역시교육청",
    "읽걷쓰 AI로 학생성공시대 완성",
    "교육비전",
    "https://contract.ice.go.kr/supper/cm/cntnts/cntntsView.do?cntntsId=1271&mi=12847"
  ],
  "광주": [
    "전남광주통합특별시교육청",
    "우리가 만드는 대한민국 교육 K-교육특별시",
    "교육비전",
    "https://www.kgea.kr/page/gov/sub1_5.php"
  ],
  "대전": [
    "대전광역시교육청",
    "사람을 키우는 교육, 미래를 꿈꾸는 학교",
    "교육비전",
    "https://www.kgea.kr/page/gov/sub1_5.php"
  ],
  "울산": [
    "울산광역시교육청",
    "오늘이 행복한 울산교육",
    "교육비전",
    "https://use.go.kr/www/office/vision.jsp"
  ],
  "세종": [
    "세종특별자치시교육청",
    "실력은 탄탄하게! 학교는 안전하게! 미래는 당당하게!",
    "슬로건",
    "https://www.sje.go.kr/sje/cm/cntnts/cntntsView.do?cntntsId=35379&mi=52217"
  ],
  "경기": [
    "경기도교육청",
    "경기교육 대전환, 크게 제대로!",
    "슬로건",
    "https://www.goe.go.kr/goe/na/ntt/selectNttInfo.do?mi=10102&nttSn=2362841"
  ],
  "강원": [
    "강원특별자치도교육청",
    "모두가 빛나는 강원교육",
    "교육비전",
    "https://www.gwe.go.kr/promotion/bbs/view.do?bbsSn=56453&key=m2411225294640"
  ],
  "충북": [
    "충청북도교육청",
    "지속가능한 공감 동행교육",
    "교육비전",
    "https://www.kgea.kr/page/gov/sub1_5.php"
  ],
  "충남": [
    "충청남도교육청",
    "모두의 성장 미래동행 충남교육",
    "교육비전",
    "https://www.kgea.kr/page/gov/sub1_5.php"
  ],
  "전북": [
    "전북특별자치도교육청",
    "모두가 빛나게, 다함께 새롭게",
    "슬로건",
    "https://www.jbe.go.kr/index.jbe?menuCd=DOM_000000101007003000"
  ],
  "전남": [
    "전남광주통합특별시교육청",
    "우리가 만드는 대한민국 교육 K-교육특별시",
    "교육비전",
    "https://www.kgea.kr/page/gov/sub1_5.php"
  ],
  "경북": [
    "경상북도교육청",
    "세계교육 표준으로 삶의 힘을 키우는 따듯한 경북교육",
    "교육비전",
    "https://www.gbe.kr/main/cm/cntnts/cntntsView.do?cntntsId=2241&mi=4162"
  ],
  "경남": [
    "경상남도교육청",
    "배움이 즐거운 학교 함께 가꾸는 경남교육",
    "교육비전",
    "https://www.kgea.kr/page/gov/sub1_5.php"
  ],
  "제주": [
    "제주특별자치도교육청",
    "모두가 주인공! 함께 성장하는 제주교육",
    "교육비전",
    "https://www.jje.go.kr/index.jje?menuCd=DOM_000001103000000000"
  ]
});
// Current superintendent roster verified 2026-12-10: https://www.kgea.kr/page/gov/sub1_3.php
// Rank-only reviewed snapshot: 2026 approved edited school percentiles, equal school weights.
// No average, individual school score or respondent information is included. See DEV-0623.
const REGION_RANK_AS_OF='2026-12-10';
const REGION_LEADERS=Object.freeze({
  "서울": [
    "정근식",
    2
  ],
  "부산": [
    "김석준",
    7
  ],
  "대구": [
    "강은희",
    1
  ],
  "인천": [
    "도성훈",
    4
  ],
  "광주": [
    "김대중",
    17
  ],
  "대전": [
    "오석진",
    15
  ],
  "울산": [
    "조용식",
    3
  ],
  "세종": [
    "강미애",
    16
  ],
  "경기": [
    "안민석",
    9
  ],
  "강원": [
    "강삼영",
    12
  ],
  "충북": [
    "윤건영",
    6
  ],
  "충남": [
    "이병도",
    13
  ],
  "전북": [
    "천호성",
    14
  ],
  "전남": [
    "김대중",
    5
  ],
  "경북": [
    "임종식",
    8
  ],
  "경남": [
    "권순기",
    10
  ],
  "제주": [
    "고의숙",
    11
  ]
});
function syncMotto(){
  const region=$('regionSelect'),panel=$('regionPanel');
  if(!region||!panel)return;
  let banner=$('beaguEducationMotto');
  const key=region.value;
  const record=!panel.hidden&&Object.prototype.hasOwnProperty.call(OFFICE_MOTTOS,key)?OFFICE_MOTTOS[key]:null;
  if(!record){if(banner){banner.hidden=true;banner.replaceChildren();banner.removeAttribute('href');delete banner.dataset.region;}return;}
  if(!banner){
    banner=make('a','beagu-education-motto');
    banner.id='beaguEducationMotto';
    banner.setAttribute('aria-live','polite');
    panel.append(banner);
  }
  if(banner.dataset.region!==key){
    const feature=make('span','beagu-region-feature',key+'의 교직문화 이야기');
    const leader=REGION_LEADERS[key];
    const motto=make('span','beagu-region-motto',record[1]);
    if(leader){
      const identity=make('span','beagu-region-leader',leader[0]+' 교육감');
      const rank=make('span','beagu-region-rank','2026 배구지수 전국 '+leader[1]+'위');
      rank.title=REGION_RANK_AS_OF+' 기준 · 17개 조사 지역 · 참여 학교의 승인 백분위 평균 순위 (교육감 개인 평가 아님)';
      motto.append(identity,rank);
    }
    banner.replaceChildren(feature,motto);
    banner.href='survey.html?region='+encodeURIComponent(key)+'#tc-region-stories';
    banner.title='참여통계 설문 응답 기반 · '+key+'의 교직문화 특징 살펴보기 · 지역 순위 '+REGION_RANK_AS_OF+' 기준, 참여 학교 백분위의 평균 순위이며 교육감 개인 평가가 아닙니다.';
    banner.dataset.region=key;
    const pending=window.BeaguRegionalStories?.headline(key);
    if(pending)void pending.then(text=>{
      if(text&&banner.dataset.region===key&&region.value===key&&!panel.hidden&&!banner.hidden)feature.textContent=text;
    }).catch(()=>{});
  }
  banner.hidden=false;
}
function sync(){syncMotto();const r=$('regionSelect'),o=$('officeSelect'),host=$('beaguRegionSelection');if(!r||!o||!host)return;host.textContent=r.value?r.selectedOptions[0].textContent+' · '+(o.value?o.selectedOptions[0].textContent:(r.value==='재외한국학교'?'전체 국가':'전체 교육지원청')):'시·도를 선택해 주세요.'}
function state(host,kind,message,action,handler){const wrap=make('div','empty beagu-explore-state');wrap.dataset.beaguExploreState=kind;const title=make('strong','beagu-explore-state-title',kind==='error'?'조회 오류':'검색 결과 없음');const description=make('p','beagu-explore-state-message',message);description.setAttribute('role','status');wrap.append(title,description);if(action){const b=make('button','beagu-explore-action',action);b.type='button';b.addEventListener('click',handler,{once:true});wrap.append(b)}host.replaceChildren(wrap)}
function loading(host){const wrap=make('div','beagu-explore-loading');wrap.dataset.beaguExploreState='loading';wrap.append(make('p','beagu-explore-state-title','학교를 검색하고 있습니다…'));const group=make('div','beagu-explore-skeleton-group');group.setAttribute('aria-hidden','true');for(let i=0;i<3;i++){const card=make('div','beagu-explore-skeleton');card.append(make('span'),make('span'));group.append(card)}wrap.append(group);host.replaceChildren(wrap)}
function empty(host,mode,expand){const canExpand=mode==='region'&&Boolean($('officeSelect')?.value);state(host,'empty','검색 결과가 없습니다.',canExpand?($('regionSelect').value==='재외한국학교'?'전체 국가 검색':'전체 교육지원청 검색'):'',expand)}
function error(host,retry){state(host,'error','학교 검색 중 오류가 발생했습니다.','다시 시도',retry)}
$('beaguSortUpgrade')?.addEventListener('click',event=>{if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;const badge=$('beaguLevelState'),overlay=$('beaguParticipationOverlay');if(badge&&overlay){event.preventDefault();badge.click()}});
$('regionSelect')?.addEventListener('change',syncMotto);
window.BeaguRegionExplore=Object.freeze({sync,loading,empty,error});
})();
