// Only the existing authenticated latest-school response may supply this projection.
// Representative answers, rankings and scores from other editions are not star inputs.
(function(root){
  'use strict';
  const score=v=>Number.isFinite(v)&&v>=.5&&v<=5;
  function project(response,id){
    const r=response?.q49;
    if(response?.scope!=='latest'||response.level!==2||response.school_id!==id||
       response.edited2026!==true||!/^2026:[1-9]\d*:[1-9]\d*$/.test(response.editedEdition)||
       r?.edition!==response.editedEdition||r.scope!=='school'||r.id!==id||
       r.level!==2||r.year!==2026||r.status!=='APPROVED')return null;
    const satisfaction=score(r.satisfaction)?r.satisfaction:null;
    const stay=score(r.stay)?r.stay:null;
    if(satisfaction===null&&stay===null)return null;
    // Total also needs explicit server authorization. Round only in badge().
    const mean=satisfaction!==null&&stay!==null?(satisfaction+stay)/2:null;
    const total=mean!==null&&score(r.total)&&Math.abs(mean-r.total)<1e-10?mean:null;
    return {id,satisfaction,stay,total};
  }
  const names = {satisfaction:'만족도',stay:'근무지속의향',total:'별점총점'};
  const path = 'M10 1.5 12.69 6.97 18.75 7.85 14.36 12.12 15.4 18.14 10 15.3 4.6 18.14 5.64 12.12 1.25 7.85 7.31 6.97Z';
  const star = on => '<path d="'+path+'" fill="'+(on?'#F8DF8A':'#FAF6E7')+'" stroke="'+(on?'#AD8239':'#D4C39E')+'" stroke-width="1.35" stroke-linejoin="round"/>';
  function badge(row,key='total') {
    const halves=Math.round(row[key]*2), display=(halves/2).toFixed(1);
    let marks='';
    for(let i=0;i<5;i++){
      const remaining=halves-2*i;
      const half=remaining===1?'<svg width="10" height="20" overflow="hidden">'+star(true)+'</svg>':'';
      marks+='<g transform="translate('+(i*21)+' 0)">'+star(remaining>=2)+half+'</g>';
    }
    const n=document.createElement('span');
    n.className='q49-badge'; n.dataset.metric=key; n.setAttribute('role','img');
    n.setAttribute('aria-label',names[key]+' '+display+' / 5점');
    n.innerHTML='<svg viewBox="0 0 104 20" aria-hidden="true" focusable="false">'+marks+'</svg><b>'+display+'</b>';
    return n;
  }

  function append(host,values,id){
    if(!values||values.id!==id||!['reportOutcomes','reportOutcomes-2026'].includes(host?.id))return;
    const panel=document.createElement('section');
    panel.dataset.q49Analysis='school';
    panel.setAttribute('aria-label','2026년 종합평가 별점 · 5점 만점');
    for(const [key,label] of Object.entries(names)){
      if(!score(values[key]))continue;
      const line=document.createElement('div'),caption=document.createElement('span');
      line.className='q49-line';caption.textContent=label;
      line.append(caption,badge(values,key));panel.append(line);
    }
    if(!panel.childElementCount)return;
    const note=host.querySelector(':scope > .beagu-analysis-note');
    if(note)note.textContent='위 문구는 대표 보기입니다. 별점은 승인된 평균을 반 별 단위로 표시합니다.';
    else{
      const title=document.createElement('h4');
      title.textContent='2026년 학교에 대한 종합평가';
      host.append(title);
    }
    host.append(panel);
    host.hidden=false;
  }
  root.BeaguQ49Detail=Object.freeze({project,append});
})(window);
