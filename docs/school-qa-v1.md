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
  (`node --test tests/school-qa-core.test.mjs tests/school-qa-edge-contract.test.mjs`,
  2026-12-21 전 레벨 AI 개방·레벨별 한도 차등 반영 후 두 파일 56/56 통과).
  대화 기록·`region_schools`·자연어 안내(`assistant_reply`)·clarify 한도 환불
  계약을 더해 두 파일 65/65 통과).
  레벨 투영·AI 수준 개방·세션 검증·시군구 보정·학교 이름 추출·
  `school_item`/`school_info` 계약 포함.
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
- `supabase/migrations/20261221040000_beagu_school_qa_level_usage_v1.sql` —
  레벨 공개용 세션 주체(`subject_key`) 일일·분당 카운터와 함수 4종,
  `qa_public_school_rows` 시군구 보정판(시 아래 `구` 주소를 세 번째 토큰으로도
  검색). 미적용 초안.
- `supabase/migrations/20261221050000_beagu_school_qa_history_v1.sql` —
  로그인 회원 대화 기록 `qa_chat_threads`(제목·`created_at`·`updated_at`)·
  `qa_chat_messages`(역할 `user`/`assistant`·본문·`payload jsonb`·`ai_level`).
  `(user_id, updated_at desc)`·`(thread_id, id asc)` 인덱스, RLS 켬,
  `revoke all` from `public, anon, authenticated`, service_role에
  select·insert·delete(+스레드 update)·시퀀스 권한.
- `docs/wrangler-ai-binding-patch-proposal.md` — Workers AI 바인딩 제안
  (기존 `wrangler.jsonc`는 이 PR에서 바꾸지 않는다).

## 확정 정책

- 다수결: 동일 학교·연도·문항 복수 응답은 최빈값이 대표값.
  동률 학교는 분자·유효 응답 학교 수에서 제외하고 제외 건수를 표기.
- 분모 병기: 유효 응답 학교 수 분모 주 비율 + 지역 전체 초등학교 수와
  응답률 병기.
- 소표본: 유효 응답 3개교 미만이면 목록·비율·분모를 숨기고
  소표본 보호 안내만 반환.
- 한도: 사용자 레벨별 일일 AI 질문 한도 — 공개 Lv.0 5회 · Lv.1 15회 ·
  Lv.2 40회 · 관리자 100회(KST 자정 초기화). 규칙 매칭·서비스 FAQ
  질의는 미차감. 초과 시 429 + 무료 웹 한계 안내 + 검색/통계 버튼.
- 보안: 설문 원응답·자유서술·계정 정보·학생 식별자료는 외부 AI로
  보내지 않는다. AI 입력은 질문·문항 카탈로그·지역 목록뿐이며,
  출력은 허용 JSON만 통과한다(SQL 생성 금지).
- 2026년은 공개 승인된 「분야별 지수」 8종만 `beagu_domain50_member_read`(개인 참여코드 Lv.1 이상, 개별 학교)로 조회한다. 2026년 문항별 결과는 아직 공개 전이다.

## 레벨별 차등 공개와 AI 수준 전 레벨 개방 (2026-12-21 구현·개정)

설계 출처: `docs/school-qa-level-policy-proposal.md`(개정판). `QA_ENABLED` 기본 OFF와
공개 범위 확대 승인은 그대로다. 클라이언트가 보낸 레벨은 어디에서도 믿지 않는다.

2026-12-21 개정: **AI 수준(`basic`·`smart`·`deep`)은 모든 사용자 레벨에 열고**,
잠그는 대신 **사용자 레벨별 일일 한도**로 차등한다. 「빠른 답변(basic)」을
규칙 전용으로 두지 않는다 — 규칙 매칭·서비스 FAQ가 먼저 즉시 답하고, 걸리지
않은 자연어 질문은 `basic`·`smart`·`deep` 모두 같은 AI 해석 경로로 보낸다.

### 인증 경로 (매 요청 Edge가 확인, fail-closed)

- **관리자 Bearer 토큰** — 기존 방식 그대로(`beagu_admin_accounts` 허용목록 +
  role owner/admin + MFA `aal2` + `beagu_admin_active_mfa_session`). 성공하면
  레벨 2 관리자로 보고 일일 한도는 100회다.
- **참여코드 세션 `X-Beagu-Session`** — 64자리 hex 토큰의 SHA-256 해시를
  `beagu_level_sessions.token_sha256`과 대조하고 만료를 확인한다(`access_level`은
  1·2만 인정). Lv.2는 매 요청 `beagu_has_earned_challenge_visitor`로 획득 자격을
  재확인한다. 토큰 원문은 저장·로그·AI 전송 금지. 일일 한도는 Lv.1 15회,
  Lv.2 40회(`QA_DAILY_LIMIT_LV1`·`QA_DAILY_LIMIT_LV2`).
- **공개 Lv.0** — 비로그인도 AI 질문 하루 5회까지 쓸 수 있다.
  `QA_ALLOW_PUBLIC_LV0=true`일 때만 열리고 기본은 401 `auth_required`(fail-closed).
  세션이 확인되지 않은 요청을 유효한 Lv.0 세션으로 강등하지 않는다(응답에
  `session_invalid: true`만 남김). 데이터는 시도 단위 집계·학교 기본정보만 열리고
  학교 목록·시군구 단위·개별 학교 조사값(`school_item`)은 Lv.1 이상에서 열린다.
- 한도 카운터 키는 계정과 세션 주체로 나뉜다. 관리자는 `accountId`로
  `qa_daily_usage`·`qa_burst_usage`를, 세션은 토큰 해시의 해시
  `sha256("qa-subject-v1:" + token_sha256)`인 비가역 `subject_key`로
  `qa_subject_daily_usage`·`qa_subject_burst_usage`를 쓴다. 원문 토큰·토큰 해시는
  카운터 키에 들어가지 않는다. 공개 Lv.0은 세션 토큰이 없으므로 클라이언트 IP
  (`cf-connecting-ip` → `x-real-ip` → `x-forwarded-for`)를 서버 비밀값
  (`SUPABASE_SERVICE_ROLE_KEY`)으로 감싼 SHA-256 해시의 해시를 `subject_key`로
  쓴다. IP 원문은 저장·로그·응답에 남기지 않으며 키에서 IP를 되돌릴 수 없다.
- 일일 한도 기본값의 단일 출처는 `core.mjs`의 `DEFAULT_DAILY_LIMITS`
  (`lv0: 5, lv1: 15, lv2: 40, admin: 100`)이고, Edge가 환경변수
  `QA_DAILY_LIMIT_LV0`·`QA_DAILY_LIMIT_LV1`·`QA_DAILY_LIMIT_LV2`·
  `QA_DAILY_LIMIT_ADMIN`으로 덮어쓸 수 있다. DB 함수 `qa_*_daily_usage`는
  한도를 저장하지 않고 호출 시 받은 `p_limit`으로 판정한다(별도 SQL 마이그레이션 없음).

