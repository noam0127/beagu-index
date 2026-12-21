# 자연어 학교정보 Q&A 대화창 v1 (관리자 전용, 기본 꺼짐)

명세 v2 구현 PR의 설명 문서다. 릴리스 라인(v2.01.02~v2.01.04)과
충돌하지 않도록 신규 파일만 추가하며, 기존 화면 어디에서도 링크되지
않는다. 활성화(`QA_ENABLED=true`)와 공개 범위 확대는 별도 승인 사항이다.

## 구성

- `school-qa.html` — 기본 채팅 UI. 비관리자는 잠금 안내만 본다.
  상단 고정 안내, 남은 AI 질문 횟수, 한도 초과 시 무료 웹 한계 안내와
  학교 검색·통계 바로가기를 표시한다. 숫자는 서버 JSON을 직접 렌더링한다.
  (v2.01.14 후보) `QA_ENDPOINT`를 배구지수 Supabase 함수 URL로 연결하고,
  `admin-updates.html`과 같은 `supabaseClient.auth.getSession()`의
  `access_token`을 Bearer로, 참여코드 레벨 세션
  (`beagu-level-session-v1`·`beagu-member-login-session-v2`)이 있으면
  `X-Beagu-Session`으로 보낸다. `apikey`는 공개(publishable) 키다.
  `session`/`init` 응답의 `user_level`로 `setUserLevel(data.user_level)`을
  동기화하고, `403 level_required`는 채팅을 닫지 않고 안내만 한다.
  (v2.01.16 후보) 개별 학교 답변을 렌더링한다: `intent:"school_info"`
  (위치·주소·교육지원청·설립구분 같은 공개 기본정보, 전 레벨)는 서버 문장과
  학교 상세 링크(`school_url: school-report.html?school_id=…`)를, `intent:"school_item"`
  (개별 학교 설문 문항 대표값, Lv.1+)은 대표값(또는 아직 공개 승인 대표값 없음)
  안내와 학교 상세 링크를 보여 준다. Lv.0의 `school_item`은 서버가 200
  `status:"level_locked"`로 닫고 화면은 서버 문구만 보여 준다. 예시 질문에
  "명주초 어디 있어?"를 더한다.
- `js/school-qa-core.mjs` — 순수 로직: 규칙 매칭, AI 출력 화이트리스트
  검증, 다수결·동률 보류, 분모 병기, 3개교 미만 비공개, 일일 한도 판정.
  (v2.01.16 후보) `extractSchoolQuery`·`isValidSchoolQuery`·`sidoStandardFromName`·
  `SCHOOL_PUBLIC_COLUMNS`·`SCHOOL_LOOKUP_FILTERS`·`SCHOOL_INTENTS`를 더해
  `matchRuleQuery`가 `school_item`·`school_info` 질의를 만들고 `validateAiQuery`가
  `schoolQuery`를 검증한다.
- `tests/school-qa-core.test.mjs` — 합성자료·Edge 정적 계약 테스트
  (`node --test tests/*.test.mjs`, 2026-12-21 재실행 24/24).
- `supabase/functions/beagu-school-qa-v1/index.ts` — 인증·관리자 확인
  (기존 사이트 방식: `beagu_admin_accounts` 허용목록 + MFA aal2 +
  활성 세션 RPC, fail-closed), 분당 버스트·일일 한도 원자 증가,
  제공자 장애·집계 실패 시 한도 환불, core(`./core.mjs` 사본, 원본과
  동기화 테스트로 고정) 규칙 매칭·AI 검증·다수결 집계, 공개 집계
  학교 단위 행 RPC 조회. 문항 id는 공개 카탈로그
  (`data/public-statistics-question-catalog-v1.json`)의 연도별 실제 Q id.
- `supabase/migrations/20261221000000_beagu_school_qa_v1.sql` —
  `qa_daily_usage`·환불 함수, `qa_burst_usage` 분당 카운터,
  `qa_public_school_rows` RPC(기존 공개 승인 소스 위 SQL 함수, 2026 제외).
  **적용 전 격리 DB 검증과 별도 승인이 필요하다.**
