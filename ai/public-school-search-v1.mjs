// v1.13.00 candidate: pure, read-only public directory search. No database or credentials.
export function createSchoolSearch(directory){
 const allowed=new Set(["서울","부산","대구","인천","광주","대전","울산","세종","경기","강원","충북","충남","전북","전남","경북","경남","제주"]);
 if(directory?.schema_version!==2||directory.source!=="public.schools"||!Array.isArray(directory.rows)||directory.rows.length!==directory.count||directory.rows.length>10000||!Number.isFinite(Date.parse(directory.generated_at)))throw Error("INVALID_DIRECTORY");
 const ids=new Set(), schools=[];
 for(const row of directory.rows){
  if(!Array.isArray(row)||row.length!==5)throw Error("INVALID_ROW");
  const [id,name,region,office,type]=row;
  if(region==="재외한국학교")continue;
  if(!allowed.has(region)||typeof id!=="string"||!(/^(?:[0-9]{7}|[A-Z][0-9]{6})$/).test(id)||typeof name!=="string"||!name||name.length>100||typeof office!=="string"||office.length>120||!["국립","공립","사립"].includes(type)||ids.has(id))throw Error("INVALID_ROW");
  ids.add(id);schools.push({id,name,region,office,type});
 }
 const normalize=s=>s.normalize("NFKC").trim().replace(/\s+/g," ");
 const aliases={"서울특별시":"서울","부산광역시":"부산","대구광역시":"대구","인천광역시":"인천","광주광역시":"광주","대전광역시":"대전","울산광역시":"울산","세종특별자치시":"세종","경기도":"경기","강원특별자치도":"강원","강원도":"강원","충청북도":"충북","충청남도":"충남","전북특별자치도":"전북","전라북도":"전북","전라남도":"전남","경상북도":"경북","경상남도":"경남","제주특별자치도":"제주","제주도":"제주"};
 const filler=new Set(["초등학교","학교","초등학교를","학교를","초등학교가","학교가","찾아줘","찾아주세요","검색","검색해줘","검색해주세요","알려줘","알려주세요","보여줘","보여주세요","어디","어디야","어디에","있는","목록","추천해줘","추천해주세요","주세요","좀"]);
 const response=(status,body)=>({status,body});
 return function search({query,limit=10,scope="public"}={}){
  if(scope!=="public")return response(403,{error:"PUBLIC_SCOPE_ONLY"});
  if(typeof query!=="string"||query.length>120||!Number.isInteger(limit)||limit<1||limit>20)return response(400,{error:"INVALID_QUERY"});
  const q=normalize(query);
  if(!q||/[^\p{L}\p{N}\s.,?!·-]/u.test(q))return response(400,{error:"INVALID_QUERY"});
  if(/교직문화|배구지수|백분위|점수|순위|만족|업무|관리자|교장|교감|출퇴근|출근|퇴근|학생수|학생 수|교원수|교원 수|좋은|좋은데|평판|설문|응답|202[3-6]|추천|통근|거리|근처|가까운|행복|워라밸/.test(q))return response(422,{error:"UNSUPPORTED_CRITERIA",message:"현재 공개 학교명·지역·교육지원청·설립유형 검색만 지원합니다."});
  const terms=q.replace(/[.,?!·]/g," ").split(/\s+/).filter(Boolean).map(w=>w.replace(/(?:에서|에 있는|의)$/,"")).map(w=>aliases[w]||w).filter(w=>!filler.has(w));
  if(!terms.length||terms.length>8)return response(400,{error:"SPECIFY_SCHOOL_OR_REGION"});
  const matching=schools.filter(s=>terms.every(t=>allowed.has(t)?s.region===t:["국립","공립","사립"].includes(t)?s.type===t:[s.name,s.office,s.id].some(v=>normalize(v).includes(t))));
  matching.sort((a,b)=>a.name.localeCompare(b.name,"ko")||a.id.localeCompare(b.id));
  return response(200,{schema:"beagu-public-school-search-v1",scope:"public",source:"public.schools",source_generated_at:directory.generated_at,match_count:matching.length,results:matching.slice(0,limit),survey_data_included:false,notice:"학교 기본 명부 검색이며 교직문화 평가 또는 추천이 아닙니다."});
 };
}
