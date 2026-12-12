# DEV-0596 — 2024년 미대응 공시코드 87교 검토 근거 (USER HOLD)

2026-12-10 KST. 착수 운영 v1.34.37 03851974, 종료 확인 v1.34.38 `8a54a58f39dfea2305a9e2f2bb15a76bbd3fcb8c`. 별도 개발 회차의 최신 #689 통합 HEAD aca8a4a5를 보존하고 이 검토만 추가한다. 역사 학교 삭제, 동일명 추정 연결, 현재 관할 소급, 신규 공개 및 배포 금지.

## 실제 원천 및 현재 코드 대조
- 보존본 2024년 학년별·학급별 학생수(초) XLSX 1,027,342 bytes, SHA-256 f54a084d935f2f92a9727e8f9e0e0963e179431db81fab9d417495edc1ecc4e5; 별도 학교현황(초) XLSX 547,380 bytes, SHA-256 872c611b8a74422c56626e79cc220d4595368dafdcdb507864cd6371bd4584a0. 전체 워크북 import 시간 초과 후 ZIP/XML 필요한 열만 읽기. 두 파일 모두 초등 02·제외 N·공시코드 고유 6,302개, 교집합 6,302, 시도교육청/교육지원청/지역/학교명/학교급/설립/제외여부/제외사유 8개 열 불일치 0. 공식 카탈로그 https://www.data.go.kr/data/15134838/fileData.do ; 당시 정확 공시일 및 공식 현행 다운로드와의 원본 동일성은 미인증.
- 현재 2026 공시 고유코드 6,291개를 접두부 18개 bitset으로 읽기 전용 조회. 최초 전사 오류는 길이/교집합 불일치로 폐기, 압축 재전사 및 DB 생성 MD5 18/18 일치 후 재대조. 교집합 6,215, 과거만 87, 현재만 76. 87개 각각 동일 코드 현재 프로필 부재를 별도 SQL로 재확인. 단일 트랜잭션/법정 모집단 인증 아님.
- 87개 과거 시도별: 경북20, 충남11, 전북11, 대구10, 강원9, 경기6, 경남6, 부산5, 전남4, 광주2, 충북2, 인천1. 동일 학교명+검토용 현재 시도 문자열 후보 검색(현 통합 광주/전남 명칭은 검색키만, 과거 관할 보존): 유일 후보/현 프로필 없음10, 후보 없음77, 복수 후보0, 다른 코드 프로필 후보0, 공유 후보 ID0. 10교 모두 명부 상태 운영. 77개는 이름+지역 후보 없음이지 폐교 확정 아님. 신규 원장/개별 보호응답/주소 상세 커밋 없음.