- `docs/wrangler-ai-binding-patch-proposal.md` — Workers AI 바인딩 제안
  (기존 `wrangler.jsonc`는 이 PR에서 바꾸지 않는다).

## 확정 정책

- 다수결: 동일 학교·연도·문항 복수 응답은 최빈값이 대표값.
  동률 학교는 분자·유효 응답 학교 수에서 제외하고 제외 건수를 표기.
- 분모 병기: 유효 응답 학교 수 분모 주 비율 + 지역 전체 초등학교 수와
  응답률 병기.
- 소표본: 유효 응답 3개교 미만이면 목록·비율·분모를 숨기고
  소표본 보호 안내만 반환.
- 한도: 계정별 일일 AI 질문 기본 20회(KST 자정 초기화), 규칙 매칭
  질의는 미차감. 초과 시 429 + 무료 웹 한계 안내 + 검색/통계 버튼.
- 보안: 설문 원응답·자유서술·계정 정보·학생 식별자료는 외부 AI로
  보내지 않는다. AI 입력은 질문·문항 카탈로그·지역 목록뿐이며,
  출력은 허용 JSON만 통과한다(SQL 생성 금지).
- 2026년 자료는 공개 집계 전용 뷰/RPC만 조회한다.

## 개별 학교 질문 — `school_item` · `school_info` (v2.01.16 후보)

"명주초에 친목회가 있어?", "명주초 어디 있어?"처럼 학교 하나를 콕 집어 묻는
질문을 지원한다. 새 SQL 마이그레이션은 없다. 이미 배포된 `qa_public_school_rows`와
`public.schools` 공개 기본 컬럼만 쓴다. 서버 처리(`index.ts`·`answerSchoolQuery`)는
`main`의 `beagu-school-qa-v1` 변경과 같은 계약이다.

- 규칙 매칭: 학교 이름(`…초`/`…초등학교`, 한글·숫자 1~15자, 일반 명사 "초등학교"·"초교"와
  한 글자 "초" 제외)이 있으면 문항 키워드가 있을 때 `intent:"school_item"`, 없고
  위치·주소·교육지원청·기본정보·어디·알려줘 같은 키워드(학교 이름만 적은 "명주초"도 포함)가
  있으면 `intent:"school_info"`로 본다. 시도·시군구·연도는 있으면 함께 싣는다.
- `school_info`(전 레벨): `public.schools`의 공개 기본 컬럼(`school_id, school_name,
  sido_standard, support_office, education_office, address, establishment`)만 조회해
  바로 답한다. `{ status:"answered", intent:"school_info", school_id, school_name, region,
  support_office, education_office, address, establishment, school_url, message }`.
- `school_item`(Lv.1 이상): `qa_public_school_rows(year, school.sido_standard, null, item.id)`
  에서 `school_id`가 같은 행만 꺼내 `value_label`을 답한다(값이 없으면 `value_label:null`과
  "아직 공개 승인된 대표값이 없습니다" 문구). Lv.0에는 학교 명부를 조회하기 전에 200
  `{ status:"level_locked", required_level:1 }`만 돌려준다(존재·자료 유무 비공개).
- 0건: `clarify`("해당 이름의 초등학교를 찾지 못했습니다. 학교 전체 이름을 확인해 주세요.")
  2건 이상(동명이교): `clarify` + 최대 5곳 목록 + `clarify_options`(`시도 시군구 학교명`).
- AI 화이트리스트: `schoolQuery`(한글·숫자·공백 2~30자, `초`/`초등학교`로 끝, 줄기에 한글,
  인젝션 차단)가 있어야 `school_item`·`school_info`가 통과한다. `sido`는 없어도 된다.
- 화면(`school-qa.html`): `renderSchoolInfo`·`renderSchoolItem`이 서버 `message`와
  `school_url`(`school-report.html?school_id=…`, 형식 검증 후 링크)을 렌더링한다.
  서버 문장만 쓰고 숫자를 만들지 않는다.

## 활성화 전 체크리스트

- [x] 관리자 판정을 기존 사이트 방식과 정합 (허용목록+MFA+활성 세션)
- [x] 로그인 세션 토큰을 화면(`getAccessToken`)에 연결
  — v2.01.14 후보: 엔드포인트·`supabase.auth.getSession()` 토큰·`apikey`·
  `X-Beagu-Session`·`user_level` 동기화 연결. 서버(`QA_ENABLED`)는 여전히 기본 꺼짐.
