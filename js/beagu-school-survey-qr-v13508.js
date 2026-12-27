/* Fixed version 4-L, byte mode, mask 0 (78-byte capacity for the /participate.html?school=… URL). Only the public school survey URL is supported. No network or dependency. */
(function(root){'use strict';
function schoolURL(id,direct=false){return typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id)?"https://baeguindex.com/participate.html?school="+id+(direct?"&qr":""):null}
function matrix(id,direct=false){
 const url=schoolURL(id,direct);if(!url||url.length>78)return null;
 const bits=[];const append=(n,k)=>{for(let i=k-1;i>=0;i--)bits.push((n>>>i)&1)};
 append(4,4);append(url.length,8);for(const ch of url)append(ch.charCodeAt(0),8);
 const capacity=80*8;append(0,Math.min(4,capacity-bits.length));while(bits.length%8)bits.push(0);
 const words=[];for(let i=0;i<bits.length;i+=8)words.push(bits.slice(i,i+8).reduce((n,b)=>(n<<1)|b,0));
 for(let pad=0;words.length<80;pad++)words.push(pad%2?17:236);
 const mul=(a,b)=>{let result=0;while(b){if(b&1)result^=a;b>>>=1;a<<=1;if(a&256)a^=285;}return result};
 let g=[1],root=1;for(let i=0;i<20;i++){const next=Array(g.length+1).fill(0);g.forEach((v,j)=>{next[j]^=v;next[j+1]^=mul(v,root)});g=next;root=mul(root,2)}
 const rem=Array(20).fill(0);for(const word of words){const factor=word^rem.shift();rem.push(0);for(let j=0;j<20;j++)rem[j]^=mul(g[j+1],factor)}
 const stream=words.concat(rem),n=33,m=Array.from({length:n},()=>Array(n).fill(null));
 const set=(x,y,b)=>{if(x>=0&&y>=0&&x<n&&y<n)m[y][x]=b?1:0};
 for(const [cx,cy] of [[3,3],[n-4,3],[3,n-4]])for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const d=Math.max(Math.abs(dx),Math.abs(dy));set(cx+dx,cy+dy,d!==2&&d!==4)}
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(26+dx,26+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
 for(let i=8;i<n-8;i++){set(i,6,i%2===0);set(6,i,i%2===0)}
 const format=0x77c4,bit=i=>(format>>>i)&1;
 for(let i=0;i<=5;i++)set(8,i,bit(i));set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));for(let i=9;i<15;i++)set(14-i,8,bit(i));
 for(let i=0;i<8;i++)set(n-1-i,8,bit(i));for(let i=8;i<15;i++)set(8,n-15+i,bit(i));set(8,n-8,1);
 let index=0;for(let right=n-1;right>=1;right-=2){if(right===6)right=5;const up=((right+1)&2)===0;for(let v=0;v<n;v++){const y=up?n-1-v:v;for(let j=0;j<2;j++){const x=right-j;if(m[y][x]!==null)continue;const b=index<stream.length*8?(stream[index>>>3]>>>(7-(index&7)))&1:0;set(x,y,b^((x+y)%2===0?1:0));index++}}}
 if(index!==807||m.some(row=>row.some(b=>b===null)))throw Error("QR layout invalid");return m
}
function makeSvg(doc,id){const m=matrix(id);if(!m)return null;const ns="http://www.w3.org/2000/svg",svg=doc.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 41 41");svg.setAttribute("width","222");svg.setAttribute("height","222");svg.setAttribute("role","img");svg.setAttribute("aria-label","학교별 조사 안내 링크 QR 코드");svg.setAttribute("shape-rendering","crispEdges");const bg=doc.createElementNS(ns,"rect");bg.setAttribute("width","41");bg.setAttribute("height","41");bg.setAttribute("fill","#fff");const path=doc.createElementNS(ns,"path");let d="";m.forEach((row,y)=>row.forEach((b,x)=>{if(b)d+=`M${x+4} ${y+4}h1v1h-1z`}));path.setAttribute("d",d);path.setAttribute("fill","#000");svg.append(bg,path);return svg}
const api=Object.freeze({schoolURL,matrix,makeSvg});if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.BeaguSchoolSurveyQR=api;
})(typeof window==='object'?window:null);