## 공식 상태 증거 (개별 예시)
- 주문진초 삼덕분교장 S100003354: [학교알리미 폐교](https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=dca9f560-fda1-4766-9329-42ae818edddf), [강원교육청 폐교현황 검색 결과](https://www.data.go.kr/data/15106700/fileData.do?recommendDataYn=Y) 2025-03-01, [강원의회 공식 회의록](https://council.gangwon.kr/viewer/minutes.do?uid=17142) 2025-03-01 폐지 계획 및 [조례 연혁](https://www.law.go.kr/LSW/ordinInfoP.do?ordinSeq=2016785) 시행일. 포털 상세 열람은 2024년 판본으로 되돌아오는 차이를 기록. 역사 강릉 2024행 보존/본교로 임의 합산 금지.
- 동일 회의록에는 현서·대룡·남창·오음·명파분교장 폐지 계획도 명시. [명파분교장 학교알리미](https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=8dfefb0d-4441-48b7-9439-830d924ba50c) 폐교, [공수전 관련학교 목록](https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=8471c42a-031d-4093-84cb-24a07e1f71b9) 현서 폐교 표시. 나머지 개별 시행 근거는 추가 확인.
- 부산 괘법초 후보 7201046, 신선초 후보 7171071: 현재 명부 운영/프로필 없음 vs [괘법초 학교알리미 폐교](https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=ad0ef2b9-18d2-40bf-ba5d-c50fc90d292f), [신선초 학교알리미 폐교](https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=ad01868c-0fb9-4db7-8ac0-1b55018b3675). [부산교육청 보도](https://www.pen.go.kr/main/na/ntt/selectNttInfo.do?mi=30397&nttSn=1157800) 봉삼초 포함 통폐합 계획. 기존 명부 정정 과제에서 별도 상태/시점 검토 필요, 여기서 운영 수정 금지.
- 대구세현초 S030002096 후보 7281111: [학교알리미](https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=adb54587-d68c-40a6-84ab-5e1df47336c2) 동일명·달성교육지원청 페이지 존재, 이전 #501 공시프로필 공백 조사와 일치. 공식 2026 원천 코드·현재 상태 최종 대조 전 매핑 승인 금지.

## 개발 검증
- 신규 scripts/596-historical-unmatched-evidence-v1.cjs 및 tests/596-historical-unmatched-evidence-v1.cjs. 이중 원천 해시 형식/행수/정확 허용 필드/동일 코드 재존재 거부/명시적 후보 없음/동명이교·공유 ID/불변 역사 관할 검사. identity_verified, closure_verified, comparison_enabled, production_ready는 항상 false. 기존 tests/public-metric-compare-v1.cjs 진입점에 추가.
- 신규 exact blobs 기준 합성 56단언, 실제 87행 read-only 조회 대조 364단언=420/420 V8 어댑터 통과. 전체 기존 suite 및 새 공식 CI 미완료. 신규 UI/API/권한/원천/배포 메타/워크플로 변경0. 과거 모집단·보호/차분·공식 당적/선거구 검증 남음.
- #596/#660/#675/#689 USER HOLD. READY/승인/병합/운영 main·DB·서버 쓰기/Pages/타 릴리스 포함 금지.

## 2026-12-11 65차 — 별도 보존 작업본과 현재 공개명부의 실제 87행 후보 검증 (HOLD)
- 별도 native Sheets 보존본(탭 2024년_학년별·학급별 학생수(초), 2024-10-08T14:08:52.913Z 수정 표시)을 읽기 전용으로 A3:I6304, 총 7개 범위에서 6,302행 확인. 첫 범위 분할에서 마지막 2행을 빠뜨려 검증기가 차단, 마지막 범위 보정 후 전수 대조. 모든 범위 수정시각 동일, 6,302 고유 정보공시코드, 초등02/제외N 일치. 기존 XLSX 보존본의 원본 해시를 이 작업본에 부여하지 않음. 공식 공시 기준일·원본 바이트 동일성 미인증.
- 실제 2026 프로필 6,291행과 읽기 전용 SQL 코드 교집합: 6,215(정확5974/주소225/국립16), 2024만87, 현재만76. 기존 미대응 시도별 12개 집계 전부 일치. 유천초 S100004002 이름 일치.
- 개발 HEAD 243e1aea의 공개명부 blob 81d8085124e53f90802e3b9ec9079f07869cc34c 6,369행을 기존 indexCurrentCandidateDirectory 함수에 입력. 과거 시도 명칭을 명시적 현재 검색키로만 대응하여 실제 미대응 87행을 검색, 별도의 전체 행 필터와 ID 집합 비교 87/87 통과. 후보없음77, 유일후보10, 복수0. 별도 읽기 전용 DB 조회에서 후보10개 모두 명부 존재 및 2026 프로필 없음. 역사적 동일성·폐교·공식 관할 확정 아님.
- 이 실행은 기존 63차 후보 인덱스의 실제 자료 검증이다. 전체 auditDirectoryBoundHistoricalUnmatched 함수의 이중 원천 해시·전수 crosswalk 입력 재실행은 아님. 원본 XLSX 재다운로드·해시 재검증, 공식 효력일, 미대응 분교장/휴폐교 검증은 남아 있음. 원천 행/개별 후보 ID/보호 데이터/정적 공개 파일 변경 없음. SQL 응답 파싱 첫 시도 오류는 구분자 보정 후 성공.
- 최신 운영 v1.34.42 0964fa5e 선택 통합, search.html/search-lv1.html/tests/v12301-geography-browser.mjs 8개 hunk 각각 운영 원본 바이트 검증 후 독립판 적용. 지역검색 compact heading·설문 CTA 숨김·기존 수치 비교를 보존. 이번 문서 변경은 집계 증거만 기록하며 신규 공개 지표나 발행 승인 아님.

## 2026-12-11 67차 — 공식 효력일 및 현재 상태 충돌 검토 (HOLD)
- 운영 release_state read-only: v1.34.43 b682a5a4bb1128a49c3c22ca3296186f3ccdb9aa. 직전 #689 b6cda013 공식 5/6 성공(브라우저 포함); Clean 내부6/6 성공 후 exact gate stale candidate: live SHA changed 실패. 기존 발행 메타/게이트를 변경하거나 승인하지 않음.
- 괘법초: 부산광역시조례 제7777호(2025-12-31) 부칙에 별표8 괘법초 삭제 효력일 2026-03-01 명시 https://www.law.go.kr/LSW/ordinInfoP.do?ordinSeq=2098419 ; 부산교육청 2025-08-06 통폐합 확정 보도 https://www.pen.go.kr/main/na/ntt/selectNttInfo.do?mi=30397&nttSn=1146055 . 감전초 통합과 2024 별개 학교 기록을 구분. 현재 후보의 운영 상태/공시프로필 부재와 대조할 필요가 있음.
- 신선초: 학교알리미 폐교 표시 https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=ad01868c-0fb9-4db7-8ac0-1b55018b3675 ; 전국폐교재산기본정보표준데이터 부산교육청 2026-09-24 기준 2026년 폐교 https://www.data.go.kr/data/15107729/standard.do ; 2025-08-13 휴교 행정예고 https://www.pen.go.kr/main/na/ntt/selectNttInfo.do?mi=30361&nttSn=1146878 및 교육청 2026년 통합 대상 남항초 보도 https://www.pen.go.kr/main/na/ntt/selectNttInfo.do?mi=30397&nttSn=1157800 . 정확한 법적 효력일은 이번 확인에서 확정하지 않음. 휴교 예고와 폐교 표시 구별. 위 2개 사례는 기존 후보 10개 중 문헌 검토이며 전체 과거 고유코드 및 공식 신원 인증 아님.
- 기존 auditDirectoryBoundHistoricalUnmatched 결과 위에 문헌 검토 함수 추가: 유일 후보/명칭/지역 일치, 날짜·공식 URL 형태 검사, 중복 출처 차단, 상태·효력일 충돌 별도 보류, 날짜가 없는 공시/행정예고로 효력일 승인 금지. 현재 상태·역사 행 불변, 모든 인증/비교/발행 플래그 false. 실제 학교별 문헌 원장을 새로 공개하지 않음. 합성 테스트만 연결; 실제 87행 전수 문헌 원장 재실행 및 공식 역사 동일성 확인은 남음.

## 2026-12-11 68차 — 문헌 조사 전수 분모 검증 (HOLD)
- 운영 원장 read-only 확인: v1.34.43 b682a5a4bb1128a49c3c22ca3296186f3ccdb9aa. #689 기존 draft HEAD 578bbfe1, #660 draft 유지. 직전 정확 SHA 공식 5/6 success(브라우저 포함), Clean failure; 이 회차 정확 실패 로그는 미재조회.
- 신선초: 2026년 행정사무감사 부산시의회 공식 회의록 https://council.busan.go.kr/assem/user/assem/minute/printReview.busan?minuteSid=27258 에서 당해 폐교 언급, 서부교육지원청 게시목록 https://home.pen.go.kr/seobu/na/ntt/selectNttList.do?bbsId=4251 에서 2026-07-02 교육환경보호구역 효력 상실 알림 확인. 교육환경보호구역 효력 상실 알림일을 학교 폐교 법적 효력일로 사용하지 않음. 법적 폐교일 미확정. 제7866호 조례(2026-03-01 시행) 본문에서 신선초 삭제를 직접 확인하지 못함.
- 대구세현초: 공식 학교알리미 https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=adb54587-d68c-40a6-84ab-5e1df47336c2 공개 프로필에 달성교육지원청과 학생 현황이 존재. 프로필의 존재만으로 2026 공시 고유코드·시점 또는 역사 동일성 확정 금지. 기존 내부 프로필 공백을 폐교로 분류하지 않음.
- 기존 문헌 검토 함수는 문헌이 없는 후보를 분모에서 제외하므로, 독립 전체 코드 목록을 검증하는 auditCandidateStatusCoverage 추가. 전수 코드 중 후보없음/복수후보/유일후보 문헌 검토/유일후보 미검토를 분리. 중복·누락·잘못된 코드 차단, 동일 후보 공유 수 별도 집계. 모든 유일후보 문헌을 검토하더라도 역사 동일성·폐교 법적 효력·발행 승인과 무관. 기존 CI 진입점 및 검증 모듈 재사용. 신규 공개 지표/원천/제품 UI/API/권한/운영 변경 없음. 실제 87행 전체 문헌 결합은 이 회차 미실시.


## 2026-12-11 75차 — 단일 SELECT 전수 코드 결합 및 390px 실제 회귀 결과 (USER HOLD)
- 실제 운영 release_state 읽기 전용 SELECT: v2.00.01 `235b517d02703ebef90eb5e5a5d066b4d0a03b9f`, 09:38:24 KST. main e5d38ad는 운영 기준이 아니다. 기존 검증 후보 #660 및 #689 draft 유지.
- 2024 보존 native Sheets [■24021 학년별·학급별 학생수(초)](https://docs.google.com/spreadsheets/d/1wmn27pJhmI3s81rbzTpG-VDIgr1g8gRLCY4rxwZTHFk/edit), A3:I6304 7개 범위 재조회. 모든 수정시각 2024-10-08T14:08:52.913Z, 6302행, 고유 S+9자리 코드 6302, 학교급02·제외N 전수 확인. 보존 작업본에 원본 XLSX 해시를 부여하지 않는다.
- 처음 분할 SQL 응답 파싱 실패로 해당 결과 폐기. 이후 6302개 공시코드만 전달한 단일 읽기 전용 SELECT(CTE/LEFT JOIN)로 현재 beagu_2026_official_school_profiles와 전수 대조. 한 SELECT 안에서 현재 6291행/고유 school_id 6291/고유 disclosure_code 6291/source_year=2026 6291, 교집합 6215(EXACT 5974, ADDRESS 225, NATIONAL 16), 과거만 87, 현재만 76 일치. 6302=6215+87, 6291=6215+76. 이전 여러 SQL 배치 교집합의 일관성을 현재 단일 statement로 재확인. 원본 보존본 자체의 당시 공식 공시 기준일·원본 바이트 동일성 및 역사적 학교 동일성 인증은 아니다.
- 87개 현재 profile 미대응 행의 역사 교육청별 분포: 경북20, 충남11, 전북11, 대구10, 강원9, 경기6, 경남6, 부산5, 전남4, 광주2, 충북2, 인천1. #689 exact ffe6c58b의 공개명부 6369행을 이름+현재 검색용 시도 문자열로 별도 전수 필터, 후보 없음77/유일후보10/복수0. 역사 교육청/지원청을 현재 관할로 소급하지 않는다.
- 유일후보 10개 모두 기존 회귀시험 소스에서 공시코드·후보 ID·학교명 문자열 존재를 확인. 이것은 기존 문헌 fixture와의 텍스트 대조이며, 문헌 원본 재열람·정확한 구조적 행 단위 문헌 결합·효력일/역사 동일성 인증이 아니다. 후보 없음 77개는 폐교 추정 금지. 이번 회차 원천/개별 미대응 코드 목록·제한 수치·새 공개 정적 자료 커밋 없음.
- 직전 exact ffe6c58b 공식 5/6 성공, browser 48691917004 3/3 성공. [실제 browser job 149669308552](https://github.com/noam0127/beagu-index/actions/runs/48691917004/job/149669308552) 로그에서 신규 drawer+people panel Lv0/1/2 390px 3개 PASS 직접 확인, 21페이지 Chromium 확인. Clean 48691917041 내부 6/6 성공, [exact gate 149670356512](https://github.com/noam0127/beagu-index/actions/runs/48691917041/job/149670356512) stale candidate: live SHA changed 실패 직접 확인. 검사 우회 없음. 운영 발행/실제 사용자 세션 검증과 구분.
- 이번 변경은 실제 전수 코드 결합 및 CI 증거 보존 문서만. 신규 공개 지표0, 기본4/오프라인42 유지. 구조화된 공식 문헌 원장 전수 결합, 미확인 효력일/77개 후보없음 조사, 241개 비EXACT 일치 후보, 법정 선거구·당적·보호/차분 검증은 미완료. 신규 공식 CI는 별도 정확 SHA에서 확인 필요. 예정 버전 중앙 미확정. #596/#660/#689 USER HOLD, READY/승인/병합/운영 변경 및 타 릴리스 포함 금지.
