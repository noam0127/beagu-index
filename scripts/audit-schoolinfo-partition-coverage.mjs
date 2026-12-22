// Development-only offline plan/receipt auditor. No HTTP or credentials.
export function auditSchoolinfoPartitions(scope,receipts){
 const hold=reason=>({status:"withheld",reason,partitionCount:null,partitionCoverage:null,schoolCoverage:null,requests:[],schoolRowsAcquired:null});
 const nonblank=x=>typeof x==="string"&&!!x.trim();
 const hash=x=>typeof x==="string"&&/^[0-9a-f]{64}$/i.test(x);
 const pair=x=>x&&typeof x.sidoCode==="string"&&/^\d{2}$/.test(x.sidoCode)&&typeof x.sggCode==="string"&&/^\d{5}$/.test(x.sggCode);
 const key=x=>`${x.sidoCode}/${x.sggCode}`;
 if(!scope||scope.officialCodeTableVerified!==true||scope.completeCodeTable!==true||scope.scopeVerified!==true||scope.sourceUrl!=="https://www.schoolinfo.go.kr/download/sido_sggCode.xlsx"||!nonblank(scope.sourceVersion)||!hash(scope.sourceHash)||!Number.isSafeInteger(scope.expectedPartitions)||scope.expectedPartitions<1||!Array.isArray(scope.partitions)||scope.partitions.length!==scope.expectedPartitions||!nonblank(scope.collectionEdition)||!Array.isArray(receipts))return hold("official-scope-unverified");
 const expected=new Set();
 for(const x of scope.partitions){if(!pair(x)||expected.has(key(x)))return hold("invalid-or-duplicate-partition");expected.add(key(x));}
 const requested=[...expected].sort().map(k=>{const [sidoCode,sggCode]=k.split("/");return {apiType:"0",schulKndCode:"02",sidoCode,sggCode};});
 const accepted=new Set(),seenReceipts=new Set(),schools=new Set();
 for(const r of receipts){
  if(!pair(r)||!expected.has(key(r))||seenReceipts.has(key(r))||r.apiType!=="0"||r.schulKndCode!=="02"||r.collectionEdition!==scope.collectionEdition)return hold("receipt-scope-conflict");
  seenReceipts.add(key(r));
  if(r.resultCode!=="success"||r.completeResponseVerified!==true||r.geographyVerified!==true||r.elementaryScopeVerified!==true||!hash(r.responseHash)||!Number.isSafeInteger(r.rowCount)||r.rowCount<0||!Array.isArray(r.disclosureCodes)||r.rowCount!==r.disclosureCodes.length)continue;
  for(const id of r.disclosureCodes){if(typeof id!=="string"||!/^S\d{9}$/.test(id)||schools.has(id))return hold("invalid-or-duplicate-school-code");schools.add(id);}
  accepted.add(key(r));
 }
 return {status:accepted.size===expected.size?"partition-receipts-complete-only":"partition-receipts-incomplete",reason:null,partitionCount:expected.size,acceptedPartitions:accepted.size,partitionCoverage:{numerator:accepted.size,denominator:expected.size,sourceRef:"API_REGION",sourceVersion:scope.sourceVersion,sourceHash:scope.sourceHash,method:"검증된 성공 응답 지역 수 / 검증된 공식 지역 분할 수"},schoolRowsAcquired:schools.size,schoolCoverage:null,requests:requested.filter(x=>!accepted.has(key(x))),reportEligible:false,limit:"지역별 응답 검증은 학교 명부 완전성·자료 정의·공개 적격성 또는 학교코드 결합 검증 아님. 원본 해시와 검증 여부는 별도 독립 대조 필요."};
}
