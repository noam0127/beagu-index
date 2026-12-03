/* v1.23.11: dedicated trophy slots; preserve original play and likes. */
(function(root,doc){
"use strict";
const idOK=id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id);
function render(target,{schoolId,level,snapshot,demo=false,points=null,detail=false}){
 if(!target)return 0;
 let group=target.querySelector(":scope > .beagu-honor-trophy-slot");
 if(group)group.remove();
 if(demo||![1,2].includes(level)||!idOK(schoolId)||!root.BeaguHonorUI||!root.BeaguGameMedals?.select(snapshot,schoolId).length)return 0;
 group=doc.createElement("span");group.className="beagu-honor-trophy-slot";group.dataset.beaguHonorProtected="1";
 if(detail&&Number.isSafeInteger(points)&&points>=0){const point=doc.createElement("strong");point.className="beagu-medal-detail-points";point.textContent=points.toLocaleString("ko-KR")+" P";point.setAttribute("aria-label","학교 누적 게임포인트 "+points+"점");group.append(point);}
 const host=doc.createElement("span");host.dataset.medalContext=detail?"detail":"card";
 const count=root.BeaguHonorUI.wireTrophies(host,schoolId,snapshot,level);if(!count)return 0;
 group.append(host);target.append(group);return count;
}
function rename(button){
 if(!button)return;
 if(button.textContent.trim()==="학교체험")button.textContent="플레이";
 const label=button.getAttribute("aria-label");if(label?.includes("학교체험"))button.setAttribute("aria-label",label.replace("학교체험","플레이"));
}
function card(node,snapshot){
 if(!node)return 0;rename(node.querySelector(".court-school-experience"));
 return render(node.querySelector(".glory-points"),{schoolId:node.dataset.schoolId,level:Number(node.dataset.accessLevel),snapshot});
}
function detail(node,options={}){
 if(!node)return 0;rename(node.querySelector("#reportExperienceLink"));
 return render(node.querySelector(".hero-foot"),{...options,detail:true});
}
root.BeaguGameMedalPlacement=Object.freeze({card,detail});
})(window,document);