### `ai_level` — 전 레벨 개방, 레벨별 일일 한도로 차등

| 요청 `ai_level` | 최소 레벨 | 처리 |
|---|---|---|
| `basic` | 없음(0 포함) | 규칙 매칭 → 서비스 FAQ. 걸리지 않으면 AI 해석(한도 차감) |
| `smart` | 없음(0 포함) | 규칙·FAQ 다음 AI 해석(한도 차감) |
| `deep` | 없음(0 포함) | smart와 같은 경로. 승인된 확장 상세 문항(`minLevel: 2`)은 여전히 Lv.2 이상만 |

- `basic`·`smart`·`deep` 모두 확인된 레벨과 무관하게 같은 AI 해석 경로를 쓴다.
  `403 level_required`로 AI 수준을 막지 않는다. 허용 밖 문자열만 `400 invalid_ai_level`.
  생략하면 Lv.0은 `basic`, Lv.1 이상은 `smart`다.
- AI 해석이 필요한 질문(규칙 매칭·서비스 FAQ 실패)에만 일일 한도를 원자적으로
  차감한다. 제공자 장애·집계 실패 시 환불한다. 분당 버스트 제한(기본 5회)은
  관리자·세션·공개 Lv.0 모두에게 일일 차감 전에 적용한다.
- 레벨 잠금(`level_locked`·`level_required`)으로 닫힌 응답도 답을 주지 못했으므로,
  이번 요청에서 차감한 한도가 있으면 `refundIfCharged`로 돌려준다(규칙 경로는 차감이
  없어 환불도 없다). 대상: `answerSchoolQuery`의 Lv.0 `school_item` 잠금·`minLevel` 403,
  `answerExtendedPlan.finishLocked`(official_fact·compare·trend·composite_search 등),
  최상위 ask 경로의 `minLevel` 403과 집계 투영의 `status:"level_locked"`(Lv.0 목록).
- 제공자 fetch 타임아웃: 의도 해석은 `AI_INTERPRET_TIMEOUT_MS`(15초), 답변 문장 생성은
  `ANSWER_TEXT_TIMEOUT_MS`(10초), 자연어 안내·DB·인증 fetch는 `AI_TIMEOUT_MS`(8초)다.
- 문항 카탈로그는 확인된 레벨에 맞는 문항만 남긴다(`catalogForLevel`): 규칙 매칭·
  AI 입력·되묻기 선택지 모두. 문항에 `minLevel`이 없으면 0(기본 문항)이다.
- 세션·`init` 응답에는 화면이 `setUserLevel(data.user_level)`에 쓰는
  `user_level`·`level`·`auth_kind`와 `limit`(그 레벨의 일일 한도)·`remaining`이 포함된다.

### 응답 투영(projection) — Edge에서만, SQL에 레벨을 넘기지 않는다

| 요소 | Lv.0 | Lv.1 | Lv.2 · 관리자 |
|---|---|---|---|
| 시도 단위 비율·분포 | ○ | ○ | ○ |
| 시군구 단위 비율·분포 | × (시도로 강등·안내) | ○ | ○ |
| 학교 목록·학교명 | × (`status:"level_locked"`, `required_level:1`) | ○ | ○ |
| 학교별 대표값 | × | ○ | ○ |
| 승인된 확장 상세 문항 (`minLevel:2`) | × | × | ○ |
| AI 해석 (`basic`·`smart`·`deep`) | ○ | ○ | ○ |
| 일일 AI 질문 한도 | 5회 | 15회 | 40회 / 관리자 100회 |

- Lv.0에 시군구 질의가 오면 Edge가 `sigungu` 없이 시도 단위로 다시 조회하고
  `sigungu_demoted:true`·`requested_sigungu`·`required_level:1`·`level_message`를
  붙인다. `qa_public_school_rows`에는 레벨 파라미터가 없다.
- 소표본 비공개(유효 응답 3개교 미만)는 레벨과 무관하게 항상 유지한다.
  관리자도 예외가 아니며, 투영은 어느 레벨에서도 비공개를 풀거나 필드를 더하지 않는다.
- `qa_public_school_rows` 시군구 보정: 경기·충남 등 `시` 아래 `구`가 있는 주소는
  세 번째 토큰(`○○구`, 예: 성남시 분당구 → 분당구)으로도 찾는다. `성남시`로 물으면
  시 전체가 대상이다.

## 질문 수집 (qa_questions, 초안)

공통비밀번호로 보낸 질문은 답변 여부와 관계없이 `qa_questions`에 기록하지 않는다.
정상적인 비회원 질문, 개인인증 질문 및 관리자 질문에만 기존 수집 기준을 적용한다.
한도와 속도 제한용 집계에는 질문과 답변을 넣지 않는다.

- 저장 항목: 질문 원문(이메일·전화번호·주민등록번호 패턴을 가린 뒤),
  결과 상태(`answered`·`tie_hold`·`private`·`clarify`·`limit_exceeded`·
  `provider_unavailable`·`aggregate_unavailable`·`burst_limited`),
  규칙/AI 매칭(`matched_by`), 해석된 `question_key`·`question_year`·
  `sido`·`sigungu`·`value_label`, 요청의 `ai_level`.
- 계정 식별자·세션 토큰·IP는 저장하지 않는다. `service_role` 전용
  (RLS 켬, 정책 없음, select·insert만 grant).
- 저장이 실패해도 답변 응답은 막지 않는다(`question_log_failed` 코드만 남김).
- 고지(2026-12-21, ChatGPT·Pickle 고지 방식 참고):
  - 공통비밀번호 이용 화면에서는 질문과 답변을 저장하지 않는다고 안내한다.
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

## 개별 학교 질문 — `school_item` · `school_info` (2026-12-21 구현)

"해강초에 친목회가 있어?", "해강초 어디 있어?"처럼 학교 하나를 콕 집어 묻는
질문을 지원한다. 새 SQL 마이그레이션은 필요 없다. 이미 배포된
`qa_public_school_rows`와 공개 명부 `public.schools`의 공개 기본 컬럼만 쓴다.

### 규칙 매칭 (`matchRuleQuery` / `extractSchoolQuery`)

