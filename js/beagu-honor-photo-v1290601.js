/* Local-only award image. Hall photos stay anonymous. School shares use the public directory. */
(function(root,doc){
"use strict";
let generation=0,dialog=null,previewURL=null;
function el(tag,cls,value){const n=doc.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;}
function closePhoto(){generation++;if(dialog){const d=dialog;dialog=null;if(d.open)d.close();d.remove();}if(previewURL){URL.revokeObjectURL(previewURL);previewURL=null;}}
for(const ev of ["beagu:participation-logged-out","beagu:level-state-change","pagehide"])root.addEventListener(ev,closePhoto);
// Consume the cabinet in its shared first, participation and game order.
// Only artwork and visible award labels enter the PNG, never hover copy.
function records(panel){
 return [...panel.querySelectorAll(".honor-selected-awards :is(.beagu-honor-medal,.honor-award-item)")].filter(n=>!n.classList.contains("honor-sprout")&&n.getClientRects().length&&!n.closest("[hidden]")).slice(0,6).map(n=>{
  const glyph=n.querySelector(".honor-award-art svg"),icon=glyph?.closest(".beagu-game-medal")||glyph?.parentElement;
  if(!glyph||!icon)return null;
  const style=getComputedStyle(icon),copy=glyph.cloneNode(true);
  const color=style.color,bg=style.getPropertyValue("--medal-bg").trim()||"#f1f4f7";
  for(const shape of copy.querySelectorAll("*"))for(const attr of ["fill","stroke"]){const v=shape.getAttribute(attr);if(v==="currentColor")shape.setAttribute(attr,color);else if(v==="var(--medal-bg)")shape.setAttribute(attr,bg);}
  const xml=new XMLSerializer().serializeToString(copy);
  const lines=[...n.querySelectorAll(".honor-award-name,.honor-award-condition")].map(x=>x.textContent.trim());
  const badge=n.querySelector(".beagu-game-medal span")?.textContent.trim()||"";
  return {xml,lines,badge,color,isMedal:n.matches(".beagu-honor-medal,.honor-first-award")};
 }).filter(Boolean);
}
function rounded(c,x,y,w,h,r,fill,stroke){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}}
function label(c,t,x,y,size,color,bold=false){c.font=(bold?"700 ":"400 ")+size+"px system-ui, -apple-system, sans-serif";c.textAlign="center";c.textBaseline="middle";c.fillStyle=color;c.fillText(t,x,y);}
function wrap(c,s,width,size,bold){c.font=(bold?"700 ":"400 ")+size+"px system-ui, -apple-system, sans-serif";const lines=[];let line="";for(const word of s.split(" ")){const next=line?line+" "+word:word;if(c.measureText(next).width<=width){line=next;continue;}if(line)lines.push(line);line="";for(const ch of word){if(line&&c.measureText(line+ch).width>width){lines.push(line);line=ch;}else line+=ch;}}if(line)lines.push(line);return lines;}
function glyphImage(xml){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error("GLYPH"));im.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(xml);});}
function laurel(c,x,y,flip){c.save();c.translate(x,y);c.scale(flip?-1:1,1);c.strokeStyle="#a5782e";c.lineWidth=1.2;c.beginPath();c.moveTo(10,17);c.quadraticCurveTo(-9,11,-9,-16);c.stroke();c.fillStyle="#c99b43";for(let i=0;i<5;i++){const xx=-8+i*i*.67,yy=-12+i*6;c.save();c.translate(xx,yy);c.rotate(-.6+i*.15);c.beginPath();c.ellipse(-3,-2,2.7,5.7,-.65,0,Math.PI*2);c.fill();c.beginPath();c.ellipse(4,-2,2.7,5.7,.65,0,Math.PI*2);c.fill();c.restore();}c.restore();}
// The report may contain private records. Rebuild only public glyphs from
// the same public readers used by the Lv.0 cabinet, without traversing the report.
async function publicSchool(id){
 const ui=root.BeaguHonorUI,core=root.BeaguHonorCore;
 const [school,snapshot]=await Promise.all([
  root.BeaguSchoolSurveyPrefill.publicSchool(id),
  root.BeaguGameRankUI?.loader.load().catch(()=>null),
  ui.readPublicHistory(false).catch(()=>null)
 ]);
 if(!school)throw Error("UNKNOWN_SCHOOL");
 const items=[];
 function add(glyph,lines,color,isMedal=true){
  if(!glyph)return;
  const xml=new XMLSerializer().serializeToString(glyph).replaceAll("currentColor",color).replaceAll("var(--medal-bg)","#fff4d8");
  items.push({xml,lines,color,isMedal});
 }
 const first=root.BeaguFirstParticipation?.get(id);
 if(first)add(root.BeaguFirstParticipation.icon(first.kind),[core.families.first.label,first.label,first.year+"년"],"#18365d");
 const p=ui.publicParticipation(id);
 if(p?.count)add(ui.medal(p,id,true)?.querySelector("svg"),[core.levels[p.count].label,p.label],[null,"#815316","#ac6027","#627a98","#c38b1f"][p.count]);
 if(core.gameIndex(snapshot)){
  for(const award of root.BeaguGameMedals.select(snapshot,id)){
   const trophy=root.BeaguGameMedals.linkAward(id,award,core.href(id,award.key));
   add(trophy?.querySelector("svg"),[core.families.game.label,award.label,award.rank+"위"],"#18365d",false);
  }
 }
 return render(items,school);
}
root.BeaguHonorPhoto=Object.freeze({publicSchool});
async function render(items,school=null){
 const width=390,rows=items.length>3?[Math.ceil(items.length/2),Math.floor(items.length/2)]:[items.length],bayH=238,height=items.length?238+rows.length*(bayH+6):232;
 const images=await Promise.all(items.map(a=>glyphImage(a.xml)));
 const canvas=doc.createElement("canvas");canvas.width=width*3;canvas.height=height*3;
 const c=canvas.getContext("2d");if(!c)throw Error("CANVAS");c.scale(3,3);
 c.fillStyle="#f3f5f9";c.fillRect(0,0,width,height);
 if(school){
  rounded(c,12,12,366,132,15,"#e5eeff","#bcd0ef");
  label(c,"BAEGU INDEX",195,37,13,"#1c4c99",true);
  const text=(value,y,size,width)=>{c.font="700 "+size+"px system-ui, sans-serif";c.fillStyle="#18365d";c.fillText(value,195,y,width);};
  text(school.name,76,24,334);
  text(school.region+" · "+school.office,113,14,332);
  rounded(c,12,156,366,height-168,15,"#fff","#d6dfed");
  label(c,items.length?"우리 학교의 공개 훈장":"교사들의 사회가 미래 사회가 됩니다.",195,185,15,"#18365d",true);
 }else{
 rounded(c,12,12,366,132,15,"#182b47");label(c,"BAEGU INDEX · HALL OF HONOR",195,36,12,"#e8c782",true);label(c,"명예의 전당",195,76,28,"#fff",true);label(c,"함께한 시간, 함께한 도전",195,112,15,"#e0e7f1");
 rounded(c,12,156,366,height-168,15,"#fff","#d6dfed");
 laurel(c,39,184,false);laurel(c,351,184,true);
 // Draw a fixed opaque mosaic, not blurred real text. No original school name enters the canvas.
 const tones=["#8996a8","#b9c4d1","#64758c","#dae0e7"];
 for(let y=0;y<3;y++)for(let x=0;x<20;x++){c.fillStyle=tones[(x*7+y*3+x*y)%4];c.fillRect(125+x*7,173+y*8,7,8);}
 }
 if(items.length){
 c.fillStyle="#d4b37c";c.fillRect(26,207,338,1);
 const wood=c.createLinearGradient(26,0,364,0);wood.addColorStop(0,"#d4b38a");wood.addColorStop(.16,"#eddbc3");wood.addColorStop(.84,"#eddbc3");wood.addColorStop(1,"#d4b38a");
 rounded(c,26,219,338,rows.length*(bayH+6)+6,10,wood,"#c39b69");
 let index=0;
 for(let r=0;r<rows.length;r++){const count=rows[r],w=Math.min(156,(324-(count-1)*6)/count),start=(width-count*w-(count-1)*6)/2;
  for(let j=0;j<count;j++){const a=items[index],im=images[index++],x=start+j*(w+6),y=226+r*(bayH+6),mid=x+w/2;
   rounded(c,x,y,w,bayH,4,"#fffaf1","#c7a373");
   const light=c.createLinearGradient(x,0,x+w,0);light.addColorStop(0,"#dfc29d");light.addColorStop(.5,"#fff3d8");light.addColorStop(1,"#dfc29d");
   rounded(c,x+1,y+1,w-2,96,3,light);
   c.fillStyle="#b58c5d";c.fillRect(x+1,y+95,w-2,5);
   c.fillStyle="#a78a6540";c.beginPath();c.ellipse(mid,y+89,w*.31,2.4,0,0,Math.PI*2);c.fill();
   const iw=a.isMedal?49:49,ih=a.isMedal?60:39;c.drawImage(im,mid-iw/2,y+(a.isMedal?14:16),iw,ih);
   if(a.badge){rounded(c,mid-24,y+59,48,15,3,a.color);label(c,a.badge,mid,y+66.5,10,"#fff",true);}
   let yy=y+114;for(let k=0;k<a.lines.length;k++){const bold=k===0||/^[0-9]+위$/.test(a.lines[k]),size=k===0?13:bold?14:11;for(const t of wrap(c,a.lines[k],w-12,size,bold)){label(c,t,mid,yy,size,"#243653",bold);yy+=size+4;}yy+=k===0?8:4;}
  }
 }
 c.fillStyle="#b58c5d";c.fillRect(29,height-16,332,4);
 }
 return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("PNG")),"image/png"));
}
function show(blob,trigger){
 const fileName="baegu-honor-photo.png";previewURL=URL.createObjectURL(blob);
 const d=el("dialog","honor-photo-dialog");dialog=d;d.setAttribute("aria-label","인증샷 미리보기");
 const title=el("h2","","인증샷"),note=el("p","","학교명은 모자이크 처리되었습니다. 이미지 저장 후 라운지에 직접 올릴 수 있습니다.");
 const im=el("img");im.src=previewURL;im.alt="학교명을 가린 명예의 전당 인증샷";
 const controls=el("div","honor-photo-controls"),save=el("a","honor-photo-save","PNG 저장");save.href=previewURL;save.download=fileName;
 const share=el("button","","사진 저장·공유");share.type="button";share.hidden=true;
 if(typeof File==="function"&&typeof navigator.share==="function"){const file=new File([blob],fileName,{type:"image/png"});try{if(navigator.canShare?.({files:[file]})){share.hidden=false;share.addEventListener("click",async()=>{try{await navigator.share({files:[file]});}catch(e){if(e.name!=="AbortError")note.textContent="공유할 수 없습니다. PNG 저장 또는 이미지를 길게 눌러 저장해 주세요.";}});}}catch{}}
 const close=el("button","","닫기");close.type="button";close.addEventListener("click",()=>closePhoto());
 const lounge=el("a","","자랑하기 ↗");lounge.href="https://indischool.com/tweets/channels/lounge";lounge.target="_blank";lounge.rel="noopener noreferrer";
 controls.append(share,save,lounge,close);d.append(title,note,im,controls);doc.body.append(d);
 d.addEventListener("close",()=>{if(dialog===d)closePhoto();if(trigger.isConnected)trigger.focus();},{once:true});
 d.showModal();
}
doc.addEventListener("click",async e=>{
 const button=e.target.closest?.(".honor-photo-action");if(!button||button.disabled)return;
 const panel=button.closest(".honor-school-panel");if(!panel)return;
 closePhoto();const ticket=generation;button.disabled=true;const text=button.querySelector("small"),old=text.textContent;
 try{const items=records(panel);if(!items.length){text.textContent="표시할 상훈이 없습니다";return;}
  text.textContent="인증샷 만드는 중";const blob=await render(items);if(ticket!==generation||!panel.isConnected)return;show(blob,button);text.textContent=old;
 }catch{if(ticket===generation)text.textContent="저장 준비 실패 · 다시 시도";}
 finally{if(button.isConnected)button.disabled=false;}
});
})(window,document);
