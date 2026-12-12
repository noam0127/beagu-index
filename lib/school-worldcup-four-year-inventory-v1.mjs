// Aggregate research-only survey inventory. No raw comments, school IDs, or type assignments returned.
export const inventoryConfig=[
  {
    "year": 2023,
    "base": {
      "range": "A:B",
      "headers": [
        "타임스탬프",
        "소속 지역을 체크해주세요. (가나다순)"
      ]
    },
    "name": {
      "range": "C:C",
      "headers": [
        "소속 학교를 입력해주세요."
      ]
    },
    "text": [
      {
        "id": "schoolComment",
        "role": "school_experience",
        "range": "R:R",
        "headers": [
          "15. 학교에 대한 추가적인 정보를 써주세요. (주관식)"
        ]
      }
    ]
  },
  {
    "year": 2024,
    "base": {
      "range": "A:B",
      "headers": [
        "타임스탬프",
        "소속 지역을 체크해주세요."
      ]
    },
    "name": {
      "range": "S:S",
      "headers": [
        "소속 학교를 입력해주세요."
      ]
    },
    "text": [
      {
        "id": "schoolComment",
        "role": "school_experience",
        "range": "AH:AH",
        "headers": [
          "15. 학교에 대한 추가적인 정보를 써주세요. (주관식)"
        ]
      }
    ]
  },
  {
    "year": 2025,
    "base": {
      "range": "A:B",
      "headers": [
        "타임스탬프",
        "소속 지역을 체크해주세요."
      ]
    },
    "name": {
      "range": "S:S",
      "headers": [
        "소속 학교를 입력해주세요."
      ]
    },
    "text": [
      {
        "id": "schoolComment",
        "role": "school_experience",
        "range": "BR:BR",
        "headers": [
          "51. 학교에 대한 추가적인 정보를 써주세요. (주관식)"
        ]
      },
      {
        "id": "surveyFeedback",
        "role": "survey_feedback",
        "range": "BS:BS",
        "headers": [
          "내년 배구지수에 반영되었으면 하는 점이 있나요?"
        ]
      }
    ]
  },
  {
    "year": 2026,
    "base": {
      "range": "A:B",
      "headers": [
        "타임스탬프",
        "B01. 학교가 있는 지역을 선택해 주세요."
      ]
    },
    "name": {
      "range": "V:V",
      "headers": [
        "B03. 학교의 공식 명칭을 입력해 주세요."
      ]
    },
    "text": [
      {
        "id": "schoolComment",
        "role": "school_experience",
        "range": "ED:ED",
        "headers": [
          "Q51. 학교에 대한 추가적인 정보를 써주세요."
        ]
      },
      {
        "id": "schoolImprovement",
        "role": "school_improvement",
        "range": "EE:EE",
        "headers": [
          "현재 근무하고 계신 학교에서 개선되었으면 하는 점을 알려주세요."
        ]
      },
      {
        "id": "surveyFeedback",
        "role": "survey_feedback",
        "range": "EG:EG",
        "headers": [
          "배구지수 문항이나 웹사이트에서 아쉽거나 추가했으면 하는 점을 알려주세요."
        ]
      }
    ]
  }
];

