# 자연어 학교정보 Q&A 대화창 v1 (관리자 전용, 기본 꺼짐)

명세 v2 구현 PR의 설명 문서다. 릴리스 라인(v2.01.02~v2.01.04)과
충돌하지 않도록 신규 파일만 추가하며, 기존 화면 어디에서도 링크되지
않는다. 활성화(`QA_ENABLED=true`)와 공개 범위 확대는 별도 승인 사항이다.

## 구성

- `school-qa.html` — 기본 채팅 UI. 비관리자는 잠금 안내만 본다.
  상단 고정 안내, 남은 AI 질문 횟수, 한도 초과 시 무료 웹 한계 안내와
  학교 검색·통계 바로가기를 표시한다. 숫자는 서버 JSON을 직접 렌더링한다.
- `js/school-qa-core.mjs` — 순수 로직: 규칙 매칭, AI 출력 화이트리스트
  검증, 다수결·동률 보류, 분모 병기, 3개교 미만 비공개, 일일 한도 판정.
- `tests/school-qa-core.test.mjs` — 합성자료·Edge 정적 계약 테스트
  (`node --test tests/*.test.mjs`, 2026-12-21 재실행 29/29).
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
- `supabase/migrations/20261221020000_beagu_school_qa_questions_v1.sql` —
  `qa_questions` 질문 수집 테이블 초안(미적용, service_role 전용).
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

## 질문 수집 (qa_questions, 초안)

선생님들이 Q&A에 실제로 입력한 질문을 별도 테이블 `qa_questions`에 쌓는다
(또 하나의 질문 수요 데이터베이스). 마이그레이션
`20261221020000_beagu_school_qa_questions_v1.sql` 초안은 미적용이다.

- 저장 항목: 질문 원문(이메일·전화번호·주민등록번호 패턴을 가린 뒤),
  결과 상태(`answered`·`tie_hold`·`private`·`clarify`·`limit_exceeded`·
  `provider_unavailable`·`aggregate_unavailable`·`burst_limited`),
  규칙/AI 매칭(`matched_by`), 해석된 `question_key`·`question_year`·
  `sido`·`sigungu`·`value_label`, 요청의 `ai_level`.
- 계정 식별자·세션 토큰·IP는 저장하지 않는다. `service_role` 전용
  (RLS 켬, 정책 없음, select·insert만 grant).
- 저장이 실패해도 답변 응답은 막지 않는다(`question_log_failed` 코드만 남김).
- 고지(2026-12-21, ChatGPT·Pickle 고지 방식 참고):
  - 상단 고정 안내에 "입력한 질문은 답변·안내 개선을 위해 저장되며" 한 줄을 넣는다.
  - 화면에 접어서 보는 `질문 수집 안내`(저장 항목·쓰는 곳·보관 1년·
    저장하지 않는 것)를 둔다.
  - 질문 자체는 개인을 특정하지 않으므로 별도 동의 절차는 두지 않는다.
    이메일·전화번호·주민등록번호 꼴 패턴 가림은 실수 입력 대비 안전망이다.
  - 보관(제안값): 질문 원문은 1년 뒤 삭제하고, 이후에는 개인을 특정할 수
    없는 통계만 남긴다.

## 배구지수 자체 질문 (서비스 FAQ)

"배구지수가 뭐예요?", "레벨 어떻게 올려?"처럼 배구지수 서비스 자체를 묻는
질문은 공개 집계를 조회하지 않고, 기존 안내(FAQ `faq.html`·`guide-*.html`·
`ai-guide.html`) 문구를 요약한 답과 원문 링크로 답한다.

- `js/school-qa-core.mjs`(와 Edge 사본 `core.mjs`)에 `SERVICE_FAQ`(16항목)와
  `matchServiceFaq(text)`를 둔다.
- 호출 순서: 규칙 매칭(`matchRuleQuery`) → 서비스 FAQ → AI 해석. 통계 질문은
  서비스 FAQ가 가로채지 않는다. 서비스 FAQ 응답은 일일 한도를 차감하지 않는다.
- 응답: `{status:"service_answer", title, answer, url, url_label, remaining,
  limit, resets_at}` — 화면은 답과 링크를 그대로 렌더링한다.
  질문 수집에는 `outcome:"service_answer"`로 남는다.

## 활성화 전 체크리스트

- [x] 관리자 판정을 기존 사이트 방식과 정합 (허용목록+MFA+활성 세션)
- [ ] 로그인 세션 토큰을 화면(`getAccessToken`)에 연결
- [x] 문항 카탈로그 id를 실제 공개 카탈로그 Q id로 교체 (연도별 매핑)
- [x] 공개 집계 RPC(`qa_public_school_rows`) 본체를 승인된 공개 소스에 연결 (코드만, 마이그레이션 미적용)
- [ ] 레벨별 차등 공개 설계 채택 여부 (`docs/school-qa-level-policy-proposal.md`, 별도 후보)
- [x] core 모듈을 Edge에 연결 (규칙·검증·집계·한도 안내)
- [x] 제공자 장애 시 한도 환불, 분당 버스트 제한
- [ ] 마이그레이션 격리 DB 검증·백업·적용 승인
- [ ] AI 제공자 로그 보존·학습 정책 확인 후 키 연결
- [ ] `wrangler.jsonc` AI 바인딩 채택 여부 결정
- [ ] 홈 피드 진입 링크는 별도 후보에서 결정
- [x] 질문 수집 고지 문구·「질문 수집 안내」 화면 반영(보관 1년 제안)
- [x] 배구지수 자체 질문은 기존 안내·FAQ 문구로 답 (`SERVICE_FAQ` 16항목)
- [ ] 질문 수집(qa_questions) 마이그레이션 적용
