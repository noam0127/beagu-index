// Discovery inventory, NOT a harvested or licensed corpus. No network access here.
// Every external source defaults to pending document-level rights and privacy review.
// A listed organisation's policy statement is not a verified event or research finding.
const entries=[
 ['moe','policy','교육부','https://www.moe.go.kr/'],
 ['offices17','policy','17개 시도교육청·교육지원청',''],
 ['school-public','public-data','학교알리미','https://www.schoolinfo.go.kr/'],
 ['public-data','public-data','공공데이터포털','https://www.data.go.kr/'],
 ['kess','public-data','교육통계서비스','https://kess.kedi.re.kr/'],
 ['kosis','public-data','국가통계포털','https://kosis.kr/'],
 ['law','law','국가법령정보센터','https://www.law.go.kr/'],
 ['ncic','policy','국가교육과정정보센터','https://www.ncic.re.kr/'],
 ['ne','policy','국가교육위원회',''],
 ['prism','government-report','정책연구관리시스템','https://www.prism.go.kr/'],
 ['assembly','government-report','국회입법조사처·예산정책처',''],
 ['kedi','research-report','한국교육개발원','https://www.kedi.re.kr/'],
 ['kice','research-report','한국교육과정평가원','https://www.kice.re.kr/'],
 ['keris','research-report','한국교육학술정보원','https://www.keris.or.kr/'],
 ['nkis','research-report','국가정책연구포털','https://www.nkis.re.kr/'],
 ['policy-network','conference','교육정책네트워크 토론회·보고회',''],
 ['regional-research','research-report','시도교육청 교육정책연구소',''],
 ['riss','thesis','학술연구정보서비스·학위논문','https://www.riss.kr/'],
 ['university-repositories','thesis','대학 학위논문 저장소·기관 리포지터리',''],
 ['kci','journal','한국학술지인용색인','https://www.kci.go.kr/'],
 ['academic-societies','conference','교육학·초등교육·교육과정·교원교육 학회 연구대회',''],
 ['ktu','association','전국교직원노동조합','https://www.eduhope.net/'],
 ['kfta','association','한국교원단체총연합회','https://www.kfta.or.kr/'],
 ['teacher-unions','association','교사노동조합연맹 및 지역·직종별 노조',''],
 ['estu','association','초등교사노동조합','https://estu.kr/home/main'],
 ['school-safety','official-event','학교안전공제·교육활동보호 공식 집계·보고서',''],
 ['audit-rights','official-event','감사원·국가인권위원회 공개 결정·감사 결과',''],
 ['school-official','official-event','학교·교육청의 공개 공식 공지·정정',''],
 ['news-publishers','news','언론사 공식 기사·정정보도',''],
 ['bigkinds','news','빅카인즈','https://www.bigkinds.or.kr/v2/account/agreement.do']
];
export const EDUCATION_SOURCES=Object.freeze(entries.map(([id,kind,label,entryUrl])=>Object.freeze({id,kind,label,entryUrl,status:'discovery_pending',defaultAccess:id==='bigkinds'?'contract_required':'document_review_required'})));
export const REGIONAL_COVERAGE=Object.freeze(['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주']);
const exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const short=x=>typeof x==='string'&&x.trim().length>0&&x.length<=300;
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
// Review must originate from trusted server/operator storage, NOT from a client
// or a document. This function validates the intake contract, not legal ownership.
export function intakeDecision(sourceId,review){
 const source=EDUCATION_SOURCES.find(x=>x.id===sourceId);
 if(!source||!exact(review,['permissionRef','reviewedOn','allowMetadata','allowRetrieval','allowTraining','privacyCleared','contractRef'])||!short(review.permissionRef)||!date(review.reviewedOn)||!['allowMetadata','allowRetrieval','allowTraining','privacyCleared'].every(k=>typeof review[k]==='boolean')||!(review.contractRef===null||short(review.contractRef)))return 'blocked';
 if(!review.privacyCleared||!review.allowMetadata||source.defaultAccess==='contract_required'&&!short(review.contractRef))return 'blocked';
 // Training is a separate future approval even if a document permits it.
 return review.allowRetrieval?'retrieval_reviewed':'metadata_only';
}
