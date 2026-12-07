/* Values are released by the signed API after exact-snapshot review.
 * Lv1 continues to require 24 hours; verified Lv2 may see approved snapshots immediately.
 * Never query the private staging table from the browser. */
(function(){
  const nonAnswer2026=new Set(["잘 모르겠다","판단하기 어렵다","해당하지 않거나 판단하기 어렵다","잘 모르거나 당시 참여하지 않았다","담임교사가 아니다","동료교사들의 사용 현황을 잘 모르겠다","경험이 없거나 판단하기 어렵다","대상 학생이 없다","자동차로 출근하지 않는다","미정·잘 모르겠다","해당 없음"]);
const isNonAnswer2026=v=>typeof v==='string'&&nonAnswer2026.has(v.trim().replace(/\s+/g,' ').replace(/\.$/,'').replace(/^잘모르겠다$/,'잘 모르겠다'));

function normalizeSchoolTime2026(id,value){
  if(id!=='Q19'&&id!=='Q20'||typeof value!=='string')return null;
  const label=id==='Q19'?'오전':'오후';
  if(value===label)return label; // historic editions contain only this label
  const clock=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  const shown=/^(오전|오후) (1[0-2]|[1-9])시 ([0-5]\d)분$/.exec(value);
  if(!clock&&!shown)return null;
  const hour=clock?Number(clock[1])%12||12:Number(shown[2]);
  const minute=clock?clock[2]:shown[3];
  return label+' '+hour+'시 '+minute+'분';
}

  const safe=(result)=>{
    if(result?.questionId==='Q31'||result?.questionId==='Q50'||result?.questionId==='Q51')return null;
    const m=window.Beagu2026Questionnaire?.[result?.questionId];
    if(!m||!Number.isInteger(result.row)||!Array.isArray(result.values)||!result.values.length)return null;
    if(m.kind==='grid'?(result.row<0||result.row>=m.rows.length):result.row!==-1)return null;
    if(result.questionId==='Q19'||result.questionId==='Q20')return result.values.length===1&&normalizeSchoolTime2026(result.questionId,result.values[0])===result.values[0]?m:null;
    const allowed=m.kind==='grid'?m.columns:m.options;
    if(result.values.some(v=>typeof v!=='string'||(m.kind==='time'?!/^([01]\d|2[0-3]):[0-5]\d$/.test(v):!allowed.includes(v))))return null;
    return m;
  };
  function filterResults(results){
    return (Array.isArray(results)?results:[]).flatMap(r=>{
      const catalog=window.Beagu2026Questionnaire;if(!catalog||typeof r?.questionId!=='string'||!Object.hasOwn(catalog,r.questionId)||r.questionId==='Q31'||r.questionId==='Q50'||r.questionId==='Q51')return [];
      const m=catalog[r.questionId];if(!Array.isArray(r.values))return [];
      if(r.questionId==='Q19'||r.questionId==='Q20'){
        const value=r.values.length===1?normalizeSchoolTime2026(r.questionId,r.values[0]):null;
        const clean={questionId:r.questionId,row:r.row,values:value?[value]:[]};
        return safe(clean)?[clean]:[];
      }
      const allowed=m.kind==='grid'?m.columns:m.options;
      const clean={questionId:r.questionId,row:r.row,values:[...new Set(r.values.filter(v=>typeof v==='string'&&(m.kind==='time'?/^([01]\d|2[0-3]):[0-5]\d$/.test(v):v!=='기타'&&!isNonAnswer2026(v)&&allowed.includes(v))))]};
      return safe(clean)?[displayResult(clean,m)]:[];
    });
  }
  // Presentation only: ordinal positions, not scores or all-response means.
  // Only explicitly ordered prefixes may be averaged. For nominal ties, choose
  // an actual tied option in questionnaire order, never an invented category.
  const ordinalCounts=Object.freeze({
    Q01:5,Q02:5,Q03:5,Q04:5,Q05:5,Q06:5,Q07:5,Q08:5,Q09:5,Q10:5,Q11:5,
    Q12:4,Q13:4,Q14:5,Q15:5,Q16:5,Q17:5,Q18:5,Q21:5,Q22:5,
    Q23:4,Q24:4,Q25:4,Q30:4,Q34:4,Q39:4,Q41:3,Q42:4,Q47:3,Q49:5
  });
  // A verified positive choice overrides the mutually exclusive absence label
  // within this question (and, for Q45, within this grid row) only.
  const exclusiveNone2026=Object.freeze({
    Q26:'위 업무 중 교사가 담당하는 업무가 없다',
    Q35:'위 항목에 해당하는 행사·활동이 없다',
    Q36:'위 항목에 해당하는 행사·활동이 없다',
    Q37:'교직원 스포츠활동을 운영하지 않는다',
    Q45:'이용 가능한 비품·통신시설 없음'
  });
  function displayResult(r,m){
    if(m.kind==='multi'||r.questionId==='Q45'){
      const absent=exclusiveNone2026[r.questionId];
      const isNone=v=>v===absent||v==='하나도 없음';
      const hasPositive=r.values.some(v=>!isNone(v)&&!isNonAnswer2026(v)&&v!=='기타');
      return hasPositive?{...r,values:r.values.filter(v=>!isNone(v))}:r;
    }
    if(!['choice','grid'].includes(m.kind)||r.questionId==='Q45'||r.values.length<2)return r;
    const options=m.kind==='grid'?m.columns:m.options;
    const count=ordinalCounts[r.questionId];
    const ordered=count?options.slice(0,count):[];
    const positions=r.values.map(v=>ordered.indexOf(v));
    const canAverage=count&&ordered.length===count&&positions.every(i=>i>=0)&&
      ordered.every(v=>v!=='기타'&&!isNonAnswer2026(v));
    const chosen=canAverage
      ?ordered[Math.round(positions.reduce((sum,i)=>sum+i,0)/positions.length)]
      :options.find(v=>r.values.includes(v));
    return chosen===undefined?r:{...r,values:[chosen]};
  }
  function summary(results){
    const out={};
    for(const r of filterResults(results)){
      const m=safe(r);if(!m)continue;
      const shown=displayResult(r,m);
      const text=(r.row>=0?m.rows[r.row]+': ':'')+shown.values.join(' · ');
      (out[r.questionId]??=[]).push(text);
    }
    return Object.fromEntries(Object.entries(out).map(([id,lines])=>[id,lines.join(' / ')]));
  }
  function render(host,results,{level=1}={}){
    const groups=new Map();
    for(const r of filterResults(results)){const m=safe(r);if(!m)continue;if(!groups.has(r.questionId))groups.set(r.questionId,[]);groups.get(r.questionId).push(r);}
    if(!groups.size)return false;
    const section=document.createElement('section');section.className='beagu-approved-section';
    const note=document.createElement('p');note.className='beagu-source-caption';note.textContent='학교별 공개 집계입니다. 단일선택은 대표 보기, 복수선택은 선택된 항목, 출근·퇴근 시각은 학교별 집계 시각을 각각 오전·오후로 표시합니다. 응답 수·비율은 표시하지 않으며 학교 전체 교사의 의견을 대표하지 않습니다.';section.append(note);
    for(const [id,answers] of [...groups].sort(([a],[b])=>a.localeCompare(b))){
      const m=window.Beagu2026Questionnaire[id], block=document.createElement('article');block.className='beagu-question-block';
      const heading=document.createElement('h4');heading.textContent=id+'. '+m.question;block.append(heading);
      for(const raw of answers){
        const r=displayResult(raw,m);
        // A signed school response supplies the actual Lv2 tier. Never infer it
        // from page markup or a user-controlled code field.
        if(Number(level)>=2&&window.Beagu2026Lv2Bars?.appendChoices?.(block,r,m))continue;
        const line=document.createElement('p');
        line.textContent=(r.row>=0?m.rows[r.row]+' — ':'')+r.values.join(' · ');
        block.append(line);
      }
      section.append(block);
    }
    host.append(section);return true;
  }
  // Used only with a response from the signed index API.
  function indexBasis(response){
    const basis=response?.indexBasis;
    if(response?.level!==2||response.rankPolicy!=='tier_history_v2'||!basis||
       typeof basis.edition!=='string'||!/^2026:[1-9]\d*:[1-9]\d*$/.test(basis.edition)||
       typeof basis.asOf!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(basis.asOf)||
       !Number.isFinite(Date.parse(basis.asOf))||new Date(basis.asOf).toISOString().slice(0,10)!==basis.asOf)return null;
    return basis.edition+'|'+basis.asOf;
  }
  window.Beagu2026ApprovedResults={render,summary,filterResults,indexBasis};
})();
