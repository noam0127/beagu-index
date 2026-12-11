/* Honor catalog: school awards can open independently verified discovery lists. Personal award examples remain static. */
(function(root,doc){
"use strict";
const host=doc.getElementById("honor-item-guide"),model=root.BeaguChallengeClean,ui=root.BeaguHonorUI,core=root.BeaguHonorCore,games=root.BeaguGameMedals;
if(!host||!model?.renderOrdinal||!ui?.previewMedal||!core||!games?.guideItems)return;
function el(tag,cls,text){const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;}
function svg(tag,attrs){const n=doc.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;}
function group(title,desc,open=false){const d=el("details","honor-guide-group");d.open=open;d.append(el("summary","",title),el("p","honor-status",desc));const list=el("div","honor-catalog-list");d.append(list);host.append(d);return list;}
function item(list,icon,name,condition,detail,selection){const row=el("article","honor-catalog-item"),art=el("div","honor-catalog-art"),body=el("div","honor-catalog-copy");art.append(icon);body.append(el("strong","",name),el("p","",condition));if(detail)body.append(el("p","honor-status",detail));if(selection&&root.BeaguHonorDiscovery){row.classList.add("honor-catalog-selectable");const button=el("button","honor-catalog-button"),panel=el("div","honor-discovery-results beagu-interest");button.type="button";button.append(art,body);panel.hidden=true;panel.id="honor-discovery-"+selection.kind+"-"+selection.key;button.setAttribute("aria-controls",panel.id);button.setAttribute("aria-expanded","false");row.append(button,panel);root.BeaguHonorDiscovery.bind(button,panel,selection);}else row.append(art,body);list.append(row);}
const school=group("학교 조사 참여 훈장","2023~2026년 유효 참여 연도 수 기준. 같은 연도는 한 번만 계산합니다.",true);
if(ui.previewSprout)item(school,ui.previewSprout(),"새싹","역대 공개 조사 참여 0개년","명예의 전당으로 연결되는 표시 · 획득 훈장이나 명예포인트가 아닙니다.");
for(const [i,name] of ["상장","동메달","은메달","금메달"].entries()){
 const count=i+1,years=[2023,2024,2025,2026],p=core.participation({schoolId:"A000001",level:2,scope:"verified_complete_visible_years",years:years.slice(0,count)},{level:2,completedOrActiveYears:years,visibleYears:years});
 if(p)item(school,ui.previewMedal(count),name,count+"개년 참여",p.points+" P · 조사 명예포인트",{kind:"participation",key:count});
}
const game=group("학교 게임 트로피","공식 학교별 순위 TOP10 기준. 분야별 가산점: "+[1,2,3,4].map((r,i)=>(i===3?"4~10위":r+"위")+" "+core.weight(r)/4+" P").join(" · ")+". 네 분야 최대 9 P.",true);
for(const g of games.guideItems())item(game,g.icon,g.key==="total"?"게임 누적포인트 TOP10":g.label,"해당 분야 전국 TOP10",g.description,{kind:"trophy",key:g.key});
const ordinal=group("개인 참여 순번 훈장","최초 참여 순번으로 산정합니다. 아래 숫자는 도감 예시이며 실제 개인 기록이 아닙니다. 일반 훈장과 특별 훈장은 함께 표시될 수 있습니다.");
for(const [n,condition] of [[10,"1~10번째"],[100,"11~100번째"],[500,"101~500번째"],[1000,"501~1,000번째"]]){
 const m=model.medals(n).find(x=>x.kind==="general");if(m)item(ordinal,model.renderOrdinal(doc,n,m),m.label,condition,"일반 참여 훈장");
}
const special=group("개인 특별 순번 훈장","특별 훈장은 아래 순서의 첫 번째 일치 조건 하나만 적용합니다. 일반 순번 훈장과 별개입니다.");
for(const [n,condition] of [[1,"첫 번째 참여"],[904,"904번째"],[2023,"2023~2026번째"],[2000,"1,000의 배수"],[777,"7로만 구성된 순번"],[222,"같은 숫자가 반복되는 순번(0 제외, 두 자리 이상)"],[123,"세 자리 이상, 각 자릿수가 1씩 증가 또는 감소"]]){
 const m=model.medals(n).find(x=>x.kind==="special");if(m)item(special,model.renderOrdinal(doc,n,m),m.label,condition,"특별 참여 훈장 · 예시 "+n.toLocaleString("ko-KR")+"번째");
}
const referral=group("개인 추천 훈장","Lv.2 인증샷에서 서버가 확인한 유효 추천인 수가 1명 이상일 때 표시합니다. 0명 또는 미확인 상태에는 표시하지 않습니다.");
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
