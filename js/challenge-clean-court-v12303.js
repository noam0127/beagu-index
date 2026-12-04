/* v1.23.03: display-only, no network/storage/authority changes. */
(function(root){
  'use strict';
  const model=(function model(){
  const validCount=n=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
  const validNumber=n=>validCount(n)&&n>0;
  const gratitude=[
    [1000,"선생님과 함께할 수 있어 진심으로 행복합니다."],
    [500,"그동안 보내 주신 한결같은 관심과 정성에 깊이 감사드립니다."],
    [300,"한 분 한 분에게 전해 주신 따뜻한 마음에 감사드립니다."],
    [200,"선생님께서 보내 주신 특별한 성원에 깊이 감사드립니다."],
    [100,"함께해 주신 소중한 마음을 오래 기억하겠습니다."],
    [50,"선생님의 정성에 깊이 감사드립니다."],
    [20,"보내 주신 관심과 성원에 감사드립니다."],
    [10,"많은 선생님과 함께해 주셔서 감사합니다."],
    [5,"따뜻한 관심과 추천에 감사드립니다."],
    [2,"동료 선생님께 소개해 주셔서 감사합니다."],
    [1,"소중한 첫 추천에 감사드립니다."],
    [0,"참여해 주셔서 감사합니다."]
  ];
  function thanks(n){return validCount(n)?gratitude.find(([min])=>n>=min)[1]:"";}
  function medals(n){
    if(!validNumber(n))return [];
    const s=String(n),result=[];
    const general=n<=10?"여명의 개척자":n<=100?"희망의 선구자":n<=500?"따뜻한 동행자":n<=1000?"천 명의 약속":"";
    if(general)result.push({kind:"general",label:general});
    const consecutive=s.length>=3&&[1,-1].some(step=>[...s].slice(1).every((v,i)=>Number(v)-Number(s[i])===step));
    const special=n===1?"최초의 빛":n===904?"기억의 날":n>=2023&&n<=2026?"시대의 기록자":n%1000===0?"빛나는 이정표":/^7+$/.test(s)?"행운의 별":/^([1-9])\1+$/.test(s)?"운명의 메아리":consecutive?"아름다운 발걸음":"";
    if(special)result.push({kind:"special",label:special});
    return result;
  }
  function colleagueTitle(n){return validNumber(n)?[[1000,"영원한 감사"],[500,"천 번의 감사"],[300,"빛나는 인연"],[200,"감사와 존경"],[100,"깊은 감사"],[50,"아름다운 연대"],[20,"빛나는 우정"],[10,"감사의 별"],[5,"소중한 동행"],[2,"따뜻한 마음"],[1,"첫 인연"]].find(([min])=>n>=min)[1]:"";} function colleagueIcon(n){if(!validNumber(n))return null;const row=[[1000,"trophy","M22 13H42V29Q42 43 32 43Q22 43 22 29ZM22 17H13V23Q13 31 22 32M42 17H51V23Q51 31 42 32M32 43V51M23 52H41"],[500,"crown","M10 20L23 32L32 14L41 32L54 20L48 48H16ZM17 53H47"],[300,"gem","M12 23L22 12H42L52 23L32 53ZM12 23H52M22 12L24 23L32 53L40 23L42 12"],[200,"gold-medal","M21 9L30 27L38 9H48L38 29M16 9H26L36 27M32 28A14 14 0 1 0 32 56A14 14 0 1 0 32 28ZM32 34L35 40L42 41L37 46L38 52L32 49L26 52L27 46L22 41L29 40Z"],[100,"silver-award","M32 10A16 16 0 1 0 32 42A16 16 0 1 0 32 10ZM21 39L16 55L27 51L32 57L37 51L48 55L43 39M25 26L30 31L39 21"],[50,"medal","M16 9L26 29M48 9L38 29M24 9H40M32 27A14 14 0 1 0 32 55A14 14 0 1 0 32 27ZM25 41H39M32 34V48"],[20,"laurel","M15 17Q5 40 27 53M49 17Q59 40 37 53M14 24L23 29M12 35L23 40M18 46L29 47M50 24L41 29M52 35L41 40M46 46L35 47M32 19L36 28L46 29L38 35L40 45L32 40L24 45L26 35L18 29L28 28Z"],[10,"sparkles","M32 8L37 23L52 28L37 33L32 48L27 33L12 28L27 23ZM49 42L52 49L59 52L52 55L49 62L46 55L39 52L46 49ZM13 6L15 12L21 14L15 16L13 22L11 16L5 14L11 12Z"],[5,"ribbon","M32 11A14 14 0 1 0 32 39A14 14 0 1 0 32 11ZM23 36L18 54L28 49L32 55L36 49L46 54L41 36M27 25L31 29L38 21"],[2,"hearts","M32 52L14 34C3 23 17 10 28 21L32 25L36 21C47 10 61 23 50 34ZM12 12L9 8M52 12L55 8"],[1,"star","M32 9L38 25L55 26L42 37L46 54L32 45L18 54L22 37L9 26L26 25Z"]].find(([min])=>n>=min);return {key:row[1],path:row[2],tone:row[0]===100?"silver":row[0]>=10?"gold":"violet"};} function certificate(tier,count,known){
    const display=tier===2&&known===true&&validNumber(count);
    return {display,count:display?count:null,thanks:display?thanks(count):"",title:display?colleagueTitle(count):"",icon:display?colleagueIcon(count):null,gold:display&&count>=10};
  }
  // Shared original ordinal renderer for the certificate and static honor guide.
  function renderOrdinal(document,n,m){const el=document.createElement("span");el.className="clean-ordinal-medal "+m.kind;const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 100 110");svg.setAttribute("width","82");svg.setAttribute("height","90");svg.setAttribute("aria-hidden","true");svg.setAttribute("xmlns",ns);svg.setAttribute("font-family","Arial, sans-serif");const add=(tag,attrs,value)=>{const node=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));if(value!==undefined)node.textContent=value;svg.append(node);};const tier=n<=10?10:n<=100?100:n<=500?500:1000,special=m.kind==="special",metal=special?"#b39a5e":tier===10?"#bd963f":tier===100?"#8f7949":tier===500?"#8195a7":"#b58767",face=special?"#fff8e9":tier===500?"#edf3f8":tier===1000?"#f8eadc":"#fff3d1";if(!special)add("path",{d:"M30 65 L20 104 L42 94 L50 108 L58 94 L80 104 L70 65",fill:metal});const points=(k,r1,r2)=>Array.from({length:k*2},(_,i)=>{const a=-Math.PI/2+i*Math.PI/k,r=i%2?r2:r1;return (50+Math.cos(a)*r).toFixed(2)+","+(46+Math.sin(a)*r).toFixed(2)}).join(" ");if(special||tier===10)add("polygon",{points:points(special?4:12,46,special?35:38),fill:metal});else if(tier===100)add("polygon",{points:points(5,45,38),fill:metal});else add("circle",{cx:50,cy:46,r:43,fill:metal});add("circle",{cx:50,cy:46,r:33,fill:face,stroke:metal,"stroke-width":2});add("circle",{cx:50,cy:46,r:28,fill:"none",stroke:metal,"stroke-dasharray":"1 3"});const number=special?String(n).padStart(4,"0"):String(tier);add("text",{x:50,y:52,"text-anchor":"middle","font-size":number.length>6?11:number.length>4?15:20,"font-weight":800,fill:metal},number);if(!special){for(let i=0;i<5;i++){const y=25+i*10,edge=23+Math.abs(i-2)*2;add("ellipse",{cx:edge,cy:y,rx:2.5,ry:5,fill:metal,transform:"rotate("+(-25+i*12)+" "+edge+" "+y+")"});add("ellipse",{cx:100-edge,cy:y,rx:2.5,ry:5,fill:metal,transform:"rotate("+(25-i*12)+" "+(100-edge)+" "+y+")"});}}if(!special)add("text",{x:50,y:66,"text-anchor":"middle","font-size":8,"letter-spacing":1,fill:metal},"FIRST");const label=document.createElement("span");label.className="clean-medal-label";label.textContent=m.label;el.append(svg,label);return el;}
  return Object.freeze({validCount,validNumber,thanks,medals,certificate,colleagueTitle,colleagueIcon,renderOrdinal});
})();
  if(typeof module==="object"&&module.exports)module.exports=model;
  else root.BeaguChallengeClean=model;
})(typeof window==="undefined"?globalThis:window);
