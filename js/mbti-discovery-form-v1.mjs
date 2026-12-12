/* Four canonical survey items, local preview only. No submit, network, storage or entitlement. */
import {questionnaireItems} from './mbti-discovery-preview-v1.mjs';
import {answerType} from './mbti-discovery-model-v1.mjs';
export function mountQuestionnaire(container,catalog){
 const items=questionnaireItems(catalog);if(!items)return false;
 const form=document.createElement('form');form.className='mbti-discovery-questionnaire';form.autocomplete='off';
 const heading=document.createElement('h3');heading.textContent='우리 학교 MBTI 만들기';form.append(heading);
 const note=document.createElement('p');note.textContent='기존 배구지수 4문항입니다. 현재 개발 후보에서는 결과만 미리 확인할 수 있으며 저장이나 레벨업은 이루어지지 않습니다.';form.append(note);
 const answers=new Map(),feedback=document.createElement('p');feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
 const button=document.createElement('button');button.type='button';button.textContent='MBTI 결과 미리보기';button.disabled=true;
 for(const q of items){
  const field=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=q.question;field.append(legend);
  const desc=document.createElement('p');desc.textContent=q.description;field.append(desc);
  q.options.forEach((option,i)=>{
   const label=document.createElement('label'),input=document.createElement('input');input.type='radio';input.name=q.key;input.value=String(i);
   const span=document.createElement('span');span.textContent=option;label.append(input,span);field.append(label);
   input.addEventListener('change',()=>{answers.set(q.key,i);button.disabled=answers.size!==4;feedback.textContent=''});
  });form.append(field);
 }
 form.addEventListener('submit',e=>e.preventDefault());button.addEventListener('click',()=>{
  if(answers.size!==4)return;
  const type=answerType(items.map(q=>answers.get(q.key)));
  feedback.textContent=type?'내 응답의 유형: '+type+' · 학교 공식 유형이 아니며 아직 저장되지 않았습니다.':'중립 또는 판단하기 어려운 항목이 있어 유형을 확정하지 않았습니다. 응답은 저장되지 않았습니다.';
 });form.append(button,feedback);container.append(form);return true;
}
