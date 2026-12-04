(function(){
'use strict';
const grid=document.querySelector('.mbti-grid');if(!grid)return;
const NS='http://www.w3.org/2000/svg';
const labels={E:'친교 확장',I:'업무적 관계',S:'충분한 검토',N:'먼저 시도',T:'관리자 위임',F:'구성원 합의',J:'공동 운영',P:'교사별 운영'};
const palette={ES:['#e0f2fe','#397b9e'],EN:['#dcfce7','#397c68'],IS:['#ede9fe','#7665a2'],IN:['#fef3c7','#967446']};
function svg(tag,attrs){const n=document.createElementNS(NS,tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));return n;}
function mascot(type){
 const [bg,body]=palette[type.slice(0,2)],s=svg('svg',{viewBox:'0 0 120 92','aria-hidden':'true',focusable:'false',class:'mbti-mascot'});
 const shape=(tag,attrs)=>s.append(svg(tag,attrs));
 shape('rect',{x:2,y:2,width:116,height:88,rx:20,fill:bg});
 shape('path',{d:'M72 65 Q99 55 101 67 Q105 80 83 82 L68 77Z',fill:body,stroke:'#334155','stroke-width':2});
 shape('ellipse',{cx:57,cy:49,rx:34,ry:28,fill:body,stroke:'#334155','stroke-width':2});
 shape('ellipse',{cx:48,cy:58,rx:21,ry:14,fill:'#fff',opacity:'.7'});
 shape('ellipse',{cx:41,cy:49,rx:3,ry:4,fill:'#1e293b'});shape('ellipse',{cx:63,cy:49,rx:3,ry:4,fill:'#1e293b'});
 shape('path',{d:'M45 60 Q52 66 59 60',fill:'none',stroke:'#334155','stroke-width':2,'stroke-linecap':'round'});
 shape('path',{d:'M70 57 Q90 68 73 73 Q62 73 65 63',fill:body,stroke:'#334155','stroke-width':2});
 // Relationship: two conversation bubbles or one notebook.
 if(type[0]==='E'){shape('rect',{x:80,y:12,width:23,height:13,rx:6,fill:'#fff',stroke:body,'stroke-width':2});shape('rect',{x:92,y:25,width:17,height:10,rx:5,fill:'#fff',stroke:body,'stroke-width':2});}
 else{shape('rect',{x:86,y:12,width:19,height:24,rx:3,fill:'#fff',stroke:body,'stroke-width':2});shape('path',{d:'M91 18h9m-9 5h9m-9 5h6',stroke:body,'stroke-width':2});}
 // Change: checklist or spark; neither represents superior performance.
 if(type[1]==='S'){shape('rect',{x:13,y:11,width:18,height:24,rx:3,fill:'#fff',stroke:'#475569','stroke-width':2});shape('path',{d:'M17 19l2 2 4-5m-6 12l2 2 4-5m2-4h3m-3 9h3',fill:'none',stroke:'#475569','stroke-width':1.5});}
 else{shape('path',{d:'M22 9l3 10 10 3-10 3-3 10-3-10-10-3 10-3Z',fill:'#fff',stroke:'#475569','stroke-width':2});}
 // Decision: single or paired conversation symbols.
 shape('circle',{cx:17,cy:70,r:8,fill:'#fff',stroke:'#475569','stroke-width':2});
 if(type[2]==='F')shape('circle',{cx:27,cy:76,r:7,fill:bg,stroke:'#475569','stroke-width':2});
 else shape('path',{d:'M13 70h8',stroke:'#475569','stroke-width':2});
 // Classroom organization: aligned books or a pencil.
 if(type[3]==='J'){shape('rect',{x:88,y:42,width:21,height:7,rx:2,fill:'#fff',stroke:'#475569','stroke-width':1.5});shape('rect',{x:88,y:50,width:21,height:7,rx:2,fill:bg,stroke:'#475569','stroke-width':1.5});}
 else shape('path',{d:'M89 53l15-15 5 5-15 15-7 2Z',fill:'#fff',stroke:'#475569','stroke-width':1.5});
 return s;
}
for(const card of grid.querySelectorAll('details[id]')){
 const type=card.id;if(!/^[EI][SN][TF][JP]$/.test(type)||card.dataset.guideEnhanced)continue;
 const summary=card.querySelector('summary'),desc=card.querySelector('.mbti-desc');if(!summary||!desc)continue;
 card.dataset.guideEnhanced='true';summary.prepend(mascot(type));
 const chips=document.createElement('div');chips.className='mbti-chips';chips.setAttribute('aria-label','네 가지 유형 분류 축');
 for(const code of type){const chip=document.createElement('span');chip.textContent=code+' · '+labels[code];chips.append(chip);}
 desc.prepend(chips);
}
function openLink(){const card=document.getElementById(location.hash.slice(1));if(card&&grid.contains(card)&&card.matches('details[data-guide-enhanced]'))card.open=true;}
openLink();window.addEventListener('hashchange',openLink);
})();
