/* #596: public-only school mean / administrative drilldown data layer. No network, tokens or protected data. Historical geography remains explicitly unverified. */
function createPublicMetricIndex(directory,basics,history,admin) {
  "use strict";
  const validId=id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id);
  const int=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
  const pct=n=>typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=100;
  const verified=new Set(["VERIFIED_LEGACY_RESTORATION","EXISTING_PUBLIC_VALUE_PRESERVED","VETTED_2025_EMPIRICAL_PERCENTILE"]);
  const metrics=Object.freeze({student_count:"명",teacher_total:"명",male_teacher_ratio:"%",second_grade_teacher_ratio:"%",beagu_percentile:"%"});
  // Formula metadata is allowlisted alongside the existing public metric definitions.
  // No new source values or protected metrics are exposed.
  const definitions=Object.freeze({
    student_count:Object.freeze({unit:"명",school_formula:"학교별 재학생 수",school_denominator:null,school_rounding:null,source:"학교알리미 2026",source_year:2026,source_as_of:null}),
    teacher_total:Object.freeze({unit:"명",school_formula:"학교별 초등 정교사 수",school_denominator:null,school_rounding:null,source:"학교알리미 2026",source_year:2026,source_as_of:null}),
    male_teacher_ratio:Object.freeze({unit:"%",school_formula:"남성 초등 정교사 수 ÷ 초등 정교사 수 × 100",school_denominator:"해당 학교의 초등 정교사 수",school_rounding:"학교별 비율을 소수 둘째 자리까지 반올림한 뒤 평균",source:"학교알리미 2026",source_year:2026,source_as_of:null}),
    second_grade_teacher_ratio:Object.freeze({unit:"%",school_formula:"2급 초등 정교사 수 ÷ 초등 정교사 수 × 100",school_denominator:"해당 학교의 초등 정교사 수",school_rounding:"학교별 비율을 소수 둘째 자리까지 반올림한 뒤 평균",source:"학교알리미 2026",source_year:2026,source_as_of:null})
  });
  function definition(metric,year){
    check(metric,year);
    return year===2026&&Object.hasOwn(definitions,metric)?definitions[metric]:null;
  }
  if(directory?.schema_version!==2||directory.source!=="public.schools"||!Array.isArray(directory.rows)||directory.count!==directory.rows.length)throw Error("INVALID_PUBLIC_DIRECTORY");
  if(basics?.version!=="schoolinfo-2026-certified-v1"||basics.source_year!==2026||!Array.isArray(basics.rows)||JSON.stringify(basics.columns)!==JSON.stringify(["school_id","student_count","certified_teacher_total","certified_male_count","second_grade_count"]))throw Error("INVALID_PUBLIC_BASICS");
  if(history?.publication_status!=="LV0_EXISTING_PUBLIC_SCOPE"||JSON.stringify(history.years)!=="[2023,2024,2025]"||!Array.isArray(history.rows))throw Error("INVALID_PUBLIC_HISTORY");
  if(admin===undefined)admin=null;
  const schools=new Map(),facts=new Map(),past=new Map(),address=new Map();
  // The address file is a public, date-bound projection, not raw street addresses or a legal boundary register.
  const fields=(x,allowed)=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).every(k=>allowed.includes(k));
  const plain=s=>typeof s==="string"&&s.trim()===s&&s.length>0&&s.length<=150;
  // PostgreSQL UTC timestamps may have six fractional digits and +00; normalize before parsing (including WebKit).
  const utcMillis=s=>{
    const m=typeof s==="string"&&s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(?:Z|\+00(?::00)?)$/);
    if(!m)return NaN;
    const iso=m[1]+"T"+m[2]+"."+(m[3]||"").padEnd(3,"0").slice(0,3)+"Z",n=Date.parse(iso);
    return Number.isFinite(n)&&new Date(n).toISOString()===iso?n:NaN;
  };
  const provinceCodes=Object.freeze({"서울특별시":["서울"],"부산광역시":["부산"],"대구광역시":["대구"],"인천광역시":["인천"],"대전광역시":["대전"],"울산광역시":["울산"],"세종특별자치시":["세종"],"경기도":["경기"],"강원특별자치도":["강원"],"충청북도":["충북"],"충청남도":["충남"],"전북특별자치도":["전북"],"경상북도":["경북"],"경상남도":["경남"],"제주특별자치도":["제주"],"전남광주통합특별시":["전남","광주"]});
  // The following consistency check is NOT proof of historical/legal geography.
  // A partial address snapshot is independent of education-office names. Never infer a district from an office.
  if(admin!==null){
    if(!fields(admin,["schema_version","source","source_year","scope","directory_generated_at","retrieved_at","retrievals","coverage","groups","notes"])||admin.schema_version!==1||admin.source!=="public.schools.address"||admin.source_year!==2026||admin.scope!=="PILOT_PARTIAL"||!Number.isFinite(utcMillis(admin.retrieved_at))||!Number.isFinite(utcMillis(directory.generated_at))||admin.directory_generated_at!==directory.generated_at||!Array.isArray(admin.groups)||!admin.groups.length||!Array.isArray(admin.coverage)||!Array.isArray(admin.retrievals)||!admin.retrievals.length||admin.retrievals.some(t=>!Number.isFinite(utcMillis(t))||utcMillis(t)>utcMillis(admin.retrieved_at))||Math.max(...admin.retrievals.map(utcMillis))!==utcMillis(admin.retrieved_at)||admin.notes!==undefined&&(!Array.isArray(admin.notes)||admin.notes.some(n=>typeof n!=="string")))throw Error("INVALID_ADMIN_SNAPSHOT");
    const groupKeys=new Set(),provinceCounts=new Map(),declared=new Set();
    for(const g of admin.groups){
      if(!Array.isArray(g)||g.length!==3||!Object.hasOwn(provinceCodes,g[0])||!plain(g[1])||!Array.isArray(g[2])||!g[2].length||groupKeys.has(JSON.stringify(g.slice(0,2))))throw Error("INVALID_ADMIN_GROUP");
      groupKeys.add(JSON.stringify(g.slice(0,2)));provinceCounts.set(g[0],(provinceCounts.get(g[0])||0)+g[2].length);
      for(const id of g[2]){
        if(!validId(id)||address.has(id))throw Error("INVALID_ADMIN_ID");
        address.set(id,{province:g[0],district:g[1]});
      }
    }
    for(const row of admin.coverage){
      if(!fields(row,["province","source_count","mapped_directory_count","excluded_districts"])||!Object.hasOwn(provinceCodes,row.province)||declared.has(row.province)||!int(row.source_count,directory.count)||!int(row.mapped_directory_count,row.source_count)||row.mapped_directory_count!==(provinceCounts.get(row.province)||0)||row.excluded_districts!==undefined&&(!Array.isArray(row.excluded_districts)||row.excluded_districts.some(n=>!plain(n))))throw Error("INVALID_ADMIN_COVERAGE");
      declared.add(row.province);
    }
    if([...provinceCounts.keys()].some(p=>!declared.has(p)))throw Error("INVALID_ADMIN_COVERAGE");
  }
  // Audit 2026-11-18: Changwon's Masan/Jinhae survey centers are not independent legal offices.
  const legalOffice=o=>["창원교육지원청(마산센터)","창원교육지원청(진해센터)"].includes(o)?"창원교육지원청":o;
  for(const row of directory.rows){
    if(!Array.isArray(row)||row.length!==5)throw Error("INVALID_DIRECTORY_ROW");
    const [id,name,province,office]=row;
    if(!validId(id)||schools.has(id)||typeof name!=="string"||!name.trim())throw Error("INVALID_DIRECTORY_ROW");
    const sourceOffice=typeof office==="string"&&office.trim()?office.trim():null,a=address.get(id);
    schools.set(id,Object.freeze({id,name,province:typeof province==="string"&&province.trim()?province.trim():null,office:legalOffice(sourceOffice),sourceOffice,adminProvince:a?.province??null,district:a?.district??null}));
  }
  // Address mapping is tied to the precise directory edition, not merely its year.
  for(const [id,a] of address){
    if(!schools.has(id))throw Error("INVALID_ADMIN_ORPHAN_ID");
    if(!provinceCodes[a.province].includes(schools.get(id).province))throw Error("INVALID_ADMIN_PROVINCE_MAPPING");
  }
  const directoryAt=directory.generated_at??null,addressAt=admin?.retrieved_at??null,addressScope=admin?.scope??null;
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
  const mappedCount=Array.from(schools.values()).filter(s=>s.adminProvince&&s.district).length;
  function list({metric,year,province=null,office=null,district=null,level="province",kind="edu"}={}){
    check(metric,year);
    // Historical school values may exist, but no verified historical population/boundary is connected.
    // Keep the data-layer guard as well as the UI guard; never silently group old results by today's directory.
    if(year!==2026||metric==='beagu_percentile')throw Error('UNVERIFIED_METRIC_SCOPE');
    const isAdmin=kind==="admin",lowerLevel=isAdmin?"district":"office",lower=isAdmin?district:office;
    if(!["edu","admin"].includes(kind)||isAdmin&&office!==null||!isAdmin&&district!==null||
       !["province",lowerLevel,"school"].includes(level)||lower!==null&&province===null||level===lowerLevel&&(province===null||lower!==null)||level==="province"&&(province!==null||lower!==null)||level==="school"&&(province===null||lower===null))throw Error("INVALID_SCOPE");
    if(isAdmin&&(admin===null||year!==2026))throw Error("ADMIN_SNAPSHOT_UNAVAILABLE");
    const groups=new Map();let total=0,valid=0,sum=0;
    for(const s of schools.values()){
      const p=isAdmin?s.adminProvince:s.province,l=isAdmin?s.district:s.office;
      if(isAdmin&&(!p||!l))continue;
      if(province!==null&&p!==province||lower!==null&&l!==lower)continue;
      const label=level==="province"?p:level===lowerLevel?l:s.name;
      const key=level==="school"?s.id:label;
      if(!groups.has(key))groups.set(key,{key,label:label??"관할 미확인",total:0,valid:0,sum:0});
      const g=groups.get(key),v=value(s.id,metric,year);
      total++;g.total++;
      if(v!==null){valid++;sum+=v;g.valid++;g.sum+=v;}
    }
    const rows=Array.from(groups.values(),g=>({key:g.key,label:g.label,total:g.total,valid:g.valid,without_value:g.total-g.valid,mean:g.valid?g.sum/g.valid:null})).sort((a,b)=>a.label.localeCompare(b.label,"ko")||String(a.key).localeCompare(String(b.key)));
    return {metric,year,kind,unit:metrics[metric],total,valid,without_value:total-valid,mean:valid?sum/valid:null,rows,definition:definition(metric,year),method:"EQUAL_SCHOOL_WEIGHT",geography_basis:isAdmin?"PUBLIC_ADDRESS_SNAPSHOT":"PUBLIC_DIRECTORY_SNAPSHOT",directory_at:directoryAt,metric_source_year:2026,metric_source_as_of:null,historical_geography_verified:false,teacher_basis:"CERTIFIED_TEACHERS_ONLY",address_at:isAdmin?addressAt:null,address_scope:isAdmin?addressScope:null,address_mapped:isAdmin?mappedCount:null,address_excluded:isAdmin?schools.size-mappedCount:null};
  }
  return Object.freeze({value,list,definition,school:id=>schools.get(id)??null,metrics,adminAvailable:admin!==null&&mappedCount>0});
}
if(typeof module==='object'&&module.exports)module.exports=createPublicMetricIndex;
else if(typeof window!=='undefined')window.BeaguCreatePublicMetricIndex=createPublicMetricIndex;
