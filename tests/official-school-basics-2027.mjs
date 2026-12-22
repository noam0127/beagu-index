import {auditOfficialSchoolBasics,verifyCatalog} from '../scripts/audit-official-school-basics.mjs';
import fs from 'node:fs';
function tests(){
 const d={count:3,rows:[["7000001","A","경기","X","공립"],["7000002","B","경기","X","공립"],["9900001","C","재외한국학교","Y",null]]};
 const b={source_year:2026,columns:["school_id","student_count","certified_teacher_total","certified_male_count","second_grade_count"],rows:[["7000001",100,10,0,2]]};
 let n=0;const check=(v,m)=>{if(!v)throw Error(m);n++};
 const reject=(f,m)=>{let yes=false;try{f()}catch{yes=true}check(yes,m)};
 const r=auditOfficialSchoolBasics(d,b);
 check(r.roster===3&&r.matched===1&&r.missing===2,"counts");
 check(r.fields[2].zero===1&&r.fields[2].missing===2,"zero vs missing");
 check(r.regions.find(x=>x.region==="재외한국학교").matched===0,"overseas");
 reject(()=>auditOfficialSchoolBasics({...d,rows:[...d.rows,d.rows[0]],count:4},b),"duplicate directory");
 reject(()=>auditOfficialSchoolBasics(d,{...b,rows:[...b.rows,b.rows[0]]}),"duplicate source");
 reject(()=>auditOfficialSchoolBasics(d,{...b,rows:[["7000003",100,10,1,1]]}),"unknown school");
 reject(()=>auditOfficialSchoolBasics(d,{...b,rows:[["9900001",100,10,1,1]]}),"overseas");
 reject(()=>auditOfficialSchoolBasics(d,{...b,rows:[["7000001",100,10,11,1]]}),"subset");
 reject(()=>auditOfficialSchoolBasics(d,{...b,rows:[["7000001",100,10,1,11]]}),"subset 2");
 reject(()=>auditOfficialSchoolBasics(d,{...b,rows:[["7000001",100,null,0,1]]}),"denominator");
 reject(()=>auditOfficialSchoolBasics(d,{...b,rows:[["7000001",-1,10,1,1]]}),"negative");
 reject(()=>auditOfficialSchoolBasics(d,{...b,source_year:2025}),"wrong year");
 check(auditOfficialSchoolBasics(d,{...b,rows:[["7000001",null,10,null,0]]}).fields[0].missing===3,"null");
 return n;
}
verifyCatalog(JSON.parse(fs.readFileSync('docs/research/official-school-data-catalog-20261212.json','utf8')));
console.log('official school basics: '+tests()+' cases passed');
