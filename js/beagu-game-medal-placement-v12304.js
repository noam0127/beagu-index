/* Card placement is reversible; original play link object and other elements survive. */
(function(root,doc){
"use strict";
const groups=new WeakMap();
const idOK=id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id);
function clear(button){
 const g=groups.get(button);if(!g)return;
 if(g.marker.parentNode&&button.parentNode===g.group)g.marker.before(button);
 else if(g.group.parentNode&&button.parentNode===g.group)g.group.before(button);
 g.group.remove();g.marker.remove();if(g.target)g.target.classList.remove("beagu-awarded-points");
 groups.delete(button);
}
function rename(button){
 if(button.textContent.trim()==="학교체험")button.textContent="플레이";
 const label=button.getAttribute("aria-label");
 if(label?.includes("학교체험"))button.setAttribute("aria-label",label.replace("학교체험","플레이"));
}
function attach(button,schoolId,level,snapshot,context,demo,target=null,points=null){
 if(!button)return 0;rename(button);
 if(demo||button.hidden||!idOK(schoolId)||![1,2].includes(level)||!root.BeaguGameMedals){clear(button);return 0;}
 const api=root.BeaguGameMedals,chosen=api.select(snapshot,schoolId);
 if(!chosen.length){clear(button);return 0;}
 let g=groups.get(button);
 if(g&&(!g.group.parentNode||button.parentNode!==g.group||g.target!==target)){clear(button);g=null;}
 if(!g){
  if(!button.parentNode)return 0;
  const marker=doc.createComment("beagu-play-original-position"),group=doc.createElement("span"),host=doc.createElement("span");
  group.className="beagu-medal-play-group";host.dataset.medalContext=context;host.className="beagu-game-medals";host.hidden=true;
  button.before(marker);
  if(target){target.append(group);target.classList.add("beagu-awarded-points");}
  else button.before(group);
  group.append(host,button);g={marker,group,host,target,point:null};groups.set(button,g);
 }
 if(context==="detail"){
  if(Number.isSafeInteger(points)&&points>=0){
   if(!g.point){g.point=doc.createElement("span");g.point.className="beagu-medal-detail-points";g.host.before(g.point);}
   g.point.textContent=points.toLocaleString("ko-KR")+" P";g.point.setAttribute("aria-label","학교 누적 게임포인트 "+points.toLocaleString("ko-KR")+"점");
  }else if(g.point){g.point.remove();g.point=null;}
 }
 api.mount(g.host,schoolId,snapshot);
 if(g.host.hidden){clear(button);return 0;}return chosen.length;
}
function card(card,snapshot){
 if(!card?.querySelector)return 0;
 return attach(card.querySelector(".court-school-experience"),card.dataset.schoolId,Number(card.dataset.accessLevel),snapshot,"card",false,card.querySelector(".glory-points"));
}
function detail(container,{schoolId,level,snapshot,demo=false,points=null}={}){
 if(!container?.querySelector)return 0;
 return attach(container.querySelector("#reportExperienceLink"),schoolId,level,snapshot,"detail",demo,null,points);
}
root.BeaguGameMedalPlacement=Object.freeze({card,detail});
})(window,document);