export function auditYearInventory(cfg,input){
 const present=v=>v!==null&&v!==undefined&&(typeof v!=="string"||v.trim()!=="");
 if(!cfg||!Array.isArray(cfg.text)||!cfg.text.length||!Number.isSafeInteger(cfg.year))throw Error("invalid schema");
 if(typeof input.sourceKey!=="string"||!input.sourceKey.trim()||input.sourceRole!=="selected_inventory_copy"||typeof input.modified!=="string"||!input.modified||typeof input.sheet!=="string"||!input.sheet||!Number.isSafeInteger(input.lastRow)||input.lastRow<2)throw Error("missing source evidence");
 const fields=[{id:"base",...cfg.base},{id:"name",...cfg.name},...cfg.text];
 const keys=new Set();
 for(const f of fields){
   if(keys.has(f.id))throw Error("duplicate field");keys.add(f.id);
   const x=input.fields?.[f.id], [first,last]=f.range.split(":");
   const expected=first+"1:"+last+input.lastRow;
   if(!x||x.sourceKey!==input.sourceKey||x.sheet!==input.sheet||x.modified!==input.modified||x.requestedRange!==expected||!Array.isArray(x.values)||!x.values.length||x.values.length>input.lastRow||!Array.isArray(x.values[0])||x.values[0].length!==f.headers.length||!f.headers.every((h,i)=>h===x.values[0][i])||x.values.some(row=>!Array.isArray(row)||row.length>f.headers.length))throw Error("range, source or header mismatch "+f.id);
   if(f.id!=="base"&&f.id!=="name"&&!["school_experience","school_improvement","survey_feedback"].includes(f.role))throw Error("unknown text role");
 }
 const base=input.fields.base.values, names=input.fields.name.values;
 const allText=cfg.text.map(f=>({f,rows:input.fields[f.id].values}));
 const stats={year:cfg.year,requestedDataRows:input.lastRow-1,baseReturned:base.length-1,timestampRows:0,nonTimestampWithContent:0,regionMissing:0,nameMissing:0,regionNameTuples:0,freeText:{},anySchoolTextRows:0,anyTextRows:0,nonblankTextCells:0};
 for(const {f,rows} of allText)stats.freeText[f.id]={role:f.role,returnedRows:rows.length-1,nonblankOnTimestamp:0,blankOnReturnedTimestamp:0,notReturnedOnTimestamp:0,nonblankWithoutTimestamp:0};
 const tuples=new Set();
 for(let i=1;i<Math.max(base.length,names.length,...allText.map(x=>x.rows.length));i++){
   const timestamp=present(base[i]?.[0]),region=base[i]?.[1],name=names[i]?.[0];
   if(timestamp){stats.timestampRows++;if(!present(region))stats.regionMissing++;if(!present(name))stats.nameMissing++;if(present(region)&&present(name))tuples.add(JSON.stringify([String(region).trim(),String(name).trim()]));}
   let any=false,school=false;
   for(const {f,rows} of allText){const c=stats.freeText[f.id];if(present(rows[i]?.[0])){any=true;if(f.role!=="survey_feedback")school=true;if(timestamp){c.nonblankOnTimestamp++;stats.nonblankTextCells++;}else c.nonblankWithoutTimestamp++;}
     else if(timestamp){if(i>=rows.length)c.notReturnedOnTimestamp++;else c.blankOnReturnedTimestamp++;}
   }
   if(timestamp&&any)stats.anyTextRows++;
   if(timestamp&&school)stats.anySchoolTextRows++;
   if(!timestamp&&(any||present(region)||present(name)))stats.nonTimestampWithContent++;
 }
 stats.regionNameTuples=tuples.size;
 return {...stats,sourceRole:input.sourceRole,identityConfirmed:false,validRespondentsConfirmed:false,allOriginalVersionsReconciled:false,allEmbeddedOtherTextChecked:false,qualitativeCodingComplete:false,approvedMembership:null};
}

export function auditAllYears(configs,inputs){
 if(configs.length!==4||inputs.length!==4||configs.map(x=>x.year).join(",")!=="2023,2024,2025,2026")throw Error("expected four distinct years");
 if(new Set(inputs.map(x=>x.sourceKey)).size!==4)throw Error("source reused across years");
 const years=configs.map((cfg,i)=>auditYearInventory(cfg,inputs[i]));
 return {years,timestampRows:years.reduce((a,x)=>a+x.timestampRows,0),nonblankTextCells:years.reduce((a,x)=>a+x.nonblankTextCells,0),anySchoolTextRows:years.reduce((a,x)=>a+x.anySchoolTextRows,0),anyTextRows:years.reduce((a,x)=>a+x.anyTextRows,0),validResponseCount:null,distinctSchools:null,approvedMembership:null,allHistoricalDataComplete:false};
}
