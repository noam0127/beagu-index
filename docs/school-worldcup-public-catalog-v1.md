# DEV-WC-01 | 교육 공개자료 전수 목록 1차

DRAFT/HOLD. #648. 2026-12-12 기준 공식 상세페이지에서 확인한 초기 15개 데이터셋(전체 목록/메타/교육부 법령/초등통계/공시/교권 등) 및 별도 포털 5개. 초기 확인 목록은 전체 분모가 아니다. 기관 그룹은 초기 22개이며 개편·산하기관·교육지원청 등 추가 검토가 필요하다.

## 우선 실행
- 15062804 월간 CSV와 15121937 연간 CSV의 공식 원본을 허용 경로로 내려받고 원본 해시, 공표·기준일, 출처 및 전체행을 기록한다. 15121937의 2026-07-03 판에 보고된 68,943행은 해당 판의 전체 공공기관 목록이지 교육부 데이터 수가 아니다. 최신 월간 CSV의 총행은 확인 전 null.
- UTF-8로 엄격히 디코딩(원본 인코딩 별도 기록), inspectCatalog에 동일 판의 공식 전체행 수를 전달해 행수, 중복, 불완전 행 및 기관 이름 매핑을 검토한다. 반환 selected는 소재 목록만 의미한다. 미매핑 기관 전체는 별도 검토. 동일 목록의 개정판/파일/API는 별도 원천 ID로 관리. API 15077093은 승인된 키 사용 시 페이지 totalCount/currentCount/ID 대조를 후속 구현한다.
- 원본 보존과 메타데이터 검증, 원자료 확보와 스키마 검증, 학교코드/연도 결합, 실제 유형 모형 반영은 각각 별도 단계. 학교/지역/전국 구분, 이용허락 및 접근권 검증 전 운영 반영 금지. 공개 자료 전체 확인과 모델 변수 채택은 별개. 2023~2026 설문 객관식/주관식 전체의 통합 모형은 계속 별도 검증한다.

## 사용 예시 (로컬 연구 환경)
```js
import { inspectCatalog } from './lib/school-worldcup-public-catalog-v1.mjs';
import { readFileSync } from 'node:fs';
const seed = JSON.parse(readFileSync('docs/school-worldcup-public-catalog-seed-v1.json','utf8'));
const csv = readFileSync('/path/to/verified-catalog.csv','utf8');
const result = inspectCatalog(csv,{sourceId:'15121937',expectedRows:68943,groups:seed.providerGroups});
// expectedRows=68943는 2026-07-03 판에만 해당. 다른 판에 재사용 금지.
console.log(result.observedRows,result.selectedCount,result.snapshotRowAuditPassed,result.scopeComplete);
```

검증 명령: node tests/school-worldcup-public-catalog-v1.mjs. 현재 22개 합성 검사를 격리 V8에서 실행 통과. 실제 Node/CI/원본 파일 다운로드 및 학교별 통합은 미수행. 보고율 분모 미확정, 승인 카탈로그 및 유형 배정 없음. 운영/DB/main/중앙 READY 변경 없음.
