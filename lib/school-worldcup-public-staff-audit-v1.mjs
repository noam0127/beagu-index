// Research-only aggregate audit. S and B namespaces are not interchangeable.
export function auditSchoolStaff(s){
  const required={
    identity:["공시코드","학교명","시도교육청","교육지원청","지역","설립구분","분교","폐교","휴교"],
    staff:["교원총계","남교원","여교원","휴직교원"],
    state:["공시교원자료상태"],
    rawIdentity:["정보공시 학교코드","학교명","학교급코드","설립구분","제외여부","제외사유"],
    rawStaff:["총계(남)","총계(여)","총계(휴직교원)","총계(계)"]
  };
  for(const [k,h] of Object.entries(required)){
    const a=s[k];if(!a||!Array.isArray(a.values)||!a.values.length||!Array.isArray(a.values[0])||!h.every((x,i)=>a.values[0][i]===x)||a.values[0].length!==h.length)throw Error("header mismatch "+k);
    if(typeof a.modified!=="string"||!a.modified||!Number.isSafeInteger(a.firstRow)||a.firstRow!==1||!Number.isSafeInteger(a.lastRow)||a.lastRow<a.values.length)throw Error("missing range evidence "+k);
  }
  for(const keys of [["identity","staff","state"],["rawIdentity","rawStaff"]]){
    const base=s[keys[0]];
    for(const k of keys)if(s[k].modified!==base.modified||s[k].lastRow!==base.lastRow||s[k].values.length!==base.values.length)throw Error("unaligned snapshot "+k);
  }
  const a=s.identity.values.slice(1), b=s.staff.values.slice(1),c=s.state.values.slice(1),d=s.rawIdentity.values.slice(1),e=s.rawStaff.values.slice(1);
  const index=rows=>{const byCode=new Map();let invalid=0;for(let i=0;i<rows.length;i++){const code=rows[i]?.[0];if(typeof code!=="string"||!/^S\d{9}$/.test(code)){invalid++;continue;}if(!byCode.has(code))byCode.set(code,[]);byCode.get(code).push(i);}return {byCode,invalid};};
  const left=index(a),right=index(d);
  const num=x=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0;
  const validFlag=x=>x==="Y"||x==="N";
  const report={mergedRows:a.length,rawRows:d.length,mergedUnique:left.byCode.size,rawUnique:right.byCode.size,invalidCodes:{merged:left.invalid,raw:right.invalid},duplicateCodes:{merged:[...left.byCode.values()].filter(x=>x.length>1).length,raw:[...right.byCode.values()].filter(x=>x.length>1).length},onlyMerged:0,onlyRaw:0,duplicateConflict:0,identityMismatch:0,sourceStateMismatch:0,comparable:0,equalAll:0,mismatchAll:0,invalidCounts:0,mismatch:{total:0,male:0,female:0,leave:0},unlinkedStatus:{closedOnly:0,suspendedOnly:0,both:0,neither:0,unknown:0},matchedButInactive:0,matchedWithoutRaw:0};
  for(const [id,li] of left.byCode){
    const ri=right.byCode.get(id);
    if(!ri){
      report.onlyMerged++;
      if(li.length!==1){report.duplicateConflict++;continue;}
      const i=li[0],x=a[i][7],y=a[i][8];
      if(c[i]?.[0]==="MATCHED")report.matchedWithoutRaw++;
      const k=!validFlag(x)||!validFlag(y)?"unknown":x==="Y"?(y==="Y"?"both":"closedOnly"):(y==="Y"?"suspendedOnly":"neither");
      report.unlinkedStatus[k]++;continue;
    }
    if(li.length!==1||ri.length!==1){report.duplicateConflict++;continue;}
    const i=li[0],j=ri[0];
    if(typeof a[i][1]!=="string"||!a[i][1].trim()||a[i][1]!==d[j][1]||a[i][5]!==d[j][3]){report.identityMismatch++;continue;}
    if(c[i]?.[0]!=="MATCHED"||d[j][4]!=="N"||!(d[j][2]===2||d[j][2]==="2")){report.sourceStateMismatch++;continue;}
    if(a[i][7]==="Y"||a[i][8]==="Y")report.matchedButInactive++;
    const x=b[i],z=e[j],y=[z?.[3],z?.[0],z?.[1],z?.[2]];
    if(!Array.isArray(x)||x.length!==4||!Array.isArray(z)||z.length!==4||![...x,...y].every(num)){report.invalidCounts++;continue;}
    report.comparable++;
    const diff=x.map((v,k)=>v!==y[k]);
    if(diff.some(Boolean)){report.mismatchAll++;["total","male","female","leave"].forEach((k,i)=>report.mismatch[k]+=Number(diff[i]));}else report.equalAll++;
  }
  for(const id of right.byCode.keys())if(!left.byCode.has(id))report.onlyRaw++;
  return {...report,matchingRate:report.comparable?report.equalAll/report.comparable:null,schoolPopulationConfirmed:false,historicalIdentityConfirmed:false,independentOfficialVerification:false,approvedMembership:null};
}
