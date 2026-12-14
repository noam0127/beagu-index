// DEV-0713: match public school names and education-office jurisdiction, not legal addresses.
const aliases=Object.freeze({
 서울:['서울특별시','서울'],부산:['부산광역시','부산'],대구:['대구광역시','대구'],인천:['인천광역시','인천'],광주:['광주광역시','광주'],대전:['대전광역시','대전'],울산:['울산광역시','울산'],세종:['세종특별자치시','세종'],경기:['경기도','경기'],강원:['강원특별자치도','강원도','강원'],충북:['충청북도','충북'],충남:['충청남도','충남'],전북:['전북특별자치도','전라북도','전북'],전남:['전라남도','전남'],경북:['경상북도','경북'],경남:['경상남도','경남'],제주:['제주특별자치도','제주도','제주'],재외한국학교:['재외한국학교']
});
const aliasEntries=Object.entries(aliases).flatMap(([region,names])=>names.map(name=>({region,name}))).sort((a,b)=>b.name.length-a.name.length);
const normalize=v=>String(v??'').normalize('NFKC').toLocaleLowerCase('ko-KR').trim();
export const compactName=v=>normalize(v).replace(/\s+/g,'');
export const schoolBase=v=>compactName(v).replace(/(?:초등학교|초)$/u,'');
function provincePrefix(q){return aliasEntries.find(a=>q.startsWith(a.name))}
export function splitSchoolScope(input){
 const q=normalize(input).replace(/\s+/g,' ');
 const first=q.indexOf(' ');
 if(first>0){const province=aliasEntries.find(a=>a.name===q.slice(0,first));if(province)return {region:province.region,term:q.slice(first+1).trim()}}
 return {region:null,term:q};
}
export function matchDirectoryRegion(row,input){
 const q=compactName(input);
 if(!q)return false;
 const region=compactName(row.region),office=compactName(row.district);
 const p=provincePrefix(q);
 // Province filter is exact. Office name aliases are exact, never administrative-dong guesses.
 if(p&&region!==p.region)return false;
 if(p&&q===p.name)return true;
 if(!p&&q===region)return true;
 if(!office)return false;
 if(q===office)return true;
 const officePrefix=provincePrefix(office);
 const localOffice=(officePrefix?.region===region?office.slice(officePrefix.name.length):office).replace(/교육지원청$/u,'');
 const localQuery=(p?q.slice(p.name.length):q).replace(/교육지원청$/u,'');
 return !!localQuery&&localQuery===localOffice;
}
export function directoryMatches(rows,input,field){
 const q=compactName(input);
 if(!q||q.length>80||!['school','region'].includes(field))return [];
 if(field==='region')return rows.filter(row=>matchDirectoryRegion(row,input));
 const {region,term}=splitSchoolScope(input),needle=compactName(term);
 if(!needle)return [];
 const found=rows.filter(row=>(!region||row.region===region)&&compactName(row.name).includes(needle));
 const exact=schoolBase(term);
 return found.sort((a,b)=>Number(schoolBase(b.name)===exact)-Number(schoolBase(a.name)===exact));
}
export function exactDirectorySchools(rows,input){
 const {region,term}=splitSchoolScope(input),key=schoolBase(term);
 if(!key)return [];
 return rows.filter(row=>(!region||row.region===region)&&schoolBase(row.name)===key);
}
