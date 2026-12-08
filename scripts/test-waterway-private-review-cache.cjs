'use strict';
// Targeted regression: run with node scripts/test-waterway-private-review-cache.cjs.
// No network, source Sheets, credentials, or new CI runner required.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const state={now:1000000,props:new Map(),sheets:new Map(),logs:[],failReviewBody:false};
const makeSheet=name=>({
  name,headers:[],body:[],writes:0,capacity:100,
  getLastRow(){return this.body.length+1},
  getMaxRows(){return this.capacity},
  insertRowsAfter(_start,count){this.capacity+=count},
  getRange(row,_col,count,columns){
    const self=this;
    return {
      getDisplayValues(){return [self.headers.slice(0,columns)]},
      setValues(input){
        if(state.failReviewBody&&name==='2026_전문항_기타_검수대기'&&row===2)
          throw Error('simulated review write failure');
        self.writes++;
        if(row===1)self.headers=[...input[0]];
        else input.forEach((values,i)=>{self.body[row-2+i]=[...values]});
      },
      clearContent(){
        self.writes++;
        if(row>=2)self.body.splice(row-2,count);
      }
    };
  }
});
const master={
  getSheetByName:name=>state.sheets.get(name)||null,
  insertSheet:name=>{const sheet=makeSheet(name);state.sheets.set(name,sheet);return sheet}
};
const sandbox={
  Date:class extends Date {static now(){return state.now}},
  PropertiesService:{getScriptProperties:()=>({
    getProperty:key=>state.props.get(key)||null,
    setProperty:(key,value)=>state.props.set(key,value),
    deleteProperty:key=>state.props.delete(key)
  })},
  Utilities:{
    DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},
    computeDigest:(_alg,value)=>Array.from(crypto.createHash('sha256').update(value,'utf8').digest())
  },
  Logger:{log:msg=>state.logs.push(String(msg))}
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname,'beagu-2026-noon-sync.gs'),'utf8'),sandbox,{filename:'beagu-2026-noon-sync.gs'});
const run=(payload,reviewRows)=>sandbox.beagu26WritePrivateQuestionReviewSheets(master,payload,reviewRows);
const payload={schools:[{school_id:'ABCDEFG',school_match_status:'EXACT_REGION_OFFICE_NAME',
  questions:[{id:'Q01',row:-1,valid:1,invalid:0,counts:[1],minutes_sum:0}]}]};
let reviewRows=[[2,'ABCDEFG','Q01',-1,'OTHER','WITHHELD']];
const writes=()=>[...state.sheets.values()].reduce((n,s)=>n+s.writes,0);
const key='BEAGU_2026_REVIEW_SHEETS_ACK_V1';
assert.equal(run(payload,reviewRows),true,'first run must populate both private sheets');
assert.ok(state.props.has(key),'first successful dual write must be acknowledged');
let before=writes();
assert.equal(run(payload,reviewRows),false,'unchanged data must skip all writes');
assert.equal(writes(),before,'skip must not touch either review sheet');
reviewRows=[[2,'ABCDEFG','Q01',-1,'CHECK','WITHHELD']];
assert.equal(run(payload,reviewRows),true,'review-only changes must refresh sheets');
payload.schools[0].questions[0].valid=2;
assert.equal(run(payload,reviewRows),true,'question changes must refresh');
const sheet=state.sheets.get('2026_문항별_검수대기');
sheet.headers[0]='broken';
assert.equal(run(payload,reviewRows),true,'header corruption must force repair');
assert.equal(sheet.headers[0],'학교ID');
sheet.body=[];
assert.equal(run(payload,reviewRows),true,'row-count corruption must force repair');
state.now+=24*3600000+1;
assert.equal(run(payload,reviewRows),true,'unchanged data must reconcile daily');
state.failReviewBody=true;
payload.schools[0].questions[0].valid=3;
assert.throws(()=>run(payload,reviewRows),/simulated review write failure/);
assert.equal(state.props.has(key),false,'partial write must clear prior acknowledgement');
state.failReviewBody=false;
assert.equal(run(payload,reviewRows),true,'partial write must recover on retry');
assert.equal(sheet.body[0][3],3,'latest question data must be retained');
const review=state.sheets.get('2026_전문항_기타_검수대기');
assert.equal(review.body[0][4],'CHECK','latest QA signals must be retained');
assert.ok(!state.logs.some(message=>message.includes('ABCDEFG')),'logs must not contain school identifiers');
console.log('waterway private review cache: 10 targeted assertions passed');
