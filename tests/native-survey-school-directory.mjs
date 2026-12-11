import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseSchoolDirectory,findSchool,searchSchools,schoolSelectionState,regularSubmissionPreflight} from '../preview/native-survey/school-directory.mjs';
const payload=JSON.parse(readFileSync(new URL('../data/public-compare-school-directory-v1.json',import.meta.url),'utf8'));
function tests(payload,check){
 const directory=parseSchoolDirectory(payload);
 check("all source rows preserved",directory.records.length===payload.count);
 check("no duplicate codes",new Set(directory.records.map(s=>s.id)).size===payload.count);
 check("date preserved",directory.generatedAt===payload.generated_at);
 for(const s of directory.records){check('exact identity '+s.id,findSchool(directory,s.id)?.name===s.name);}
 const same=searchSchools(directory,'삼성초등학교','',50);
 check('same school names separately listed',same.filter(s=>s.name==='삼성초등학교').length>=2&&new Set(same.map(s=>s.id)).size===same.length);
 check('region search',searchSchools(directory,'삼성초','경기',50).every(s=>s.region==='경기')&&searchSchools(directory,'삼성초','경기',50).length>0);
 check('multi-term search',searchSchools(directory,'경기 삼성초','',50).some(s=>s.region==='경기'&&s.name==='삼성초등학교'));
 const first=directory.records[0];
 check('exact code preferred',searchSchools(directory,first.id)[0]?.id===first.id);
 check('one-character search suppressed',searchSchools(directory,'초').length===0);
 check('no empty search',searchSchools(directory,' ').length===0);
 check('too many results blocked',searchSchools(directory,'초등학교','',51).length===0);
 check('limit respected',searchSchools(directory,'초등학교','',5).length===5);
 check('missing school',schoolSelectionState(directory,null).code==='school_required');
 check('unknown school',schoolSelectionState(directory,'ZZZZZZZ').code==='unknown_school');
 check('directory unavailable',schoolSelectionState(null,first.id).code==='directory_unavailable');
 check('valid school',schoolSelectionState(directory,first.id).ok===true);
 const pre=regularSubmissionPreflight({directory,selectedId:first.id});
 check('unverified source blocks',pre.canSubmit===false&&pre.issues.includes('source_settings_unverified'));
 check('always preview even verified',regularSubmissionPreflight({directory,selectedId:first.id,sourceSettingsVerified:true,unverifiedCount:0}).canSubmit===false);
 check('answer errors surfaced',regularSubmissionPreflight({directory,selectedId:first.id,answerErrors:{Q01:'invalid_choice'}}).issues.includes('invalid_answer_format'));
 check('missing school surfaced',regularSubmissionPreflight({directory,selectedId:null}).issues.includes('school_required'));
 for(const [label,invalid] of [['wrong count',{...payload,count:1}],['wrong schema',{...payload,schema_version:3}],['invalid date',{...payload,generated_at:'bad'}],['duplicate codes',{...payload,count:2,rows:[payload.rows[0],payload.rows[0]]}],['bad school code',{...payload,count:1,rows:[['bad', '학교','부산',null,null]]}],['missing region',{...payload,count:1,rows:[['1234567','학교',null,null,null]]}]]){
  let rejected=false;try{parseSchoolDirectory(invalid);}catch{rejected=true;}check(label,rejected);
 }
}
let total=0;tests(payload,(name,ok)=>{assert.ok(ok,name);total++;});console.log('PASS '+total+' directory/preflight assertions');
