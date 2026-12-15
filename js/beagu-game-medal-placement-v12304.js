/* v1.23.11: dedicated trophy slots; preserve original play and likes. */
(function(root,doc){
"use strict";
const idOK=id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id);
function render(target,{schoolId,level,snapshot,demo=false,points=null,detail=false}){
 if(!target)return 0;
 let group=target.querySelector(":scope > .beagu-honor-trophy-slot");
 if(group)group.remove();
 if(demo||![0,1,2].includes(level)||!idOK(schoolId)||!root.BeaguHonorUI||!root.BeaguGameMedals?.select(snapshot,schoolId).length)return 0;
 group=doc.createElement("span");group.className="beagu-honor-trophy-slot";group.dataset.beaguHonorProtected="1";
 const host=doc.createElement("span");host.dataset.medalContext=detail?"detail":"card";
 const count=root.BeaguHonorUI.wireTrophies(host,schoolId,snapshot,level);if(!count)return 0;
 group.append(host);const before=detail?target.querySelector(':scope > .beagu-report-game-value-play'):null;
 if(before)target.insertBefore(group,before);else target.append(group);
 root.BeaguHonorUI.alignHeading?.(target);return count;
}
function rename(button){
 if(!button)return;
 if(/^(?:학교체험|플레이|PLAY|트로피 획득하기|게임기록훈장\s*받기)$/.test(button.textContent.trim()))button.textContent="트로피 받기";
 const label=button.getAttribute("aria-label");if(label&&/(학교체험|플레이|\bPLAY\b|트로피 획득하기|게임기록훈장\s*받기)/.test(label))button.setAttribute("aria-label",label.replace(/학교체험|플레이|\bPLAY\b|트로피 획득하기|게임기록훈장\s*받기/g,"트로피 받기"));
}
function card(node,snapshot){
 if(!node)return 0;rename(node.querySelector(".court-school-experience"));
 return render(node.querySelector(".school-name")||node.querySelector(".glory-points"),{schoolId:node.dataset.schoolId,level:Number(node.dataset.accessLevel),snapshot});
}
function detail(node,options={}){
 if(!node)return 0;rename(node.querySelector("#reportExperienceLink"));
 const foot=node.querySelector(".hero-foot"),row=foot?.querySelector(":scope > #reportGameRow");
 if(row)foot.querySelector(":scope > .beagu-honor-trophy-slot")?.remove();
 return render(row||node.querySelector(".beagu-report-name-row")||foot,{...options,detail:true});
}
root.BeaguGameMedalPlacement=Object.freeze({card,detail});
})(window,document);
