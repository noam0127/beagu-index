/* #596: public-only school mean / administrative drilldown data layer. No network, tokens or protected data. Historical geography remains explicitly unverified. */
function createPublicMetricIndex(directory,basics,history) {
  "use strict";
  const validId=id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id);
  const int=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
  const pct=n=>typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=100;
  const verified=new Set(["VERIFIED_LEGACY_RESTORATION","EXISTING_PUBLIC_VALUE_PRESERVED","VETTED_2025_EMPIRICAL_PERCENTILE"]);
  const metrics=Object.freeze({student_count:"명",teacher_total:"명",male_teacher_ratio:"%",second_grade_teacher_ratio:"%",beagu_percentile:"%"});
  if(directory?.schema_version!==2||directory.source!=="public.schools"||!Array.isArray(directory.rows)||directory.count!==directory.rows.length)throw Error("INVALID_PUBLIC_DIRECTORY");
  if(basics?.version!=="schoolinfo-2026-certified-v1"||basics.source_year!==2026||!Array.isArray(basics.rows)||JSON.stringify(basics.columns)!==JSON.stringify(["school_id","student_count","certified_teacher_total","certified_male_count","second_grade_count"]))throw Error("INVALID_PUBLIC_BASICS");
  if(history?.publication_status!=="LV0_EXISTING_PUBLIC_SCOPE"||JSON.stringify(history.years)!=="[2023,2024,2025]"||!Array.isArray(history.rows))throw Error("INVALID_PUBLIC_HISTORY");
  const schools=new Map(),facts=new Map(),past=new Map();
  for(const row of directory.rows){
    if(!Array.isArray(row)||row.length!==5)throw Error("INVALID_DIRECTORY_ROW");
    const [id,name,province,office]=row;
    if(!validId(id)||schools.has(id)||typeof name!=="string"||!name.trim())throw Error("INVALID_DIRECTORY_ROW");
    schools.set(id,Object.freeze({id,name,province:typeof province==="string"&&province.trim()?province.trim():null,office:typeof office==="string"&&office.trim()?office.trim():null}));
  }
  for(const row of basics.rows){
    if(!Array.isArray(row)||row.length!==5)throw Error("INVALID_BASICS_ROW");
    const [id,n,t,m,s]=row;
    if(!validId(id)||facts.has(id)||!int(n,100000)||!int(t,10000)||t===0||!int(m,t)||!int(s,t))throw Error("INVALID_BASICS_ROW");
    facts.set(id,Object.freeze({student_count:n,teacher_total:t,male_teacher_ratio:Math.round(m*10000/t)/100,second_grade_teacher_ratio:Math.round(s*10000/t)/100}));
  }
  for(const row of history.rows){
    if(!validId(row?.school_id)||past.has(row.school_id)||!Array.isArray(row.percentiles)||row.percentiles.length!==3||!Array.isArray(row.statuses)||row.statuses.length!==3)throw Error("INVALID_HISTORY_ROW");
    past.set(row.school_id,Object.freeze(row.percentiles.map((v,i)=>pct(v)&&verified.has(row.statuses[i])?v:null)));
  }
  function check(metric,year){
    if(!Object.prototype.hasOwnProperty.call(metrics,metric)||![2023,2024,2025,2026].includes(year))throw Error("UNSUPPORTED_PUBLIC_METRIC_YEAR");
  }
  function value(id,metric,year){
    check(metric,year);
    if(!schools.has(id))return null;
    if(metric==="beagu_percentile")return year<=2025?past.get(id)?.[year-2023]??null:null;
    return year===2026?facts.get(id)?.[metric]??null:null;
  }
  function list({metric,year,province=null,office=null,level="province"}={}){
    check(metric,year);
    if(!["province","office","school"].includes(level)||office!==null&&province===null||level==="office"&&province===null||level==="province"&&(province!==null||office!==null)||level==="school"&&(province===null||office===null))throw Error("INVALID_SCOPE");
    const groups=new Map();let total=0,valid=0,sum=0;
    for(const s of schools.values()){
      if(province!==null&&s.province!==province||office!==null&&s.office!==office)continue;
      const label=level==="province"?s.province:level==="office"?s.office:s.name;
      const key=level==="school"?s.id:label;
      if(!groups.has(key))groups.set(key,{key,label:label??"관할 미확인",total:0,valid:0,sum:0});
      const g=groups.get(key),v=value(s.id,metric,year);
      total++;g.total++;
      if(v!==null){valid++;sum+=v;g.valid++;g.sum+=v;}
    }
    const rows=Array.from(groups.values(),g=>({key:g.key,label:g.label,total:g.total,valid:g.valid,mean:g.valid?g.sum/g.valid:null})).sort((a,b)=>a.label.localeCompare(b.label,"ko")||String(a.key).localeCompare(String(b.key)));
    return {metric,year,unit:metrics[metric],total,valid,mean:valid?sum/valid:null,rows,method:"EQUAL_SCHOOL_WEIGHT",geography_basis:"PUBLIC_DIRECTORY_SNAPSHOT",directory_at:directory.generated_at??null,historical_geography_verified:false,teacher_basis:"CERTIFIED_TEACHERS_ONLY"};
  }
  return Object.freeze({value,list,school:id=>schools.get(id)??null,metrics});
}
if(typeof module==='object'&&module.exports)module.exports=createPublicMetricIndex;
else if(typeof window!=='undefined')window.BeaguCreatePublicMetricIndex=createPublicMetricIndex;
