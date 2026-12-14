/* Local-only award image. Only the four public first-participation honorees
 * can contribute a school name, from the shared static registry. Other school
 * names remain masked; no survey response, account or participation code is read. */
(function(root,doc){
"use strict";
let generation=0,dialog=null,previewURL=null;
function el(tag,cls,value){const n=doc.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;}
function closePhoto(){generation++;if(dialog){const d=dialog;dialog=null;if(d.open)d.close();d.remove();}if(previewURL){URL.revokeObjectURL(previewURL);previewURL=null;}}
for(const ev of ["beagu:participation-logged-out","beagu:level-state-change","pagehide"])root.addEventListener(ev,closePhoto);
function records(panel){
 const ordinary=[...panel.querySelectorAll(".honor-selected-awards :is(.beagu-honor-medal,.honor-award-item)")].filter(n=>n.getClientRects().length&&!n.closest("[hidden]")).slice(0,5).map(n=>{
  const glyph=n.querySelector(".honor-award-art svg"),icon=glyph?.closest(".beagu-game-medal")||glyph?.parentElement;
  if(!glyph||!icon)return null;
  const style=getComputedStyle(icon),copy=glyph.cloneNode(true);
  const color=style.color,bg=style.getPropertyValue("--medal-bg").trim()||"#f1f4f7";
  for(const shape of copy.querySelectorAll("*"))for(const attr of ["fill","stroke"]){const v=shape.getAttribute(attr);if(v==="currentColor")shape.setAttribute(attr,color);else if(v==="var(--medal-bg)")shape.setAttribute(attr,bg);}
  const xml=new XMLSerializer().serializeToString(copy);
  const lines=[...n.querySelectorAll(".honor-award-name,.honor-award-condition")].map(x=>x.textContent.trim());
  const badge=n.querySelector(".beagu-game-medal span")?.textContent.trim()||"";
  return {xml,lines,badge,color,isMedal:n.classList.contains("beagu-honor-medal")};
 }).filter(Boolean);
 const first=root.BeaguFirstParticipation?.get(panel.dataset.schoolId);
 const glyph=first&&panel.querySelector('.beagu-first-participation-badge svg');
 if(!first||!glyph)return ordinary;
 return [{xml:new XMLSerializer().serializeToString(glyph.cloneNode(true)),
  lines:[first.year+' 특별훈장',first.title,'조사 첫 참여'],badge:String(first.year),color:'#9b701c',
  isMedal:true,isFirstParticipation:true,schoolName:first.schoolName||first.name,year:first.year,rings:first.rings,tone:first.tone},...ordinary];
}
function rounded(c,x,y,w,h,r,fill,stroke){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}}
function label(c,t,x,y,size,color,bold=false){c.font=(bold?"700 ":"400 ")+size+"px system-ui, -apple-system, sans-serif";c.textAlign="center";c.textBaseline="middle";c.fillStyle=color;c.fillText(t,x,y);}
function wrap(c,s,width,size,bold){c.font=(bold?"700 ":"400 ")+size+"px system-ui, -apple-system, sans-serif";const lines=[];let line="";for(const word of s.split(" ")){const next=line?line+" "+word:word;if(c.measureText(next).width<=width){line=next;continue;}if(line)lines.push(line);line="";for(const ch of word){if(line&&c.measureText(line+ch).width>width){lines.push(line);line=ch;}else line+=ch;}}if(line)lines.push(line);return lines;}
function glyphImage(xml){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error("GLYPH"));im.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(xml);});}
function laurel(c,x,y,flip){c.save();c.translate(x,y);c.scale(flip?-1:1,1);c.strokeStyle="#a5782e";c.lineWidth=1.2;c.beginPath();c.moveTo(10,17);c.quadraticCurveTo(-9,11,-9,-16);c.stroke();c.fillStyle="#c99b43";for(let i=0;i<5;i++){const xx=-8+i*i*.67,yy=-12+i*6;c.save();c.translate(xx,yy);c.rotate(-.6+i*.15);c.beginPath();c.ellipse(-3,-2,2.7,5.7,-.65,0,Math.PI*2);c.fill();c.beginPath();c.ellipse(4,-2,2.7,5.7,.65,0,Math.PI*2);c.fill();c.restore();}c.restore();}
async function render(items){
 const width=390,rows=items.length>3?[Math.ceil(items.length/2),Math.floor(items.length/2)]:[items.length],bayH=238,height=238+rows.length*(bayH+6);
 const first=items.find(item=>item.isFirstParticipation);
 const images=await Promise.all(items.map(a=>glyphImage(a.xml)));
 const canvas=doc.createElement("canvas");canvas.width=width*3;canvas.height=height*3;
 const c=canvas.getContext("2d");if(!c)throw Error("CANVAS");c.scale(3,3);
 c.fillStyle="#f3f5f9";c.fillRect(0,0,width,height);
 rounded(c,12,12,366,132,15,"#182b47");label(c,"BAEGU INDEX · HALL OF HONOR",195,36,12,"#e8c782",true);label(c,"명예의 전당",195,76,28,"#fff",true);label(c,"함께한 시간, 함께한 도전",195,112,15,"#e0e7f1");
 rounded(c,12,156,366,height-168,15,"#fff","#d6dfed");
 laurel(c,39,184,false);laurel(c,351,184,true);
 if(first){
  label(c,first.schoolName,195,185,17,'#704d13',true);
 }else{
  // Fixed opaque blocks, never a blurred copy of a non-honoree's name.
  const tones=["#8996a8","#b9c4d1","#64758c","#dae0e7"];
  for(let y=0;y<3;y++)for(let x=0;x<20;x++){c.fillStyle=tones[(x*7+y*3+x*y)%4];c.fillRect(125+x*7,173+y*8,7,8);}
 }
 c.fillStyle="#d4b37c";c.fillRect(26,207,338,1);
 const wood=c.createLinearGradient(26,0,364,0);wood.addColorStop(0,"#d4b38a");wood.addColorStop(.16,"#eddbc3");wood.addColorStop(.84,"#eddbc3");wood.addColorStop(1,"#d4b38a");
 rounded(c,26,219,338,rows.length*(bayH+6)+6,10,wood,"#c39b69");
 let index=0;
 for(let r=0;r<rows.length;r++){const count=rows[r],w=Math.min(156,(324-(count-1)*6)/count),start=(width-count*w-(count-1)*6)/2;
  for(let j=0;j<count;j++){const a=items[index],im=images[index++],x=start+j*(w+6),y=226+r*(bayH+6),mid=x+w/2;
   let bayFill='#fffaf1';
   if(a.isFirstParticipation){bayFill=c.createLinearGradient(x,y,x+w,y+bayH);for(const [at,color] of [[0,'#f6f2e8'],[.22,'#e2d6b8'],[.4,'#fffef9'],[.56,'#cbb57d'],[.74,'#f6f0df'],[1,'#fffef9']])bayFill.addColorStop(at,color);}
   rounded(c,x,y,w,bayH,4,bayFill,a.isFirstParticipation?null:'#c7a373');
   const light=c.createLinearGradient(x,0,x+w,0);
   if(a.isFirstParticipation){for(const [at,color] of [[0,'#cbb57d'],[.28,'#e2d6b8'],[.48,'#fffef9'],[.7,'#d1bd87'],[1,'#f6f0df']])light.addColorStop(at,color);}
   else{light.addColorStop(0,"#dfc29d");light.addColorStop(.5,"#fff3d8");light.addColorStop(1,"#dfc29d");}
   rounded(c,x+1,y+1,w-2,96,3,light);
   c.fillStyle="#b58c5d";c.fillRect(x+1,y+95,w-2,5);
   c.fillStyle="#a78a6540";c.beginPath();c.ellipse(mid,y+89,w*.31,2.4,0,0,Math.PI*2);c.fill();
   const iw=a.isMedal?49:49,ih=a.isMedal?60:39;c.drawImage(im,mid-iw/2,y+(a.isMedal?14:16),iw,ih);
   if(a.badge){rounded(c,mid-24,y+59,48,15,3,a.color);label(c,a.badge,mid,y+66.5,10,"#fff",true);}
   let yy=y+114;for(let k=0;k<a.lines.length;k++){const bold=k===0||/^[0-9]+위$/.test(a.lines[k]),size=k===0?13:bold?14:11;for(const t of wrap(c,a.lines[k],w-12,size,bold)){label(c,t,mid,yy,size,"#243653",bold);yy+=size+4;}yy+=k===0?8:4;}
   if(a.isFirstParticipation)for(let ring=0;ring<a.rings;ring++)rounded(c,x+1+ring*3,y+1+ring*3,w-2-ring*6,bayH-2-ring*6,3,null,'#b18428');
  }
 }
 c.fillStyle="#b58c5d";c.fillRect(29,height-16,332,4);
 return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("PNG")),"image/png"));
}
function show(blob,trigger,first){
 const fileName=first?'baegu-first-participation-'+first.year+'.png':"baegu-honor-photo.png";previewURL=URL.createObjectURL(blob);
 const d=el("dialog","honor-photo-dialog");dialog=d;d.setAttribute("aria-label","인증샷 미리보기");
 const title=el("h2","","인증샷"),note=el("p","",first?'첫 참여 특별훈장과 수여 학교명이 함께 담겼습니다. 이미지 저장 후 라운지에 직접 올릴 수 있습니다.':"학교명은 모자이크 처리되었습니다. 이미지 저장 후 라운지에 직접 올릴 수 있습니다.");
 const im=el("img");im.src=previewURL;im.alt=first?first.schoolName+' · '+first.year+'년 첫 참여 특별훈장 인증샷':"학교명을 가린 명예의 전당 인증샷";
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
 closePhoto();const ticket=generation,schoolId=panel.dataset.schoolId;button.disabled=true;const text=button.querySelector("small"),old=text.textContent;
 try{const items=records(panel);if(!items.length){text.textContent="표시할 상훈이 없습니다";return;}
  text.textContent="인증샷 만드는 중";const blob=await render(items);if(ticket!==generation||!panel.isConnected||panel.dataset.schoolId!==schoolId)return;show(blob,button,items.find(item=>item.isFirstParticipation));text.textContent=old;
 }catch{if(ticket===generation)text.textContent="저장 준비 실패 · 다시 시도";}
 finally{if(button.isConnected)button.disabled=false;}
});
})(window,document);
