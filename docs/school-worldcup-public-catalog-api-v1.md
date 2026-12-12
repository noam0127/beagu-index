# 공개데이터 목록 2차: 공식 API 페이지 검증
DRAFT/HOLD, #648. 2026-12-12.
- 공식 15077093 /dataset, page/perPage/totalCount/currentCount, id, org_cd, is_deleted 명세에 따른 독립 수집기. 정확 기관코드 또는 명시적 전체조회, 페이지 순서/행수/총수/중복/기관 불일치·삭제상태/오류 검증. 페이지 원본 바이트와 SHA-256은 저장소 외 새 디렉터리에만 저장. 실패 시 INCOMPLETE, 성공 manifest도 소재 목록에 한정. 동일 총수/중복 없음만으로 시점 일관성이나 교육 전체 수집을 보증하지 않는다.
- 실행 환경 www.data.go.kr DNS 조회 실패. 실제 월간 CSV/연간 CSV/인증 API 수집 0. 인증키 미제공. 공식 문서·상세페이지에서 추가 9종 소재 확인; 누적 24종 메타데이터. 학교알리미 공시공통내역 216635행은 해당 판 포털 표시값이며 학교 수 아님. 월간 목록 상세 수정일 2026-12-08, 시간범위 2026-09까지; 전체 목록 분모 미확정.
- 로컬 Node 20+ 및 유효한 공식 인증키, 요청 허용량, 외부 네트워크 필요. repo root에서 BAEGU_CATALOG_OUTPUT을 기존 부모 밑의 새 절대경로(저장소 밖)로 지정하고 BAEGU_CATALOG_ORG_CODE에 검증된 기관코드를 설정. 전체 카탈로그는 BAEGU_CATALOG_ALL=1을 명시; 기본 페이지 예산 100, 서비스 할당량에 맞춰 조정. DATA_GO_KR_SERVICE_KEY는 디코딩된 환경 비밀로만 전달. 스크립트 node scripts/collect-school-worldcup-public-catalog-v1.mjs. 에러 본문/인증키/요청 URL 로그 금지. 원본 커밋 금지.
- 테스트: node tests/school-worldcup-public-catalog-api-v1.mjs. 이번 격리 V8 합성 28검사 통과; 실제 API/Node 공식 CI 미검증. 파일/API 하위 목록과 월간 CSV의 동일 목록키에 여러 파일 판본이 존재하는 경우의 레코드 정체성 검증은 후속. 학교코드·과거 설문 결합 및 승인 64유형 미완료.
