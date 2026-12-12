/* DEV-0723: public identity search and minimal existing authorized type projection. No server authorization or official aggregation. */
export function validSchoolId(id){return typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id)}

export function validType(type){return typeof type==='string'&&/^[EI][SN][TF][JP]$/.test(type)}

export function normalize(value){return String(value??'').normalize('NFKC').toLowerCase().replace(/\s+/g,'')}

export function parseDirectory(body,now=Date.now()){
 const age=now-Date.parse(body?.generated_at??'');
 if(body?.schema_version!==2||body.source!=='public.schools'||!Array.isArray(body.rows)||body.rows.length!==body.count||body.count<6000||body.count>15000||!Number.isFinite(age)||age< -7200000||age>604800000)throw Error('INVALID_DIRECTORY');
 const ids=new Set();return body.rows.map(row=>{
 if(!Array.isArray(row)||row.length!==5||!validSchoolId(row[0])||typeof row[1]!=='string'||!row[1].trim()||ids.has(row[0])||row.slice(2).some(v=>v!==null&&typeof v!=='string'))throw Error('INVALID_SCHOOL');
 ids.add(row[0]);const [id,name,sido,office]=row;return Object.freeze({id,name,region:[sido,office].filter(Boolean).join(' · ')});
 });
}

export function findSchools(schools,query){
 const q=normalize(query),words=String(query??'').trim().split(/\s+/).map(normalize).filter(Boolean);
 if(q.length<2||q.length>60)return [];
 const rank=s=>normalize(s.name)===q?0:normalize(s.name).startsWith(q)?1:normalize(s.name).includes(q)?2:3;
 return schools.filter(s=>{const full=normalize(s.region+s.name);return normalize(s.name).includes(q)||full.includes(q)||words.every(w=>full.includes(w))}).sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name,'ko')||a.region.localeCompare(b.region,'ko')||a.id.localeCompare(b.id)).slice(0,12);
}

export function parseAuthorizedTypes(body,ids){
 const result=new Map();
 if(body?.status!=='ready'||body.level!==2||typeof body.edition!=='string'||!/^2026:[1-9]\d*:[1-9]\d*$/.test(body.edition)||!body.values||typeof body.values!=='object')return result;
 for(const id of ids){if(!validSchoolId(id)||!Object.hasOwn(body.values,id))continue;const value=body.values[id];if(value?.status==='published'&&value.schoolId===id&&value.edition===body.edition&&value.year===2026&&validType(value.type))result.set(id,value.type)}
 return result;
}

export function answerType(answers){
 if(!Array.isArray(answers)||answers.length!==4||answers.some(a=>!Number.isInteger(a)||a<0||a>5))return null;
 const dirs=answers.map(a=>a<2?'A':a===3||a===4?'B':null);if(dirs.includes(null))return null;
 // Q14 relationship, Q15 decision, Q16 innovation, Q17 operation. Local interpretation only.
 return (dirs[0]==='A'?'I':'E')+(dirs[2]==='A'?'N':'S')+(dirs[1]==='A'?'F':'T')+(dirs[3]==='A'?'J':'P');
}
