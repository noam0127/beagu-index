# 학교 개교기념일 — 공식 데이터 연결 계약
Refs #792 #501. 2026-12-13. 공개판 활성화 전 검토.
- 공식 출처: 교육부·교육청 나이스 학교기본정보 https://open.neis.go.kr/portal/data/service/selectServicePage.do?infId=OPEN17020190531110010104913&infSeq=2 ; 공공데이터포털 https://www.data.go.kr/data/15122275/openapi.do . 설립일 FOND_YMD와 기념일 FOAS_MEMRD 구별. 최초 개교일·설립일·다른 학교 날짜로 대체 금지.
- 기존 배구지수 공개 명부 schema2 6,369행 및 2026 기본정보에는 기념일 없음. 실제 FOAS_MEMRD 원본 전체와 NEIS 행정표준코드→배구지수 school_id 검증 대응표 미확보. 동일 7자리라는 이유로 같은 코드 가정 금지.
- 01 학교 역사·지리 / 02 학교 공공데이터 담당과 협의해 원본 기준일·SHA256, 운영 상태·학교급·교육청·공식 학교명/주소 및 코드 대응 확인. 중복·상충·결측·미래·폐교·비표준 날짜 보류. 해외 학교 별도 공식 근거 전 제외.
- 승인 정적 투영: {schema:1,source:"NEIS-schoolInfo-FOAS_MEMRD",reviewed:true,asOf:"YYYY-MM-DD",rows:[{schoolId,schoolName,anniversary:"YYYY-MM-DD"}]}. 중앙 검토 및 승인 후 별도 JS catalog 제공자 BeaguSchoolAnniversaryCatalog로 연결. 이 후보에는 실제 카탈로그 없음. 무효/미존재이면 효과 없음. 브라우저에서 외부 API 호출 없음.
- KST 월일 정확 일치, 윤일 2/29만. 해당 학교 상세 성공, 운영 상태 및 ID·명칭 일치, 브라우저에서 학교당 날짜별 1회. 첫 발견과 동시에는 순서대로 축하. 기기 기록 중지/삭제 반영. 고유 학교 수와 연도별 축하 횟수 구분. 개교 연차나 공휴일의 증거 아님.
- 서버/랭킹/포인트/칭호 지급 미연결. 기존 추천 데이터, 설문 원문/코드 또는 이용자 식별자 신규 수집 없음.