- 학교 이름은 `…초` 또는 `…초등학교`로 끝나고 뒤에 공백·구두점·조사가 오는
  토큰만 잡는다(한글·숫자 1~15자 + "초"/"초등학교"). "초등학교"·"초교" 같은
  일반 명사, 한 글자 "초"(예: "매초")는 학교 이름이 아니다. 왼쪽에 한글·숫자가
  붙은 토큰도 건너뛰고, 두 학교 이름이 함께 나오면 `school_ambiguous`로 추측하지
  않는다. `해강초 해강초등학교`처럼 같은 학교 줄기는 하나로 센다.
- **문항 키워드가 있으면 `intent: "school_item"`** — `{ intent:"school_item",
  sido, sigungu, questionKey, year, value, schoolQuery }`. 예: "해강초에 친목회가
  있어?" → `schoolQuery:"해강초", questionKey:"social_club"`. 시도·연도를 함께
  적으면 같이 싣는다("강원 해강초 2024년 토요일 근무"). 시도가 있을 때만 시군구를
  보수적으로 잡는다("부산 해운대구 송정초" → `sigungu:"해운대구"`).
- **문항 키워드가 없고 위치·주소·교육지원청·기본정보·어디·알려줘 같은 기본정보
  키워드가 있으면 `intent: "school_info"`** — `questionKey:null`. 학교 이름만 적은
  "해강초"·"해강초에"도 기본정보 질문으로 본다.
- 시도는 없어도 된다(학교 이름만으로 `public.schools`를 찾는다).

### AI 출력 화이트리스트 (`validateAiQuery`)

- 허용 키에 `schoolQuery`를 더한다. `intent`가 `school_item`·`school_info`이면
  `schoolQuery`가 필수다.
- `isValidSchoolQuery`: 한글·숫자·공백만 2~30자, 줄기(초/초등학교 앞)에 한글 포함,
  `초`/`초등학교`로 끝나야 하며 인젝션 패턴(`;`, `--`, `select`, `OR 1=1`,
  `<script>`, `${`, 백틱 등)을 막는다.
- `school_item`은 카탈로그 문항이 있어야 하고 `value`는 카탈로그 허용 선택지만
  받는다. `school_info`에는 `questionKey`·`value`가 붙으면 거부한다. 두 의도 모두
  `sido`는 없어도 되고, 있으면 시도 정식명 화이트리스트를 통과해야 한다.
- AI 해석 프롬프트가 `schoolQuery`·`school_item`·`school_info`를 안내한다.
  AI로 보내는 값은 여전히 질문·카탈로그·지역·연도뿐이다.

### 서버 처리 (`index.ts` · `answerSchoolQuery`)

| 질문 | 레벨 | 처리 |
|---|---|---|
| `school_info` (위치·주소·교육지원청·기본정보) | **Lv.0 포함 전 레벨** | `public.schools` 공개 기본 컬럼 조회 → 바로 답변 |
| `school_item` (개별 학교 설문 문항 대표값) | **Lv.1 이상** | `qa_public_school_rows` → 그 학교 행만 → 대표값 |
| `school_item`을 Lv.0이 물으면 | Lv.0 | `200 { status:"level_locked", required_level:1 }` — 학교 명부 조회 전에 닫고 `outcome:"level_locked"` 기록, AI 해석 차감분은 환불 |

- 규칙으로 찾은 두 의도는 한도를 차감하지 않는다(기존 규칙 질의와 같다).
  AI 해석으로 `school_item`이 된 경우에만 한도가 차감되고, 명부 조회·집계 RPC가
  실패하면 503과 함께 환불한다.
- **학교 조회** — `public.schools`에 PostgREST로
  `select=school_id,school_name,sido_standard,support_office,education_office,address,establishment`
  (`SCHOOL_PUBLIC_COLUMNS`) · `status=eq.운영` · `school_kind=eq.초등학교` ·
  `school_name=ilike.*<학교 이름>*` · (시도가 있으면) `sido_standard=eq.<시도 표기>` ·
  (시군구가 있으면) `address=ilike.*<시군구>*` · `limit=10`.
- 0건: `status:"clarify"`, "해당 이름의 초등학교를 찾지 못했습니다. 학교 전체 이름을
  확인해 주세요."
- 2건 이상(동명이교): `status:"clarify"`, "같은 이름의 학교가 여러 곳입니다. 지역명을
  함께 적어 다시 물어봐 주세요: …" + 최대 5곳 목록 + `clarify_options`(학교마다
  `시도 시군구 학교명`, 주소에서 뽑은 시군구 포함 — 눌러서 다시 물으면 한 곳으로 찾힌다).
- 1건(`school_info`): `{ status:"answered", intent:"school_info", school_id,
  school_name, region, support_office, education_office, address, establishment,
  school_url:"school-report.html?school_id=<school_id>", message }` — 이미 공개된
  학교 기본정보이므로 Lv.0에도 그대로 답한다.
- 1건(`school_item`): `qa_public_school_rows(year, school.sido_standard, null, item.id)`
  를 호출해 `school_id`가 같은 행만 꺼낸다(지역 집계·다른 학교 정보 없음).
  - 값 있음: `{ status:"answered", intent:"school_item", school_id, school_name,
    region, support_office, address, year, item_label, item_id, value_label,
    school_url, message:"YYYY년 학교명(시도)의 「문항」 공개 승인 대표값은 「값」입니다." }`
  - 행 없음·응답 없음: `status:"answered"`, `value_label:null`, message
    "YYYY년 학교명(시도)의 「문항」 문항은 아직 공개 승인된 대표값이 없습니다."
  - `item_label`·`item_id`는 그 연도의 실제 공개 문항 이름·id(`yearIds[year]`)다.
- `school_item`의 `minLevel`(Lv.2 확장 문항)은 일반 질의와 같이 403
  `level_required`로 닫는다. 해당 연도에 문항이 없으면 숫자를 만들지 않고 clarify로 안내한다.
- 질문 수집(`qa_questions`): 두 의도 모두 `outcome:"answered"|"clarify"|
  "level_locked"|"level_required"|"aggregate_unavailable"|"school_lookup_unavailable"`로
  남기고 `question_key`·`question_year`·`sido`는 확인된 학교 기준으로 기록한다.
- 화면(`school-qa.html`): `intent:"school_info"`는 위치·주소·교육지원청·설립구분과
  학교 상세 링크를, `intent:"school_item"`은 대표값(또는 없음) 안내와 학교 상세
  링크를 렌더링한다. `status:"level_locked"`는 서버 문구만 보여 준다.

## 2026 「분야별 지수」 8종 — `domain_index` (2026-12-22, A안)

2026 자료 중 공개 승인(2026-12-22 KST, `access_level=1`, `beagu_release_metrics_v2` APPROVED)된
것은 「2026 분야별 지수」 8종(`D26R4_01`~`08`, 7,377항목·1,099교)뿐이다. 2026 문항별
결과(스냅샷 셀 집계)는 아직 전부 미승인(WITHHELD)이므로 계속 "공개 전" 안내다.

