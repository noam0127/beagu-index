import {catalog} from './questionnaire-2026.mjs';
import {isNonAnswer2026,normalizeSchoolTime2026,filterEdited2026Results} from './closed-choice-privacy.mjs';
export const regions=["서울","부산","대구","인천","광주","대전","울산","세종","경기","강원","충북","충남","전북","전남","경북","경남","제주"];
const ordinal={"Q01":5,"Q02":5,"Q03":5,"Q04":5,"Q05":5,"Q06":5,"Q07":5,"Q08":5,"Q09":5,"Q10":5,"Q11":5,"Q12":4,"Q13":4,"Q14":5,"Q15":5,"Q16":5,"Q17":5,"Q18":5,"Q21":5,"Q22":5,"Q23":4,"Q24":4,"Q25":4,"Q30":4,"Q34":4,"Q39":4,"Q41":3,"Q42":4,"Q47":3,"Q49":5};
const header=["조사연도","지역","문항ID","세부행(0부터, 단일=-1)","문항·세부항목","집계방법","기록응답수","유효분모","응답학교수","평균수치","비교 표시값","최빈 보기","검증용 선택빈도(JSON)","선택률(JSON, %)","공개검토","기준편집본"];
function validateComparisons(matrix, national, regional, catalog, isNonAnswer, normalizeTime, regions, ordinal, header, automaticPolicy=null) {
 const fail=()=>{throw Error("EDITED_SNAPSHOT_COMPARISON_INVALID")};
 const defs=Object.keys(catalog).filter(q=>!["Q31","Q50","Q51"].includes(q)).flatMap(q=>{const m=catalog[q];return Array.from({length:m.kind==="grid"?m.rows.length:1},(_,i)=>({q,i,row:m.kind==="grid"?i:-1,opts:m.kind==="grid"?m.columns:m.options,label:m.kind==="grid"?m.rows[i]:m.question,kind:m.kind==="time"?"time":m.kind==="multi"||q==="Q45"?"multi":ordinal[q]?"ordinal":"mode"}))});
 const scopes=["전국",...regions], totals=new Map(scopes.map(s=>[s,defs.map(d=>({n:0,schools:0,sum:0,c:d.opts.map(()=>0)}))]));
 for(const r of matrix.slice(1)){if(!regions.includes(r[1]))fail();for(let k=0;k<defs.length;k++){const d=defs[k],g=JSON.parse(r[26+Number(d.q.slice(1))])[d.i];for(const scope of ["전국",r[1]]){const t=totals.get(scope)[k];t.n+=g.n;t.schools+=g.n>0?1:0;if(d.kind==="time")t.sum+=g.sum;else g.c.forEach((v,i)=>t.c[i]+=v)}}}
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const lookup=new Map(), key=(scope,q,row)=>[scope,q,row].join("|");
 if(automaticPolicy===null){
 if(!Array.isArray(national)||!Array.isArray(regional)||!same(national[0],header)||!same(regional[0],header)||national.length!==defs.length+1||regional.length!==defs.length*regions.length+1)fail();
 for(const [scope,tab] of [["national",national],["regional",regional]])for(const r of tab.slice(1)){if(!Array.isArray(r)||r.length!==16||r[0]!==2026||(scope==="national"?r[1]!=="전국":!regions.includes(r[1]))||lookup.has(key(r[1],r[2],r[3])))fail();lookup.set(key(r[1],r[2],r[3]),r)}
 }
 const round=(v,p)=>Math.round(v*10**p)/10**p, blank=v=>v===null||v==="", projection=[];
 for(const scope of scopes)for(let k=0;k<defs.length;k++){const d=defs[k],t=totals.get(scope)[k],r=lookup.get(key(scope,d.q,d.row));if(automaticPolicy===null&&(!r||r[4]!==d.label||r[6]!==t.n||r[8]!==t.schools))fail();
 let den=0,mean=null,display="",mode="",counts={},rates={};
 if(d.kind==="time"){den=t.n;if(den){mean=round(t.sum/den,6);const min=Math.round(t.sum/den);display=normalizeTime(d.q,String(Math.floor(min/60)).padStart(2,"0")+":"+String(min%60).padStart(2,"0"))}}
 else {const usable=d.opts.map((v,i)=>({v,i,n:t.c[i]})).filter(x=>x.v!=="기타"&&!isNonAnswer(x.v)&&(d.kind!=="ordinal"||x.i<ordinal[d.q]));den=d.kind==="multi"?t.n:usable.reduce((a,x)=>a+x.n,0);const max=Math.max(0,...usable.map(x=>x.n)),ties=usable.filter(x=>x.n===max&&max>0);mode=ties.map(x=>x.v).join(" / ");counts=Object.fromEntries(usable.map(x=>[x.v,x.n]));rates=Object.fromEntries(usable.map(x=>[x.v,den?round(100*x.n/den,4):null]));if(den&&d.kind==="ordinal"){const v=usable.reduce((a,x)=>a+(x.i+1)*x.n,0)/den;mean=round(v,6);display=d.opts[Math.round(v)-1]}else if(den&&ties.length)display=ties[0].v}
 if(automaticPolicy===null){
 if(r[7]!==den||(mean===null?!blank(r[9]):typeof r[9]!=="number"||Math.abs(r[9]-mean)>0.000001)||String(r[10]??"")!==display||String(r[11]??"")!==mode)fail();
 if(d.kind!=="time"){try{if(!same(JSON.parse(r[12]),counts)||!same(JSON.parse(r[13]),rates))fail()}catch{fail()}}else if(!blank(r[12])||!blank(r[13]))fail();
 }

 const status=den===0?"자료 없음":den<10||t.schools<5?"소표본·공개보류(잠정검토)":"집계완료·공개검토대기";if(automaticPolicy===null&&r[14]!==status)fail();
 // No new automatic publication policy: small cells stay withheld; explicit
 // owner review confirmation is required before this projection is stored.
 const autoRule=automaticPolicy?.comparisonRules?.[d.q];
 const autoAllowed=automaticPolicy===null||(Array.isArray(automaticPolicy.comparisonQuestionIds)&&automaticPolicy.comparisonQuestionIds.includes(d.q)&&autoRule?.temporalSafe===true&&Number.isSafeInteger(autoRule.minValid)&&autoRule.minValid>=10&&Number.isSafeInteger(autoRule.minSchools)&&autoRule.minSchools>=5&&den>=autoRule.minValid&&t.schools>=autoRule.minSchools&&(scope==="전국"||totals.get("전국")[k].schools-t.schools>=autoRule.minSchools));
 if(display&&status==="집계완료·공개검토대기"&&autoAllowed)projection.push({region:scope,questionId:d.q,row:d.row,kind:d.kind==="ordinal"?"ordinal_mean":d.kind==="time"?"time_mean":"most_frequent",value:display});
 }
 if(automaticPolicy===null&&lookup.size!==defs.length*scopes.length)fail();
 return projection;
}
// 복수선택 문항 상위 5개: 검토된 목록만 통과시킨다. 6위 이하 보기 이름·개수·비율은 받지 않는다.
function reviewedTopLabels(row, catalog, filter){
 if(catalog?.[row.questionId]?.kind!=='multi')return null;
 const list=row?.topLabels;
 if(!Array.isArray(list)||list.length<1||list.length>5||!list.every(v=>typeof v==='string'&&v.length>0&&v.length<=180))return null;
 if(new Set(list).size!==list.length||list[0]!==row.value)return null;
 for(const v of list){const safe=filter([{questionId:row.questionId,row:row.row,values:[v]}])[0];if(!safe||safe.values.length!==1||safe.values[0]!==v)return null;}
 return [...list];
}
function comparisonItems(rows, region, catalog, filter, ordinal){
 const items={};if(!Array.isArray(rows))throw Error("INVALID_COMPARISON_RESPONSE");
 for(const r of rows){if(!r||!["전국",region].includes(r.region)||!["ordinal_mean","time_mean","most_frequent"].includes(r.kind)||!Object.hasOwn(catalog,r.questionId)||["Q31","Q50","Q51"].includes(r.questionId))continue;
 const c=catalog[r.questionId],kind=c.kind==="time"?"time_mean":c.kind==="multi"||r.questionId==="Q45"?"most_frequent":ordinal[r.questionId]?"ordinal_mean":"most_frequent";
 if(r.kind!==kind)continue;
 const safe=filter([{questionId:r.questionId,row:r.row,values:[r.value]}])[0];if(!safe||safe.values.length!==1||safe.values[0]!==r.value)continue;
 const scope=r.region==="전국"?"national":"regional",item=items[r.questionId]??(items[r.questionId]={});
 if(c.kind==="grid"){const dest=item[scope]??(item[scope]={kind:"grid",rows:[]});if(!dest.rows.some(x=>x.row===r.row))dest.rows.push({row:r.row,kind,value:r.value})}
 else {const top=kind==="most_frequent"?reviewedTopLabels(r,catalog,filter):null;item[scope]={kind,value:r.value,mean:kind==="most_frequent"?null:r.value,mode:kind==="most_frequent"?r.value:null,...(top?{topLabels:top}:{})};}
 }
 for(const item of Object.values(items))for(const v of Object.values(item))if(v.kind==="grid")v.rows.sort((a,b)=>a.row-b.row);
 return items;
}
export const validateGeography2026=(matrix,national,regional)=>validateComparisons(matrix,national,regional,catalog,isNonAnswer2026,normalizeSchoolTime2026,regions,ordinal,header);
export const safeGeography2026=(rows,region)=>comparisonItems(rows,region,catalog,filterEdited2026Results,ordinal);

// R4: exact existing aggregation formula, without human confirmation or sheet comparison tabs.
// Only the trusted, survey-version-specific scope policy may authorize an item.
export const projectAutomaticGeography2026=(matrix,policy)=>{if(!policy||policy.version!=='2.0')throw Error('OPEN_COURT_COMPARISON_SCOPE');return validateComparisons(matrix,null,null,catalog,isNonAnswer2026,normalizeSchoolTime2026,regions,ordinal,header,policy);};
