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
- `js/school-qa-core.mjs` — 순수 로직: 규칙 매칭, AI 출력 화이트리스트
  검증, 다수결·동률 보류, 분모 병기, 3개교 미만 비공개, 일일 한도 판정.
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