| key | 라벨 | 의미 | topic | 구성 2026 문항 |
|---|---|---|---|---|
| D26R4_01 | 교직관행 | 기존 관행을 따르라는 압력 | 교육활동 | Q05 |
| D26R4_02 | 교직원 문화 | 참여·발언·비공식 업무 압력 | 조직문화 | Q01, Q04, Q13 |
| D26R4_03 | 복무관행 | 휴가 사용과 근무 배정의 제약 | 복무 | Q02, Q03, Q12, Q22 |
| D26R4_04 | 업무부하 | 근무 외 연락·담임 업무·휴식 제약 | 업무 | Q21, Q23, Q24, Q38 |
| D26R4_05 | 조직운영 | 업무 배정의 불공정과 이의 제기 제약 | 조직문화 | Q06, Q07, Q08, Q09 |
| D26R4_06 | 체험학습 관행 | 횟수·숙박체험·수련활동 부담 | 교육활동 | Q34, Q35 |
| D26R4_07 | 학교환경 | 시설 부족과 급식 부담 | 시설 | Q39, Q40, Q41, Q42 |
| D26R4_08 | 학생·학부모 문화 | 민원·학생지도 시 공동 지원 부족 | 교육활동 | Q10, Q11 |

- 정의·방향·척도: `core.DOMAIN_INDEX_2026`·`DOMAIN_INDEX_2026_META` — formula
  `2026-DOMAIN-Q50-BURDEN-R4`, edition `2026:3847:1188`, 방향 "높을수록 해당 항목의
  교사 부담 증가", 0~100점. `beagu_metric_catalog`·`domain50_packet` definitions·
  `beagu-level-api _shared/reviewed-domain26.mjs`와 같은 값이다.
- **레벨·인증**: **개인 참여코드(personal) 세션의 Lv.1 이상만**. Lv.0·공통참여코드(shared)
  Lv.1·관리자 Bearer(Lv.2)는 학교를 찾기 전에 `200 level_locked`(`required_level:1`,
  `intent:"domain_index"`)로 닫는다. AI 해석 경로였다면 차감한 1회를 `refundIfCharged`로 돌려준다.
