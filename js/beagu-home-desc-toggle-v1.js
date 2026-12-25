/* v2.02.08: home.html 전용 — 터치 기기에서 편집 카드(볼리 질문·메뉴·게임·가이드·
 * 응답 카드)의 설명은 첫 탭에서 펼치고, 펼쳐진 카드의 링크는 다음 탭에 연다.
 * 마우스·키보드 기기는 CSS(:hover, :focus-within)가 설명을 보여 주므로 여기서는
 * 아무것도 가로채지 않는다. */
(function(root){
'use strict';
var doc=root&&root.document;
if(!doc||doc.documentElement.dataset.beaguHomeDescToggle==='1')return;
doc.documentElement.dataset.beaguHomeDescToggle='1';
var touch=false;
try{touch=root.matchMedia('(hover:none), (pointer:coarse)').matches;}catch(e){}
function cards(){return doc.querySelectorAll('#beaguUnifiedCards .beagu-editorial-card');}
function closeAll(except){
 var list=cards();
 for(var i=0;i<list.length;i++){
  var card=list[i];
  if(card!==except&&card.dataset.descOpen==='1')card.removeAttribute('data-desc-open');
 }
}
if(touch){
 doc.addEventListener('click',function(event){
  var target=event.target;
  var card=target&&target.closest?target.closest('#beaguUnifiedCards .beagu-editorial-card'):null;
  if(!card)return;
  if(card.dataset.descOpen==='1')return;
  // Whole-card links (discovery-plus editorial) are stretched over the card:
  // the first tap reveals the description instead of leaving the page.
  var stretched=card.classList.contains('discovery-plus-editorial');
  var link=target.closest?target.closest('a[href],button'):null;
  if(link&&!stretched)return; // a plain CTA tap still navigates directly
  event.preventDefault();
  event.stopPropagation();
  closeAll(card);
  card.dataset.descOpen='1';
 },true);
}
doc.addEventListener('keydown',function(event){if(event.key==='Escape')closeAll(null);});
doc.addEventListener('pointerdown',function(event){
 var target=event.target;
 if(target&&target.closest&&target.closest('.beagu-editorial-card[data-desc-open="1"]'))return;
 closeAll(null);
});
root.addEventListener('beagu:unified-state',function(){closeAll(null);});
})(typeof window!=='undefined'?window:null);
