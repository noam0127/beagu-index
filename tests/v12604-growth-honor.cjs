/* R3 regression checks only. Run with Node, no new dependencies. */
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({});for(const name of ["js/beagu-honor-core-v12310.js","js/beagu-growth-badges-v12604.js","js/beagu-growth-projection-v12604.js","js/beagu-growth-honor-v12604.js"])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name),'utf8'),ctx);
const count=(function verify(api){
 const regions=["서울","부산","대구","인천","광주","대전","울산","세종","경기","강원","충북","충남","전북","전남","경북","경남","제주"];
 const years=[2023,2024,2025,2026];
 function fixture(){
 const rows=regions.map((region,i)=>({schoolId:String(1000000+i),region,visibility:"public"}));
 const expected={schoolIds:rows.map(r=>r.schoolId),directoryRevision:"d1",snapshotId:"s1"};
 const counts=metric=>({scope:"verified_complete_school_counts_v1",metric,directoryRevision:"d1",snapshotId:"s1",rows:rows.map((r,i)=>({school_id:r.schoolId,[metric]:i===0?100:i===1?90:0}))});
 const aggregate={expected,directory:{scope:"current_complete_school_visibility_v1",revision:"d1",rows},views:counts("views"),likes:counts("likes")};
 const schools=rows.map((r,i)=>({schoolId:r.schoolId,name:"학교"+i,level:2,scope:"verified_complete_visible_years",years:i===0?[2026]:i===2?[2023]:[]}));
 const payload={scope:"verified_complete_school_universe",policy:{level:2,completedOrActiveYears:years,visibleYears:years},schools,gameSnapshot:{scope:"verified_complete",categories:{total:[{schoolId:"1000000",rank:1}],volleyFastest:[],volleyScore:[],runScore:[]}}};
 return {payload,aggregate};
 }
 let n=0;const check=(label,ok)=>{if(!ok)throw Error(label);n++;};
 const f=fixture(),b=api.build(f.payload,f.aggregate),one=b.forSchool("1000000");
 check("sum exact",one.score===24&&one.baseHonorScore===12.25&&one.growthPoints===11.75);
 check("trophy only",one.gamePoints===2.25);check("unchanged source",!Object.hasOwn(f.payload.schools[0],"score"));
 check("new score included",b.forSchool("1000001").score===10.75);
 check("survey unaffected",b.forSchool("1000002").score===10);
 check("zero known",b.forSchool("1000003").rank===null&&b.forSchool("1000003").score===0);
 check("unknown school",b.forSchool("9999999")===null);
 check("rank reordered",b.ranking.map(x=>x.schoolId).join(",")==="1000000,1000001,1000002");
 check("idempotent",api.build(f.payload,f.aggregate).forSchool("1000000").score===one.score);
 check("input raw game total ignored",(f.payload.schools[0].game_points=999999,api.build(f.payload,f.aggregate).forSchool("1000000").score===one.score));
 const bad=[["partial universe",x=>x.payload.schools.pop()],["duplicate universe",x=>x.payload.schools[2]=x.payload.schools[1]],["compact source",x=>x.payload.scope="verified_honor_compact_v1"],["wrong level",x=>x.payload.policy.level=1],["incomplete visible years",x=>x.payload.policy.visibleYears=[2023,2024,2025]],["invalid game snapshot",x=>x.payload.gameSnapshot.scope="partial"],["missing growth counts",x=>x.aggregate.views.rows.pop()],["withdrawn in school universe",x=>x.aggregate.directory.rows[0].visibility="withdrawn"],["game rank outside universe",x=>x.payload.gameSnapshot.categories.total[0].schoolId="9999999"],["wrong level record",x=>x.payload.schools[0].level=1]];
 for(const [label,mut] of bad){const x=fixture();mut(x);check(label,api.build(x.payload,x.aggregate)===null);}
 const t=fixture();t.payload.schools[3].years=[2023];const tb=api.build(t.payload,t.aggregate);check("shared honor rank",tb.forSchool("1000002").rank===3&&tb.forSchool("1000003").rank===3&&tb.forSchool("1000001").rank===2);
 check("names",api.labels.game==="게임 누적점수"&&api.labels.honor==="학교 명예점수"&&api.labels.trophy==="게임 트로피 가산점");
 return n;
})(ctx.BeaguGrowthHonor);console.log('R3 passed: '+count);
