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