- **범위**: **개별 학교 단위만**. 지역 평균·분포·순위·비교는 만들지 않는다(지역 질문은
  "2026년 분야별 지수는 지역 평균이 아니라 개별 학교 단위로만 제공합니다" clarify).
  - 학교 이름 하나(`findSchools`, 공개 기본 컬럼) → 개인 세션이면
    `callRpcChecked("beagu_domain50_member_read", { p_token_hash: caller.tokenSha256,
    p_school: school.school_id, p_level: userLevel })`.
  - 세션 토큰 SHA-256은 이 RPC 인자로만 쓰고 로그·질문 기록(`qa_questions`)·응답·AI 프롬프트에
    남기지 않는다(`Caller.tokenSha256`·`Caller.authKind`는 서버 안에서만 쓴다).
  - 응답 검증(`validatedDomain50Items`): 머리(`year=2026, school, level, edition, formula`)와 항목
    (`key` 8종 화이트리스트, `label`·`meaning`·`topic`·`direction`, `value`
    `/^(100[.]0|[0-9]{1,2}[.][0-9])$/` 0~100, `status=APPROVED`, `access_level=1`, `scoring.formula`·
    `release_version`·`weights='equal_block'`·`require_all=true`·같은 `matrix_sha256`)가 맞는 것만 쓴다.
  - RPC가 null(그 학교 공개 승인값 없음) → `clarify`("이 학교의 2026년 분야별 지수 공개 승인값을
    확인할 수 없습니다… 개인 참여코드 Lv.1 이상…"). HTTP·전송 오류 → `503` + 환불.
  - `domainKey`가 없거나 여럿이면 공개 승인된 분야 8개 이내를 요약(`domains:[…]`, 수치 포함).
    요청 분야가 그 학교에 없으면 수치 없이 그 분야와 공개 분야 이름만 안내한다.
- **규칙 매칭**(`core.matchDomainIndex2026Query`, `matchFullCatalogQuery` 안): 2026년 또는
  「지수·점수」와 함께 분야 이름(`교직관행`·`교직원 문화`·`복무관행`·`업무부하`·`조직운영`·
  `체험학습 관행`·`학교환경`·`학생·학부모 문화`)이 잡히거나 「분야별 지수」·「영역별 지수」·
  「8개 분야」가 있으면 `{ intent:"domain_index", sido, sigungu, domainKey, schoolQuery, year }`.
  다른 문항 키워드와 겹치는 「업무·복무 관행」은 복무관행으로 단정하지 않는다. 규칙 경로는 한도 미차감.
- **AI 계획**(`validateAiPlan`): `domain_index` 허용 키는 `intent`·`schoolQuery`·`domainKey`·
  `sido`·`sigungu`·`year`뿐. `domainKey`는 `D26R4_01`~`08` key만 받고(라벨·모르는 key는
  `domain_key_not_allowed` → clarify), 나머지는 기존과 같이 화이트리스트·인젝션 검사를 통과해야 한다.
  해석 프롬프트(`buildInterpretationPrompt`)의 `user.domain_index_2026`에 8개 정의를 싣는다.
  후속 질문(「그럼 복무관행은?」)은 `plan_context.domainKey`를 이어 AI 계획으로 푼다(`prefersAiPlan`).
- 응답(200 `answered`): `{ intent:"domain_index", year:2026, domain_key, domain_label, domain_meaning,
  domain_topic, value, unit:"점", scale:{min:0,max:100}, direction, school_id, school_name, region,
  support_office, address, school_url, evidence:{ source:"beagu_domain50_member_read(APPROVED)",
  year, formula, edition }, message, answer_text_source, answer_links, plan_context }`
  (요약이면 `domain_*`·`value` 대신 `domains:[{key,label,meaning,topic,value,unit}]`). 문장에는
  "0~100 참고값, 높을수록 해당 항목의 교사 부담, 순위·등급 아님, 연도 간 직접 비교 불가,
  2023~2025년 문항별 결과와는 다른 지수"를 고정하고, 답변 문장 AI의 숫자 게이트를 통과하도록
  `facts`에 값·2026·0·100을 넣는다. 링크는 그 학교 학교 리포트(`school-report.html?school_id=`).
- **안내 문구 정정**: `INTERPRETATION_NOTICES.service_scope`·`index_not_provided`·`level_policy`,
  `SERVICE_FAQ`(locked-data·levels), `pendingNoticeText`, `buildAssistantPrompt`를
  "2026년은 분야별 지수 8종만 개인 참여코드 Lv.1 이상에서 개별 학교 단위로 공개, 2026년 문항별
  결과는 아직 공개 전"으로 고쳤다. 문항 카탈로그의 2026 `publicationStatus:"unpublished"`는 그대로다.
- **하지 않는 것(A안 밖)**: 2026 문항별 결과 48개(편집본), 2026 지역 집계·비교, 2026 백분위.
  `beagu_domain50_member_read`는 공통참여코드·관리자에게 열지 않는다(현행 SQL 계약 그대로).
  DB 마이그레이션·시크릿 변경은 없다. 화면(`school-qa.html`)은 바꾸지 않는다.

## 대화 내역과 개인참여코드

구버전 화면은 공통 인증 중에도 기록 요청에서 참여 세션을 누락할 수 있다. 관리자 단독 인증으로 목록·본문·삭제를 요청할 때는 새 화면의 `history_client` 값 `separate-sessions-v1`을 요구한다. 이 표시는 권한을 부여하지 않는다. 관리자 MFA 재검증과 소유자 조건은 모든 요청에 그대로 적용한다.

대화 기록은 `qa_chat_threads`와 `qa_chat_messages`에서 읽는다. 기록 사용 여부는
`session` 응답의 `history_allowed`, `history_kind`, `history_expires_at`으로 화면에 알린다.
최종 권한은 서버가 매 요청마다 재검증한다. 본문의 회원 번호, 로그인 종류, 레벨, 저장 요청만으로는 권한을 얻을 수 없다.

| 인증 결과 | 대화 내역 | 질문 수집 |
|---|---|---|
| 공통비밀번호 `shared` | 열람·이어쓰기·삭제·저장 차단 | 수집하지 않음 |
| 개인참여코드 `personal` | 인증된 회원의 대화만 사용 | 기존 기준 유지 |
| 단독 관리자 `admin` | 활성 MFA로 본인의 기존 관리자 대화만 사용 | 기존 기준 유지 |
| 비회원 `locked` | 기록 잠금, 개인참여코드 안내 | 기존 기준 유지 |
| 만료·확인 실패 | 요청 거절 | 수집하지 않음 |

- `X-Beagu-Session`이 있으면 공통 인증 서버의 `beagu_participation_auth_v2` 검증 결과를 우선한다.
  공유 세션은 별도 관리자 인증 정보가 있어도 기록을 쓰거나 읽을 수 없다. 검증 결과가 모순되면 거절한다.
- 개인인증은 레벨 0·1·2 모두 가능하다. 대화 전용 회원 키를 사용하며 기기나 세션별로 바뀌지 않는다.
  기존 관리자 기록을 새 개인 계정으로 이관하지 않는다. 대화 ID가 있으면 본인 소유임을 확인한 뒤에만 처리한다.
- 목록, 본문, 질문 문맥, 삭제, 이어쓰기 모두 소유자로 한정한다. 인증이 없으면 401로 거절한다.
- 공통비밀번호로 질문하다 잠금 버튼을 누르면 개인참여코드 입력 창을 연다. 인증을 마치면 이전 화면과
  입력 내용을 비우고 새 세션을 시작한다. 이전 대화를 소급 저장하지 않는다.
- 개인 참여와 별도 로그인 정보가 함께 남은 경우 웹은 참여코드 세션만 보낸다. 서버에 자격 정보가
  혼합되어 도착하면 대화 내역을 사용하지 않는다.

### 요청·응답 계약 (`POST`, `Content-Type: application/json`)

| `action` | 본문 | 응답 |
|---|---|---|
| `list_threads` | — | `200 { status:"ok", threads:[{ id, title, created_at, updated_at }] }` — 내 스레드 최신 **30개**, `updated_at desc` |
| `get_thread` | `thread_id` | `200 { status:"ok", thread:{ id, title, created_at, updated_at }, messages:[{ id, role, content, payload, ai_level, created_at }] }` — 메시지는 `id asc`, 최대 500행 |
| `delete_thread` | `thread_id` | `200 { status:"ok" }` — 내 스레드만 삭제(메시지는 `on delete cascade`), 없거나 남의 스레드면 삭제 0행 후 같은 `{ status:"ok" }`(멱등, 존재 여부 비노출) |

- 거절: 로그인 없음 `401 auth_required`, UUID 아님 `400 invalid_thread_id`,
  내 스레드 없음 `404 not_found`, DB 실패 `503 error`(문구는 "대화 기록을 불러오지 못했습니다…").
- 로그에 남기는 코드는 `chat_history_unavailable`·`chat_thread_viewed`·
  `chat_thread_deleted`뿐이고 질문 원문·토큰·계정 id는 남기지 않는다.

### `ask`의 대화 저장

- 서버가 소유자를 확인하고 `save_history === true`인 경우에만 저장한다. 저장 직전에 인증과 레벨을 다시 확인한다.
- `thread_id`를 생략해야 새 대화를 만든다. 존재하지 않는 대화와 다른 회원의 대화는 모두 404를 반환한다.
  형식이 맞지 않으면 400, 소유권 조회에 실패하면 503을 반환한다. 이때 새 대화나 질문 로그를 만들지 않는다.
- 별도 개발 평가용 화면은 `?qa_eval=1`로 연다. 개인 대화 내역을 요청하지 않고 `save_history: false`를 보낸다.
  공통비밀번호의 질문 수집 금지와 기존 한도는 이 옵션과 무관하게 적용한다.
- 공통비밀번호 기록 금지와 세션 응답을 지원하는 서버를 먼저 적용한다. 새 웹은 이 응답을 확인할 수 없으면
  참여코드 질문을 보내지 않는다. 이전 웹 화면은 새로 고침해야 한다.
- 저장 내용: `user` 메시지(`content`: 질문 원문, `payload`: null) + `assistant`
  메시지(`content`: 응답 문장, `payload`: 응답 JSON 전체, `ai_level`: 응답의
  `ai_level`). `content`는 응답의 `message` → `result.message` →
  `clarify_question` → 서비스 FAQ 제목·답 → `status` 순으로 고른다.
- 저장하는 응답: `200`(answered·clarify·level_locked·service_answer)과
  `403 level_required`. `400`·`429`(한도·버스트)·`503` 오류와 남의 스레드
  거절(`403 forbidden` 등)은 저장하지 않는다.
- 저장 실패는 답변을 막지 않는다(`recordQuestion`처럼 시도하고 실패 코드
  `chat_history_failed`·`chat_history_touch_failed`만 로그). 새 스레드에
  메시지를 못 넣으면 빈 스레드를 정리(삭제)한다. 저장 실패 시 응답에
  `thread_id`가 붙지 않는다.

## 지역 초등학교 명부 — `region_schools` (2026-12-21)

"강원도의 학교들", "부산 연제구 초등학교 알려줘"처럼 **지역의 초등학교 명부**를
묻는 질문에 공개 명부 `public.schools`의 운영 초등학교 수와 예시 학교명을 답한다.
설문 통계가 아니라 이미 공개된 학교 기본 명부라 **Lv.0을 포함한 전 레벨**에 연다.

- 규칙 매칭(`matchRuleQuery`, core): 시도가 잡히고 카탈로그 문항 키워드가 하나도
  없을 때 `REGION_SCHOOL_KEYWORDS`(학교들·초등학교·초교·학교 목록·학교 알려·
  학교 수 등)가 있고 `REGION_SCHOOL_TOPIC_WORDS`(출근·근무·비율·퍼센트·친목·
  휴식·수업·시수·조사·통계·순위 등)가 **없으면** `{ intent:"region_schools", sido,
  sigungu, questionKey:null, year:null, value:null }`. 문항 키워드나 설문 주제어가
  있으면 기존 집계(`list`/`ratio`)·AI 해석에 맡긴다 — 예:「작년에 부산 초등학교들은
  토요일에 출근하는 편이었어?」는 region_schools가 아니라 토요근무 집계 질문이다.
  AI 해석 프롬프트에도 같은 구분(출근·근무·비율·통계를 함께 물으면 region_schools
  금지, ratio/list로 해석)을 넣는다.
- AI 화이트리스트(`validateAiQuery`): `intent:"region_schools"`는 `sido`(시도 정식명
  또는 null)와 `sigungu`(구·군·시 패턴, 선택)만 받고 둘 다 없으면 거절한다.
  `questionKey`·`year`·`value`·`schoolQuery`가 붙으면 거절한다.
- 조회: `public.schools`에 `select=SCHOOL_PUBLIC_COLUMNS` · `status=eq.운영` ·
  `school_kind=eq.초등학교` · (시도) `sido_standard=eq.<표기>` · (시군구)
  `address=ilike.*<시군구>*` · `order=school_name.asc` · `limit=15`,
  헤더 `Prefer: count=exact`로 `Content-Range`의 전체 수를 읽는다(service_role).
- 규칙 매칭 질의는 한도를 차감하지 않는다. AI 해석으로 `region_schools`가 된
  경우는 AI 해석 한도만 차감하고, 명부 조회 실패 시 환불한다.
- 응답(200):
  `{ status:"answered", intent:"region_schools", region:"강원특별자치도"|"부산광역시 연제구",
  sido, sigungu, total_schools, sample_schools:[{ school_id, school_name, address,
  support_office, school_url:"school-report.html?school_id=<id>" }] ( 최대 15 ),
  sample_limit:15, links:{ school_report:"school-report.html", home:"/" }, message }`
  — `message` 예: "강원특별자치도의 운영 중인 초등학교는 모두 512개교입니다. 예: … 등".
- 0개교면 `200 { status:"clarify", intent:"region_schools", total_schools:0, … }`
  (`clarify_question`·`assistant_reply`에 지역 이름 확인 안내, 차감분 환불).
- 질문 수집(`qa_questions`): `outcome:"answered"| "clarify"| "region_schools_unavailable"`.

## 자연어 안내 — `assistant_reply` 와 clarify 한도 환불 (2026-12-21)

고정된 되묻기 문구("어떤 지역·연도의 어떤 항목이 궁금하신가요? …")를
없애고, AI가 통계 질의로 해석하지 못한 경우(문항 없음·2026년 미승인·순위/점수 같은
제공하지 않는 질문)와 연도·문항이 맞지 않는 경우에 **짧고 친절한 한국어 안내**를
AI로 만들어 돌려준다.

- 실행 경로: ① AI 해석 결과가 검증을 못 넘어 `clarify`일 때 ② 해석된 질의의
  연도(예: 2026)나 문항(`yearIds`)이 공개 범위 밖일 때. `buildAssistantPrompt`는
  질문·오늘(KST)·시도·연도·문항 이름과 **지금 답할 수 있는 것**(공개 연도
  2023~2025, 카탈로그 항목 이름)만 넣는다. DB 값·계정 정보·토큰은 보내지 않는다.
- 진실성 규칙(프롬프트 고정): 숫자·비율·순위·점수·통계값을 절대 지어내지 말 것,
  배구지수는 점수·순위로 줄 세우는 서비스가 아니라고 말할 것, 2026년은 분야별 지수
  8종만 개인 참여코드 Lv.1 이상에서 개별 학교 단위로 공개되고 2026년 문항별 결과는
  아직 공개 전이라고 안내할 것, 지역이 있으면 공식 시도명과 그 지역
  질문 예를 제시할 것. 통계값(`result`·`value_label`)은 계속 DB/core 계산값만 쓴다.
- 응답(200): `{ status:"clarify", clarify_question:<안내 문장>, assistant_reply:<같은 문장>,
  clarify_options:[지역 맞춤 질문 예 4개], reply_source:"ai"|"fallback", ai_level, …usageFields }`
  — 기존 화면은 `clarify_question`·`clarify_options`를 그대로 그린다.
- `clarify_options`: 질문에 시도가 있으면 그 지역으로(`2025년 강원 토요근무 비율 알려줘`,
  `2025년 강원 친목회 비율 알려줘`, `2025년 강원 수업시수 비율 알려줘`, `강원 초등학교 알려줘`),
  없으면 `부산` 기본값. 시도 이름은 경계 검사(`detectSidoName`)로만 찾는다.
- 안내 AI 호출은 JSON 모드가 아닌 일반 텍스트(`callGemini(..., json=false)`·
  `maxOutputTokens:512`)로 받고, 실패하면 상황별 폴백 문구(`ASSISTANT_FALLBACK_POOLS`, Edge v32에서 도입)와
  `reply_source:"fallback"`으로 내려간다. 관리자에게만 실패 코드(`ai_provider_error`)를 싣는다.
- **한도 환불**: `outcome`이 `clarify`면 무료로 답을 못 준 것이므로 AI 해석으로
  차감한 일일 한도를 `qa_refund_*_daily_usage`로 환불한다(규칙 질의는 애초에
  차감하지 않는다). 학과 조회에서 학교를 못 찾거나 여럿이거나 연도·문항이 맞지
  않아 `clarify`가 된 경우도 같다. `answered` 응답은 종전대로 차감한다.

예시 학교 이름은 공개 문자열·프롬프트·문서·테스트에서 개인과 연관된 학교 이름 대신
중립적인 이름(해강초·경인초·한라초)만 쓴다. **다음 `school-qa.html` 업데이트**에서는
예시 칩의 개인 소속 학교 예시를 중립적 학교 예시(해강초·경인초·한라초 등)로 바꾸고
`intent:"region_schools"`와 `assistant_reply` 응답 렌더링을 추가해야 한다.

## 동명 학교 선택지·시도+학교명 규칙·AI 안내문 검증 (2026-12-22, Edge v31)

실사용에서 나온 버그 3건을 고친다(DB·시크릿·화면 변경 없음).

- **시군구 토큰에 「시」 포함 (`sigunguFromAddress`)**: 「강원특별자치도 춘천시 …」처럼
  시(市)가 시군구 표기인 주소도 선택지 라벨에 넣는다. 「세종특별자치시 …」처럼 시도
  이름 자체가 시로 끝나는 토큰은 시군구로 보지 않는다. 기존 「부산 금정구」·「대구 중구」·
  「울산 남구」 라벨은 그대로다.
- **시도+학교명 규칙 매칭 (`matchFullCatalogQuery`·`matchRuleQuery`)**:
  `hasSchoolInfoIntent(haystack, schoolQuery, removableTokens)`가 질문에 함께 적은
  시도 이름·별칭과 시군구 토큰(「강원」, 「춘천시」)을 남은 문자열에서 지운다.
  「강원 남산초등학교」 → `school_info`(sido 강원특별자치도), 「강원 춘천시 남산초등학교」
  → `school_info`(sido·sigungu 춘천시)로 매칭돼 규칙 경로(한도 미차감)로 답한다.
  문항 키워드가 있으면 종전처럼 `school_item`이 먼저고, 다른 낱말이 남으면(`알지?`)
  여전히 `question_missing`(AI 경로)이다. `js/school-qa-core.mjs` 사본도 바이트 동일.
- **동명 학교 선택지·목록 다듬기 (`findSchools`·`multipleSchoolClarify`)**:
  조회에 `order=sido_standard.asc,school_name.asc,support_office.asc,address.asc`와
  `limit=30`을 보내고, 클라이언트에서도 시도·학교명·지원청·주소·코드 순으로 정렬한 뒤
  최대 10곳(`MAX_CLARIFY_SCHOOLS`)만 되묻는다(종전 5곳). 선택지 라벨은
  `시도 시군구 학교명`이고, 같은 라벨이 남으면 지원청 → 주소 → 학교 코드를 덧붙여
  선택지가 서로 달라지게 한다(`buildSchoolClarifyOptions`). 시도가 좁혀진 질문
  (「강원 남산초등학교」)은 문구 앞에 「강원 지역에」를 붙인다. 이 헬퍼를
  `answerSchoolQuery`·`answerDomainIndex`·확장 계획의 모든 동명 학교 clarify에서
  함께 쓴다.
- **AI 안내문 검증 (`isMeaningfulAssistantReply`)**: `generateAssistantReply`가
  `sanitizeAssistantReply` 뒤 15자 미만이거나 인사말·사과·맞장구만 있는 문장
  (「안녕하세요」, 「네」, 「죄송합니다」 등)은 거절한다. 거절 시
  `logEvent("assistant_reply_rejected")`·실패 코드 `<provider>:low_quality_reply`를 남기고
  다음 제공자 또는 폴백 문구(`reply_source:"fallback"`)로 내려간다(Edge v32에서 첫 거절 앞에
  같은 제공자 재요청 1회와 상황별 폴백 풀을 넣었다 — 아래 v32 절 참고).
  `clarify_options`·시도 안내는 종전대로다.
- 회귀 테스트: `tests/school-qa-school-clarify-fixes.test.mjs` 10개. 합성 스냅샷에
  합성 남산초등학교 4곳(강원 춘천·강릉·홍천, 부산 금정)을 추가했다.

## AI 안내문 재요청·상황별 폴백 (2026-12-22, Edge v32)

실사용 지시: "고정문구를 바꾸지 말고 재요청을 해서 제대로 된 답을 받아야지" +
"고정문구를 둘거면 한 사용자에게 같은 대답이 안 가도록 상황에 따라 여러 문구를 만들되,
그때마다 AI를 통한 답이 더 효율적이다". 그래서 AI 안내문(`assistant_reply`)이 저품질일 때
고정 문구로 바로 넘기지 않고 같은 제공자에 재요청하고, 폴백은 AI가 끝내 실패했을 때만 쓴다.
(DB·시크릿·화면 변경 없음. 의도 해석 `interpretWithAi`·답변 문장 `finalizeAnswerText`는 그대로다.)

- **같은 제공자 재요청 (`generateAssistantReply`)**: `sanitizeAssistantReply` 뒤
  `isMeaningfulAssistantReply`를 통과하지 못한 응답(15자 미만 또는 인사말·사과·맞장구만)
  이면 `logEvent("assistant_reply_retry")`를 남기고 같은 제공자에 한 번 더 요청한다.
  총 2회 시도(`ASSISTANT_REPLY_MAX_ATTEMPTS = 2`)다. 재요청은 질문·사용자 프롬프트를
  그대로 두고 시스템 프롬프트 끝에 짧은 보강 한 줄(`ASSISTANT_REPLY_RETRY_NOTE`: "이전 응답은
  인사말뿐이거나 너무 짧았습니다. 질문에 맞는 안내 문장을 2~4문장으로 다시 써 주세요.")만
  덧붙인다. 재요청에서 정상 응답이 오면 `{ ok:true, text, provider }`로 채택한다.
- **두 번 다 저품질일 때만 다음 단계**: 두 번째 시도도 저품질이면
  `logEvent("assistant_reply_rejected")`·실패 코드 `<provider>:low_quality_reply`를 남기고
  다음 제공자로 넘어간다. 제공자 장애(`!result.ok`)·빈 응답(`empty_reply`)은 종전처럼
  재요청 없이 다음 제공자로 간다. 모든 제공자·시도가 실패하면 그때만
  `logEvent("assistant_reply_failed")`와 `reply_source:"fallback"`으로 내려간다.
  재요청은 같은 제공자에 한 번뿐이라 제공자 호출은 최대 2회(의도 해석 호출 별도)다.
- **상황별 폴백 풀 (`ASSISTANT_FALLBACK_POOLS`·`pickAssistantFallback`)**: 폴백은 단일 문장
  대신 세 상황(`general` 해석 실패 6개, `item_year_unavailable` 요청 연도 미공개 5개,
  `item_year_missing` 공개 승인 결과 없음 4개)의 문장 풀에서 고른다. 연도 미공개·문항 없음
  문구에는 질문에서 해석된 문항 이름과 공개 연도(`availableYears`)를 넣는다. 선택 지수는
  `질문 해시 + 10분 시간 구간 + 상황별 호출 순번`(모듈 상태)이라 같은 질문이 연달아 와도
  풀 안에서 서로 다른 문구가 나오고, 풀을 다 돌 때까지는 같은 문구가 반복되지 않는다.
  질문 원문·계정 식별자는 폴백 선택에도 로그에도 남기지 않는다.
- 회귀 테스트: `tests/school-qa-school-clarify-fixes.test.mjs`에 첫 저품질→재요청 정상 채택,
  두 번 다 저품질→폴백, 재요청 상한(제공자 호출 수), 폴백 비반복·상황별 문구 3건을 추가·갱신했다.
  하네스 `setAssistantReply`는 배열을 받아 호출 순서별 모의 응답을 돌려준다.

## Gemini 4 Hydrogen 전환·타임아웃 상향 (2026-12-22, Edge v33)

사용자 지시: "하이드로젠 무료티어로 가자", "답이 느려져도 고품질이라면 좋다".
배구지수 AI 대화방 Edge `beagu-school-qa-v1`의 AI 제공자를 기존 Gemini API 키·무료 티어
그대로 `gemini-4-hydrogen`(2026-11-12 GA)으로 바꾸고, 생각 토큰까지 기다리도록 타임아웃을
올렸다(DB·`school-qa.html`·`core.mjs` 변경 없음. 시크릿 `GEMINI_MODEL`만 변경).

- **모델·thinking (`callGemini`)**: 엔드포인트는 종전과 같은
  `generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`이고 모델 ID만
  바뀐다(시크릿 `GEMINI_MODEL = gemini-4-hydrogen`, 되돌림 값 `gemini-3.5-flash-lite`).
  JSON 모드(의도 해석)와 텍스트 모드(안내문·답변 문장) **모두**
  `generationConfig.thinkingConfig = { thinkingLevel: "HIGH" }`를 보낸다. Hydrogen은
  `LOW·MEDIUM·HIGH·XHIGH`를 받고 기본이 `HIGH`, GenerateContent REST 표기는 대문자다.
  `thinkingBudget`·`thinkingLevel:"MINIMAL"`·`temperature`·`topP`·`topK`는 Hydrogen이
  400으로 거절하므로 보내지 않는다.
- **출력 상한 (`maxOutputTokens`)**: 생각 토큰이 출력 토큰에 함께 계산되므로 종전 텍스트 모드
  `512`는 답을 자른다(Edge v32 스모크에서 안내문이 문장 중간에 끊긴 관찰). 텍스트 모드는
  Hydrogen REST 기본 상한과 같은 **65,536**으로 올렸다(Google 권고). JSON 모드는 종전처럼
  `maxOutputTokens`를 명시하지 않는다(기본 상한 65,536).
- **타임아웃**: `AI_INTERPRET_TIMEOUT_MS` 15,000 → **60,000**(의도 해석),
  `ANSWER_TEXT_TIMEOUT_MS` 10,000 → **45,000**(답변 문장, 래퍼·fetch 모두),
  `ASSISTANT_REPLY_TIMEOUT_MS = 30_000` 신설(안내문, `generateAssistantReply` 제공자 호출에
  `timeoutMs`로 전달, 저품질 재요청도 같은 30초). `AI_TIMEOUT_MS = 8,000`은 DB·인증 fetch
  공용으로 그대로다.
- **최악 대기 시간**: answered = 해석 60초 + 답변 문장 45초 = **105초**. clarify =
  해석 60초 + 안내문 30초×2회(v32 재요청 포함) = **120초**. 제공자는 Gemini 하나만
  설정되어 있어(workers·groq 키 없음) 다른 제공자로 넘어가는 추가 대기는 없다. Supabase
  Edge 요청 idle 타임아웃 150초(벽시계는 Free 150초·유료 400초) 안이지만 여유가 크지 않다.
- 회귀 테스트: `tests/school-qa-ai-answer-text.test.mjs` ⑥·⑦을 새 상수·실제 호출 타임아웃
  (60,000·45,000·8,000)으로 갱신하고, ⑧을 새로 넣어 하네스가 잡은 Gemini 요청 body 두 개
  (JSON·텍스트)의 `thinkingConfig.thinkingLevel === "HIGH"`·텍스트 `maxOutputTokens 65,536`·
  금지 필드 부재를 확인한다. `tests/school-qa-edge-contract.test.mjs`의 thinking·상한 계약도
  갱신했다.

## 활성화 전 체크리스트

- [x] 관리자 판정을 기존 사이트 방식과 정합 (허용목록+MFA+활성 세션)
- [ ] 로그인 세션 토큰을 화면(`getAccessToken`)에 연결
- [x] 문항 카탈로그 id를 실제 공개 카탈로그 Q id로 교체 (연도별 매핑)
- [x] 공개 집계 RPC(`qa_public_school_rows`) 본체를 승인된 공개 소스에 연결 (코드만, 마이그레이션 미적용)
- [x] 레벨별 차등 공개 설계 채택 여부 (`docs/school-qa-level-policy-proposal.md`, 별도 후보)
  — 2026-12-21 서버 레벨 검증(`X-Beagu-Session`·Lv.2 재확인)·`ai_level` 강제·
  응답 투영 구현. 공개 Lv.0은 `QA_ALLOW_PUBLIC_LV0` 기본 닫힘(별도 승인 사항)
- [x] core 모듈을 Edge에 연결 (규칙·검증·집계·한도 안내)
- [x] 제공자 장애 시 한도 환불, 분당 버스트 제한
- [ ] 마이그레이션 격리 DB 검증·백업·적용 승인
- [ ] AI 제공자 로그 보존·학습 정책 확인 후 키 연결
- [ ] `wrangler.jsonc` AI 바인딩 채택 여부 결정
- [ ] 홈 피드 진입 링크는 별도 후보에서 결정
- [x] 질문 수집 고지 문구·「질문 수집 안내」 화면 반영(보관 1년 제안)
- [x] 배구지수 자체 질문은 기존 안내·FAQ 문구로 답 (`SERVICE_FAQ` 16항목)
- [ ] 질문 수집(qa_questions) 마이그레이션 적용
- [ ] 로그인 회원 대화 기록(qa_chat_threads·qa_chat_messages) 마이그레이션 적용 — `20261221050000_beagu_school_qa_history_v1.sql`
- [ ] 화면(v2.01.18/19): 대화 목록·이력 렌더링, `thread_id` 이어 쓰기, 예시 칩 중립 학교명 교체
- [x] 지역 초등학교 명부(`region_schools`)·자연어 안내(`assistant_reply`)·clarify 한도 환불 구현