- [x] 문항 카탈로그 id를 실제 공개 카탈로그 Q id로 교체 (연도별 매핑)
- [x] 공개 집계 RPC(`qa_public_school_rows`) 본체를 승인된 공개 소스에 연결 (코드만, 마이그레이션 미적용)
- [ ] 레벨별 차등 공개 설계 채택 여부 (`docs/school-qa-level-policy-proposal.md`, 별도 후보)
- [x] core 모듈을 Edge에 연결 (규칙·검증·집계·한도 안내)
- [x] 제공자 장애 시 한도 환불, 분당 버스트 제한
- [ ] 마이그레이션 격리 DB 검증·백업·적용 승인
- [ ] AI 제공자 로그 보존·학습 정책 확인 후 키 연결
- [ ] `wrangler.jsonc` AI 바인딩 채택 여부 결정
- [ ] 홈 피드 진입 링크는 별도 후보에서 결정

## 화면 개편 — Pickle형 채팅 UI·게이지 아이콘 (v2.01.17 후보)

`school-qa.html`의 화면(CSS·레이아웃)만 개편한다. 서버·DB·`js/school-qa-core.mjs` 계약은 바꾸지 않는다.

- 레이아웃: `height: 100dvh`, `overflow: hidden`인 앱형 채팅으로 메시지 목록(`.stream`)만 스크롤한다
  (`overscroll-behavior: contain`, `env(safe-area-inset-top/bottom)`). 모바일과 데스크톱(>720px) 모두
  같은 디자인을 쓰고 본문 열은 `max-width: 760px`로 가운데 정렬한다.
- 상단바: 반투명 유리(`backdrop-filter: blur(18px)`) 고정 바. 왼쪽 원형 `←` 홈 링크(`/`), 가운데
  「학교정보 Q&A」 알약 + 서버가 확인한 레벨 칩(`관리자` / `Lv.0`~`Lv.2`), 오른쪽 「안내」 알약 버튼.
  「안내」는 `details.privacy-note#question-privacy-note`를 시트로 열고 닫으며(배경 탭·Esc·✕ 닫기),
  닫혀 있을 때는 화면을 차지하지 않는다.
- 채팅 스트림: 사용자 말풍선은 `#f2f2f7` 오른쪽 정렬, 답변은 왼쪽 정렬 본문 타이포그래피(줄 간격 1.6),
  분모·출처는 작은 회색 줄, 링크는 둥근 파란 칩(`a.service-link`). 시작 화면에는 인사와 기존 예시 질문
  칩(`#examples`)을 두고 첫 질문 뒤에는 숨긴다.
- 하단 입력창: 둥근 24px 흰 카드(자동 확대 `textarea`, 최대 132px)와 검은 원형 `↑` 전송 버튼(`#send-button`).
  입력창 위에는 남은 질문 배지(`#remaining-badge`, 서버 값만 표시)를 띄운다.
- AI 수준 선택: 텍스트 버튼 대신 ChatGPT식 게이지(시계 모양) SVG 아이콘 버튼 `#ai-level-button`을 두고,
  바늘 각도(왼쪽·가운데·오른쪽)와 라벨로 선택을 보여 준다. 누르면 `#ai-level-menu`가 입력창 위로 열린다.
- AI 수준 정책(클라이언트): 세 가지 수준(⚡ 빠른 답변 · 🧠 자세한 답변 · 🔬 깊은 답변)을 회원 레벨과
  관계없이 모두 고를 수 있다(클라이언트 🔒 잠금 없음). 기본값은 「🧠 자세한 답변(smart)」.
  등급 차이는 서버가 강제하는 하루 질문 한도(Lv.0 5회 · Lv.1 15회 · Lv.2 40회, 관리자 100회)로 두며,
  화면은 `user_level`·`remaining`·`limit` 서버 응답 값만 표시한다. 서버가 아직 `level_required`(403)를
  돌려주면 기존처럼 서버 문구만 안내한다.
