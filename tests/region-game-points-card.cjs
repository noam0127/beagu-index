// 홈 피드카드 지역 게임포인트 슬롯 검증 — 최소 DOM 셈으로 create()만 실행
const assert=require('node:assert');
const fs=require('node:fs');
const path=require('node:path');

class El{
 constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.className='';this._text='';this.parent=null;this.isConnected=true;}
 set textContent(v){this._text=String(v);this.children=[];}
 get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
 append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
 addEventListener(){}
 setAttribute(k,v){this[k]=v;}
 removeAttribute(k){delete this[k];}
 get classList(){const self=this;return{add(c){self.className=(self.className+' '+c).trim();}};}
 matches(sel){
  if(sel.startsWith('.'))return this.className.split(/\s+/).includes(sel.slice(1));
  const m=sel.match(/^\[data-([a-z-]+)(?:="([^"]*)")?\]$/);
  if(m){const key=m[1].replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
   return key in this.dataset&&(m[2]===undefined||String(this.dataset[key])===m[2]);}
  return this.tagName===sel.toUpperCase();
 }
 querySelector(sel){
  for(const c of this.children){if(c.matches(sel))return c;const hit=c.querySelector(sel);if(hit)return hit;}
  return null;
 }
 closest(sel){let n=this;while(n){if(n.matches&&n.matches(sel))return n;n=n.parent;}return null;}
}
const doc={createElement:t=>new El(t),createTextNode:t=>{const e=new El('#text');e._text=String(t);return e;},addEventListener(){},body:new El('body')};
const root={document:doc,addEventListener(){},clearTimeout,setTimeout};
const code=fs.readFileSync(path.join(__dirname,'..','js','beagu-home-feed-card-v1.js'),'utf8');
new Function('window',code)(root);
const {create}=root.BeaguHomeFeedCard;
let n=0;const eq=(a,b,m)=>{assert.deepStrictEqual(a,b,m);n++;};

// 지역 카드 + regionPoints opt-in: 우하단 슬롯 생성
const region=create({id:'경남|창원교육지원청',name:'창원교육지원청',kind:'office',region:'경남',office:'창원교육지원청',regionPoints:true});
const slot=region.card.querySelector('[data-region-game-points]');
eq(slot&&slot.dataset.regionGamePoints,'경남|창원교육지원청','region points slot id');
eq(slot.closest('.feed-game-points').textContent.includes('🏆 게임포인트'),true,'region points label');
eq(slot.textContent,'—','region points placeholder');
// opt-in 없는 지역 카드(최근 본 지역 등): 죽은 슬롯 없음
const plain=create({id:'경남',name:'경남교육청',kind:'province',region:'경남'});
eq(plain.card.querySelector('[data-region-game-points]'),null,'no dead slot without opt-in');
// 학교 카드: 기존 슬롯 유지, 지역 슬롯 없음
const school=create({id:'7003849',name:'가온초등학교',kind:'school',region:'경남',office:'창원교육지원청'});
eq(school.card.querySelector('[data-school-game-points]').dataset.schoolGamePoints,'7003849','school slot unchanged');
eq(school.card.querySelector('[data-region-game-points]'),null,'school has no region slot');
// region 피드: 누적 참여율 제거 + 3곳 paint 연결 정적 확인
const feed=fs.readFileSync(path.join(__dirname,'..','js','region-personal-feed-v1.js'),'utf8');
eq(feed.includes('누적 참여율'),false,'participation label removed from region cards');
eq((feed.match(/paintRegionGamePoints\(/g)||[]).length,3,'paint defined once, called for compact/home and full cards');
eq(feed.includes('regionPoints:true'),true,'compact/home card opts in');
eq(feed.includes("beagu_region_game_points"),true,'region total RPC called');
console.log('PASS',n+'/'+n);
