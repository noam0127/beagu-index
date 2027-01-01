/* 7-axis research cards on survey.html — public approval gate.
   Only cards whose approvalStatus is "public_approved" are rendered. Before approval every
   candidate card in data/research-axis-cards-v1.json is "approval_required" (empty, no numbers),
   so the grid stays hidden and only the existing public research reader is shown. */
(()=>{
'use strict';
const host=document.getElementById('tc-axis-cards');
if(!host)return;
const URL='data/research-axis-cards-v1.json?v=20270101-survey6';
const UNITS=['%','%p','점','건','개교'];
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const keys=(o,required,optional=[])=>o&&typeof o==='object'&&!Array.isArray(o)&&required.every(k=>Object.hasOwn(o,k))&&Object.keys(o).every(k=>required.includes(k)||optional.includes(k));
function validStat(s){
 return keys(s,['label','value','unit'])&&text(s.label,160)&&typeof s.value==='string'&&/^[-+−]?\d{1,6}(?:\.\d{1,4})?$/.test(s.value)&&UNITS.includes(s.unit)&&Number.isFinite(Number(s.value.replace('−','-')));
}
function validApprovedCard(c){
 if(!keys(c,['id','axis','approvalStatus','kicker','title','summary','stat','basis','teacherQuestion']))return false;
 return text(c.id,60)&&Number.isSafeInteger(c.axis)&&c.axis>=1&&c.axis<=7&&text(c.kicker,100)&&text(c.title,150)&&text(c.summary,900)&&validStat(c.stat)&&text(c.basis,600)&&text(c.teacherQuestion,500);
}
function valid(d){
 if(!keys(d,['schema','scope','asOf','statusNote','cards'])||d.schema!==1||d.scope!=='public_research_axis_cards_v1'||!text(d.asOf,40)||!text(d.statusNote,300))return false;
 return Array.isArray(d.cards)&&d.cards.length>=1&&d.cards.length<=12&&new Set(d.cards.map(c=>c&&c.id)).size===d.cards.length&&d.cards.every(c=>keys(c,['id','axis','approvalStatus'],['kicker','title','summary','stat','basis','teacherQuestion'])&&text(c.id,60)&&Number.isSafeInteger(c.axis)&&c.axis>=1&&c.axis<=7&&['public_approved','approval_required'].includes(c.approvalStatus));
}
const make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
function renderCard(card){
 const article=make('article','tc-axis-card');article.dataset.axisId=card.id;article.setAttribute('role','listitem');
 article.append(make('p','tc-axis-kicker',card.kicker),make('h4','tc-axis-title',card.title),make('p','tc-axis-summary',card.summary));
 const metric=make('div','tc-axis-metric'),value=make('p','tc-axis-value');
 value.append(make('strong','',card.stat.value),make('span','tc-axis-unit',card.stat.unit));
 metric.append(value,make('p','tc-axis-statlabel',card.stat.label));article.append(metric);
 article.append(make('p','tc-axis-basis',card.basis));
 const question=make('div','tc-axis-question');question.append(make('span','tc-axis-question-label','학교를 살필 때'),make('p','',card.teacherQuestion));article.append(question);
 return article;
}
async function start(){
 try{
  const response=await fetch(URL,{cache:'no-cache',credentials:'same-origin'});
  if(!response.ok)throw Error('axis cards unavailable');
  const d=await response.json();if(!valid(d))throw Error('invalid axis cards');
  const approved=d.cards.filter(c=>c.approvalStatus==='public_approved'&&validApprovedCard(c));
  if(!approved.length){host.hidden=true;host.replaceChildren();return;}
  const list=make('div','tc-axis-grid');list.setAttribute('role','list');list.setAttribute('aria-label','7축 연구 카드');
  approved.forEach(c=>list.append(renderCard(c)));
  host.replaceChildren(list);host.hidden=false;
 }catch(_){host.hidden=true;host.replaceChildren();}
}
void start();
})();
