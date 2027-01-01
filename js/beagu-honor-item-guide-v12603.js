/* Static honor catalog: use existing artwork and model; no network, storage or personal data. */
(function(root,doc){
"use strict";
const host=doc.getElementById("honor-item-guide"),model=root.BeaguChallengeClean,ui=root.BeaguHonorUI,core=root.BeaguHonorCore,games=root.BeaguGameMedals;
if(!host||!model?.renderOrdinal||!ui?.previewMedal||!core||!games?.guideItems)return;
function el(tag,cls,text){const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;}
function svg(tag,attrs){const n=doc.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;}
function family(label){host.append(el("h3","honor-catalog-family",label));}
// v20270101 명예의 전당 정리: 도감은 모두 기본 닫힘, 학교 훈장과 개인 챌린지 훈장을 나눠 보여 준다.
function group(title,desc,open=false){const d=el("details","honor-guide-group");d.open=open;d.append(el("summary","",title),el("p","honor-status",desc));const list=el("div","honor-catalog-list");d.append(list);host.append(d);return list;}
function item(list,icon,name,condition,detail){const row=el("article","honor-catalog-item"),art=el("div","honor-catalog-art"),body=el("div","honor-catalog-copy");art.append(icon);body.append(el("strong","",name),el("p","",condition));if(detail)body.append(el("p","honor-status",detail));row.append(art,body);list.append(row);}
family("학교 훈장");
const first=group(core.families.first.label,"역대 최초·연도별 최초 참여 학교.");
for(const [kind,name,condition] of [
 ["first-ever","역대 최초","배구지수 첫 조사에 가장 먼저 참여한 학교에 수여합니다."],
 ["first-year","연도별 최초","매년 배구지수 조사에 가장 먼저 참여한 학교에 수여합니다."]
]){
 const art=root.BeaguFirstParticipation?.icon?.(kind);
 if(!art)continue;
 art.setAttribute("width","40");art.setAttribute("height","48");
 item(first,art,name,condition);
}
const school=group(core.families.participation.label,"2023~2026년 참여 연도 수 기준 · 같은 연도는 1회만 계산.");
for(const {grade:count,art:name} of core.ordered(core.levels).filter(g=>g.grade)){
 const years=[2023,2024,2025,2026],p=core.participation({schoolId:"A000001",level:2,scope:"verified_complete_visible_years",years:years.slice(0,count)},{level:2,completedOrActiveYears:years,visibleYears:years});
 if(p)item(school,ui.previewMedal(count),name,count+"개년 참여",p.points+" P · 조사 명예포인트");
}
if(ui.previewSprout)item(school,ui.previewSprout(),"새싹","역대 공개 조사 참여 0개년","명예의 전당으로 연결되는 표시 · 획득 훈장이나 명예포인트가 아닙니다.");
const game=group(core.families.game.label,"공식 학교별 순위 TOP10 기준. 분야별 가산점: "+[1,2,3,4].map((r,i)=>(i===3?"4~10위":r+"위")+" "+core.weight(r)/4+" P").join(" · ")+". 네 분야 최대 9 P.");
for(const g of games.guideItems())item(game,g.icon,g.key==="total"?"게임포인트 TOP10":g.label,"해당 분야 전국 TOP10",g.description);
family("개인 챌린지 훈장");
const ordinal=group("개인 참여 순번 훈장","최초 참여 순번 기준 · 아래 숫자는 예시입니다.");
for(const [n,condition] of [[10,"1~10번째"],[100,"11~100번째"],[500,"101~500번째"],[1000,"501~1,000번째"]]){
 const m=model.medals(n).find(x=>x.kind==="general");if(m)item(ordinal,model.renderOrdinal(doc,n,m),m.label,condition,"일반 참여 훈장");
}
const special=group("개인 특별 순번 훈장","아래 순서에서 처음 맞는 조건 하나만 적용합니다.");
for(const [n,condition] of [[1,"첫 번째 참여"],[904,"904번째"],[2023,"2023~2026번째"],[2000,"1,000의 배수"],[777,"7로만 구성된 순번"],[222,"같은 숫자가 반복되는 순번(0 제외, 두 자리 이상)"],[123,"세 자리 이상, 각 자릿수가 1씩 증가 또는 감소"]]){
 const m=model.medals(n).find(x=>x.kind==="special");if(m)item(special,model.renderOrdinal(doc,n,m),m.label,condition,"특별 참여 훈장 · 예시 "+n.toLocaleString("ko-KR")+"번째");
}
const referral=group("개인 추천 훈장","Lv.2 인증샷에서 확인된 유효 추천인 1명 이상일 때 표시합니다.");
const thresholds=[1,2,5,10,20,50,100,200,300,500,1000];
for(const [i,n] of thresholds.entries()){
 const view=model.certificate(2,n,true);if(!view.display||!view.icon)continue;
 const art=svg("svg",{viewBox:"0 0 64 64",width:52,height:52,"aria-hidden":"true"});
 art.append(svg("circle",{cx:32,cy:32,r:30,fill:"#ffffff","fill-opacity":".75",stroke:"currentColor","stroke-width":"1.5"}),svg("path",{d:view.icon.path,fill:"none",stroke:"currentColor","stroke-width":"2.8","stroke-linecap":"round","stroke-linejoin":"round"}));
 const icon=el("span","honor-referral-icon");icon.dataset.tone=view.icon.tone;icon.append(art);
 const next=thresholds[i+1],condition=next?(next===n+1?n+"명":n+"~"+(next-1).toLocaleString("ko-KR")+"명"):n.toLocaleString("ko-KR")+"명 이상";
 item(referral,icon,view.title,"유효 추천 "+condition,view.thanks);
}
})(window,document);
