/* DEV-0747: pure development-only validation, not a production submission endpoint. Required flags and grid rules must be verified against the source form. */
export function questionSections(catalog, requiredById = {}) {
  const keys=Object.keys(catalog);
  if(keys.length!==50||keys.some((id,i)=>id!=='Q'+String(i+1).padStart(2,'0')))throw new Error('Unexpected 2026 catalogue');
  const required=[],optional=[],unverified=[];
  for(const id of keys){
    const flag=Object.hasOwn(requiredById,id)?requiredById[id]:undefined;
    (flag===true?required:flag===false?optional:unverified).push(id);
  }
  return {required,optional,unverified};
}

export function validateAnswer(question, value, required=false) {
  if(value===undefined||value===null||value===''||(Array.isArray(value)&&value.length===0))return required?'missing':null;
  switch(question.kind){
    case 'choice':return typeof value==='string'&&question.options.includes(value)?null:'invalid_choice';
    case 'multi':return Array.isArray(value)&&new Set(value).size===value.length&&value.every(v=>typeof v==='string'&&question.options.includes(v))?null:'invalid_choices';
    case 'time':return typeof value==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)?null:'invalid_time';
    case 'grid':{
      if(!Array.isArray(value)||value.length!==question.rows.length)return 'invalid_grid';
      for(const v of value){if(v===null||v===''){if(required)return 'missing_grid_row';}else if(typeof v!=='string'||!question.columns.includes(v))return 'invalid_grid_choice';}
      return null;
    }
    default:return 'unsupported_kind';
  }
}

export function validateClosedAnswers(catalog, answers, requiredById={}) {
  if(!answers||typeof answers!=='object'||Array.isArray(answers))return {form:'invalid_answers'};
  const errors={};
  for(const id of Object.keys(answers)){if(!Object.hasOwn(catalog,id))return {form:'unknown_question'};}
  for(const id of Object.keys(catalog)){
    const e=validateAnswer(catalog[id],Object.hasOwn(answers,id)?answers[id]:undefined,requiredById[id]===true);
    if(e)errors[id]=e;
  }
  return errors;
}

export function surpriseAvailability(poll, level, now) {
  if(![0,1,2].includes(level))return 'invalid_level';
  if(!poll||poll.status!=='published'||!Number.isSafeInteger(poll.opensAt)||!Number.isSafeInteger(poll.closesAt)||poll.opensAt>=poll.closesAt||!Number.isSafeInteger(now))return 'unavailable';
  return now>=poll.opensAt&&now<poll.closesAt?'available':'unavailable';
}

export function surpriseAnswer(poll, choiceId, level, now){
  if(surpriseAvailability(poll,level,now)!=='available')return 'unavailable';
  if(!Array.isArray(poll.options)||poll.options.length<2||poll.options.some(o=>!o||typeof o.id!=='string'||!o.id||typeof o.label!=='string'||!o.label)||new Set(poll.options.map(o=>o.id)).size!==poll.options.length)return 'invalid_poll';
  return typeof choiceId==='string'&&poll.options.some(o=>o.id===choiceId)?null:'invalid_choice';
}
