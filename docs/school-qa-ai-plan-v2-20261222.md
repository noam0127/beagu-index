# 배구지수 AI Q&A 2차 — "진짜 AI 개입"(구조화 조회계획) 개발 결과 (2026-12-22)

석담님이 1차 보고를 보고 남긴 "AI가 실제로 개입하는거야? 디벨롭해줘 진짜"에 대한 2차 개발 결과다.
AI가 질문을 해석해 **구조화 조회계획(JSON)** 만 만들고, 서버가 화이트리스트로 검증해 승인된 공개 자료만
조회·계산하는 구조를 Edge Function(`beagu-school-qa-v1`)에 넣었다. 독립 브랜치 로컬 작업이며
**PR 생성·병합·Edge 배포·운영 DB 쓰기·시크릿 변경은 하지 않았다.**

- 브랜치: `dev/school-qa-ai-plan-v2-20261222` (기준 `origin/main` `6a495913` = 1차 PR #988 병합본)
- 실제 모델(Gemini) 실측은 **현재 라이브 v21(1차 배포본)** 을 대상으로만 했다. v2 코드는 배포 금지라
  실제 Gemini로 돌려 보지 못했고, v2는 core 단위 테스트 + 실제 `index.ts`를 Node로 구동한
  통합 테스트(모의 AI JSON)로만 검증했다. (7절에 정직하게 구분)


## 1. 실측 진단 (라이브 v21 · 2026-12-22 09:40~09:52 KST)

### 1-1. 확인한 라이브 상태
- Edge `beagu-school-qa-v1`: **version 21, ACTIVE** (관리 API 메타데이터 실측, `updated_at` 09:15 KST).
  이는 1차 PR #988 병합본이다. 2차 코드는 아직 라이브에 없다.
- 라이브 화면 `https://baeguindex.com/school-qa.html` 실측: 관리자(owner, `관리자` 배지) 세션으로
  `오늘 남은 질문 100회 / 100회`, AI 수준 `자세한 답변(smart)`가 기본. 관리자 미리보기 경로가 동작한다.
  (브라우저 저장 프로필의 관리자 세션이 유효해 TOTP 재인증은 필요 없었다.)
- 오늘 관리자 일일 사용량(`qa_daily_usage`): **1회** (answered AI 1건, clarify는 환불).

### 1-2. 25문항 라이브 실측 요약 (관리자 Lv.2 · smart)
질문은 `tests/fixtures/school-qa-eval-100.json`에서 골랐다: v2 기준으로 AI 경로가 될 45문항 중 15문항 +
규칙 경로 대조 4문항(회식 포함) + v21에서 규칙으로 끌리던 2026 전용 문항 질문 6문항. 모두 화면의 같은
채팅 스레드에서 실제로 보내고, 응답 화면과 `public.qa_questions`·`public.qa_daily_usage`(읽기 전용 SQL)로 대조했다.
원자료: `/workspace/work/qa-eval-v21-live/live_v21_qa_questions_20261222.json` (25행).

| 구분 | 건수 | 결과 |
|---|---:|---|
| 라이브 규칙(`matched_by=rule`) | 10 | answered 3 · clarify 7 |
| 라이브 AI(`matched_by=ai`, 실제 Gemini 호출) | 15 | answered 1 · clarify 14 |
| 합계 | 25 | answered 4 (16%) · clarify 21 (84%) · 일일 한도 사용 1회 |

- **AI가 실제로 답한 1건**: `한라초 신규교사가 근무하기 괜찮아?` → 실제 Gemini가 `school_item`
  (key `school_satisfaction`, 2025 Q17)로 해석 → `2025년 한라초등학교(제주)의 「학교 만족도」 공개 승인 대표값은 「1 ★★★★★ (매우 만족)」` · 한도 100→99.
- **AI 14건은 clarify**: 그중 13건 화면에 `[진단: gemini:intent_not_allowed · 출력: {}]`가 그대로 보였다.
  실제 Gemini가 v21의 좁은 프롬프트(5개 의도, key·라벨만 제공)에서 `{}`(빈 객체)를 돌려줬다는 뜻이다.
  (예: 071 배구지수 비교, 002·003·004·006 학생/교사/학급 수, 049·066·072·079·083·092·096·100).
  나머지 1건(018 육아시간)은 진단 없이 고정 되묻기 문구가 나왔다.
- **규칙 오매칭 실측(회식 등)**: 라이브 v21은 2026 전용(미승인) 문항 키워드로 규칙 매칭해 clarify로 닫았다.
  `qa_questions.question_key` 실측: `서울에서 회식에 빠져도 눈치 안 보는 학교는?` → `social_activity_opt_out`,
  `한라초 회식 안 가도 돼?` → `social_activity_opt_out`, `해강초 회식 자주 해?` → `staff_social_events`,
  `부산에서 조퇴 대면보고 없는 학교 알려줘`·`해강초 연가 자유롭게 쓸 수 있어?` → `leave_face_to_face_report`,
  `해강초 민주적인 학교야?`·`한라초 수직적인 분위기야?` → `decision_making_style` — 모두 `question_year=2025`로
  기록되고 clarify로 떨어졌다(승인 연도가 없는데 기본 연도 2025로 채워진 것).
  이들은 AI 해석을 거치지 않은 **규칙 가로채기**다.
- **2025 선택지 라벨 갈림 실측**: `부산 초등학교들은 조퇴할 때 교감에게 말하고 가야 해?`(규칙, ratio)의 라이브 응답은
  `가장 많이 나온 답은 「1 그런 일이 존재한다는 게 믿을 수 없다」 … 유효 응답 학교 102개교 중 58개교(57%)`.
  같은 보기가 `1 …`(58개교)와 `① …`(5개교)로 갈려 1위 표가 58로만 집계됐다(합치면 63/102 = 61.8%).
- **규칙 대조 4문항**: `2025년 부산 토요근무 비율 알려줘` → 규칙 answered(「없다」 82/100개교 82%, 지역 전체 305개교,
  응답률 32.8%), `강원도의 학교들` → 규칙 answered(355개교), `부산 … 조퇴 구두보고` → 규칙 answered(위 라벨 갈림),
  `서울에서 회식…` → 규칙 clarify(위 오매칭).
- 1차 결과의 `100/100`은 로컬 모의 엔진 점수였고, 라이브 실제 Gemini는 이 표본에서 AI 경로 15건 중 1건만
  구조화 질의로 확정됐다. 1차 보고서의 한계 7번("실제 AI 품질 검증 안 함")이 그대로 확인됐다.

### 1-3. 100문항 기준 경로 분포(예상, 로컬 실행)
같은 core로 계산한 경로 분포(실제 호출 아님): 라이브 v21 규칙 60 · FAQ 5 · AI 35 → v2 규칙 50 · FAQ 5 · AI 45.
v2는 비교·추세·복합/추천·후속 문맥 질문 10건을 규칙에서 떼어 AI 구조화 계획으로 넘긴다.


## 2. v2 구조 — AI는 계획만, 서버가 검증·집행

### 2-1. 흐름
`요청 → (1) 인증·레벨(기존) → (2) 규칙 매칭(core.matchRuleQuery) → (2') 규칙이지만 상위 의도 신호면 접기(prefersAiPlan) →
(3) 미매칭이면 일일 한도 차감(기존) → (4) interpretWithAi → Gemini JSON →
(5a) 기존 5개 의도는 validateAiQuery(기존) → 기존 집행 경로
 (5b) 새 6개 의도는 validateAiPlan(신규) → answerExtendedPlan(신규 집행) → (6) 한도·환불·로그(기존 규칙과 동일)`

### 2-2. AI가 고를 수 있는 의도(화이트리스트)
기존 5개(`list`·`ratio`·`school_item`·`school_info`·`region_schools`)는 그대로 두고, 아래 6개를 추가했다.
AI 출력은 **JSON 객체 하나**이고 수치·SQL·답 문장을 만들지 않는다. 키마다 허용 키 집합이 따로 있다.

| 의도 | AI가 내는 JSON (요지) | 서버 검증 | 집행(승인 자료) | 최소 레벨 |
|---|---|---|---|---|
| `compare` ① 두 학교 비교 | `schoolQueries:[A,B]`, `metric:"question"\|"percentile"`, `questionKey`, `year`, `value` | 학교명 2개 형식, 승인 문항, 연도, 백분위는 key 금지 | 문항: `qa_public_school_rows`(각 학교 행) / 백분위: `beagu_lv1_school_sort_index.beagu_percentile_2025`(2025만) | Lv.1 |
| `region_compare` ② 두 시도 비교 | `sidos:[A,B]`, `metric:"question"`, `questionKey`, `value?`, `year?` | 시도 2곳·중복 금지, 승인 문항, 선택지는 그 해 선택지 | `qa_public_school_rows` + `aggregateSchools` + `projectAggregateForLevel`(시도 단위) | Lv.0 |
| `trend` ③ 연도별 변화 | `metric`, `questionKey?`, `schoolQuery?`, `sido?`, `sigungu?`, `year?` | 대상 하나 이상, 승인 문항, 백분위는 key 금지 | 2023·2024·2025 각 승인 연도만 시계열. 문항 없음/미승인/미응답/소표본을 구분 표기 | 학교 Lv.1 / 지역 Lv.0 |
| `composite_search` ④ 복합 조건(교집합) | `conditions:[{questionKey,value,positive}]`(1~3개), `sido`, `sigungu?`, `year?` | 조건별 승인 문항·승인 연도·그 해 선택지(번호 표기 정규화 후 카탈로그 표기로 치환), 문항 중복 금지 | 조건마다 학교별 대표값 집합 → 교집합. 교집합 3개교 미만 또는 유효 응답 풀 3개교 미만은 이름·수 비공개 | Lv.1 |
| `interpretation` ⑤ 지표 해석·범위 안내 | `topic`(8종 중 하나), `questionKey?` | topic 화이트리스트 | 서버 고정 문구(`INTERPRETATION_NOTICES`)만 응답. AI 문장·수치 없음 | 전 레벨 |
| `publication_pending` 공개 승인 전 안내 | `questionKey` | 카탈로그에 있고 **미승인**인 항목만(승인 항목을 넣으면 거부) | 2026 문항 정의·"공개 승인 전" 안내 + 가장 가까운 공개 문항(`PENDING_ALTERNATIVES`) 안내. clarify → 한도 환불 | 전 레벨 |

- 의도 설명: ⑤ interpretation topics = `index_meaning`, `index_not_provided`, `junior_teacher_ratio`, `privacy`,
  `not_surveyed`, `service_scope`, `judgment_limit`, `missing_data`.
- **수치·SQL은 AI가 만들지 않는다**: 계획 JSON에는 숫자 통계 필드가 없다. 모든 문장·수치는 서버가 승인 자료에서
  계산·조합한다(비교·시도 비교·추세·교집합 모두 core `representativeValue`/`aggregateSchools`/`projectAggregateForLevel` 경유).
- **권한·한도·소표본 규칙 불변**: Lv.0 문서화된 잠금(level_locked 200), 일일 한도 5/15/40/100, 분당 버스트,
  clarify 환불, 3개교 미만 비공개, 2026 미승인 차단 모두 기존과 같다.

### 2-3. 프롬프트(질문 해석 AI) — 카탈로그를 충분히 싣는다
- v21 프롬프트는 카탈로그를 `{key,label}`만 보냈다. v2는 93키 전체에 대해
  `{key, label, status:"approved_public"|"unpublished", years:[승인 연도], aliases:[키워드·일상 표현 전량], options:{연도:[선택지…]}, min_level}`을 보낸다
  (요청 payload 약 22,000자, 실험상 1차 5키 대비 증가하지만 Gemini 입력 한도 안).
- 시스템 프롬프트에 6개 의도의 JSON 형식, "approved_public이고 years에 있는 연도만 실제로 답한다",
  "unpublished 항목만 있는 질문은 publication_pending", "지역 수직성 지수·평균·순위는 만들지 말고 interpretation",
  "후속 질문은 previous의 학교·문항·지역·연도를 이어받아 완성하라", "수치·비율·순위·SQL을 만들지 말라"를 넣었다.
- AI로 보내는 값은 여전히 질문·카탈로그(공개 메타데이터)·지역명·허용 연도·직전 문맥뿐이다(회원·학교별 값·원응답 없음).

### 2-4. 후속 질문 문맥 ⑥
- 응답에 `plan_context`(intent·questionKey·year·value·sido·sigungu·schoolQuery·schoolQueries·sidos·metric·topic 중 유효 필드)를
  실어 보낸다. 클라이언트가 이걸 `context`, `previous_question`으로 다음 `ask`에 함께 보내면, 서버가
  `sanitizePlanContext`(허용 키·형식·1,500자 제한·인젝션 패턴 검사 — 위반 시 문맥 전체 폐기)로 정리해
  AI 프롬프트 `previous`에 넣는다.
- 로그인 회원은 `thread_id`만 보내도 된다: 서버가 본인 스레드의 직전 assistant 메시지 payload에서
  `plan_context`를 읽고(본인 소유 확인 `user_id=eq.`), 직전 질문 원문과 함께 AI 프롬프트에 넣는다.
  라이브 화면(로그인 회원은 같은 대화에 thread_id를 보냄)은 이 경로로 바로 후속 문맥이 이어진다.
- AI는 이전 문맥을 받아 완성된 계획(예: "그럼 작년에는?" → 같은 school_item·같은 문항, year만 변경)을 내고,
  서버는 그 계획을 다시 전체 검증한다(문맥은 신뢰 근거가 아니다).
- 한계: 익명 Lv.0은 서버에 대화 상태가 없어 클라이언트가 context를 보내야 한다. 저장소 `main`의
  `school-qa.html`은 1차 골격(TODO 자리표시자)이고 라이브 화면은 릴리스 브랜치 산출물(76KB)이라,
  라이브 화면의 익명 context 전달 배선은 이 브랜치 범위 밖이다(6-2절).

### 2-5. 규칙보다 AI를 우선하는 신호 (`core.prefersAiPlan`)
규칙(결정적 키워드)은 교육청 권한 밖의 상위 의도를 표현하지 못한다. 다음 신호가 있으면 규칙 결과를 접고
AI 해석으로 보낸다(한도 차감은 기존 AI 경로와 동일):
- 비교: `비교`, `어느 쪽`, `어디가 더`, `더 편/좋/적/많/높/낮/수직/민주`, `중 어디`, `두 학교`, `둘 중`
- 변화: `보다`, `줄었`, `늘었`, `없어졌`, `생겼`, `좋아졌`, `나빠졌`, `변화`, `시계열`, `4년간`
- 복합·추천: `추천`, `찾아줘`, `싫은데/싫고`, `없는 학교`, `안 하는 학교`, `안 해도`, `적은 학교`, `많은 학교`, `좋은 학교`
- 문맥 후속: `그럼 작년에는?` 같은 짧은 연도 후속, 직전 문맥의 문항이 있을 때 학교 이름만 바꾼 `해강초는?`
예: `부산 토요근무가 2023년보다 줄었어?`(규칙이면 2023 비율로 가로챌 질문) → AI `trend`.
단순 규칙 질문(`2025년 부산 토요근무 비율 알려줘`, `부산 초등학교들은 조퇴할 때 …`, `강원도의 학교들`)은 그대로 규칙(한도 미차감).


## 3. 함께 고친 기존 결함

### 3-1. "회식" 오매칭 (미승인 2026 항목으로 규칙이 끌고 감)
- 원인: `matchFullCatalogQuestions`가 2026 전용(미승인) 문항까지 규칙 매칭에 포함했다. `회식` 키워드로
  `social_activity_opt_out`(2026 Q01) 등이 걸려 연도 해석(기본 2025)에서 clarify로 떨어졌다.
- 수정(`js/school-qa-core.mjs`):
  1. 규칙 매칭은 승인 문항을 우선한다. **미승인 문항이 더 길게 일치하면** 규칙을 확정하지 않고
     `{ok:false, reason:"publication_pending_candidate"}`로 AI 해석에 넘긴다(승인 문항이 같거나 더 길면 승인 규칙).
  2. AI는 이런 질문을 `publication_pending`으로 받고, 서버가 "2026 Q01, 공개 승인 전" + 가장 가까운 공개 문항
     (`PENDING_ALTERNATIVES`: `social_activity_opt_out→social_club_coercion`, `leave_face_to_face_report→leave_verbal_report`,
     `sick_leave_extra_permission→sick_leave_availability`, `opinion_pressure→meeting_speaking_climate` 등)을 안내한다.
     합치지 않는다는 점을 문구에 넣는다.
  3. 로컬 계획기(`planSchoolQaQuestion`)는 회식 빈도(`회식 자주`)를 `staff_social_events`(2026 Q36, 미승인)로 잇고
     대면보고·반대 의견·회식 빈도 힌트를 추가해 1차 100문항 기대 동작을 유지했다.
- 효과: `서울에서 회식에 빠져도 눈치 안 보는 학교는?`이 규칙에서 빠져 AI로 간다(로컬: planner → unpublished notice,
  Edge v2: AI publication_pending). 라이브 v21에서 관찰된 6개 2026 전용 규칙 가로채기(014·017·024·025·043·044)도
  같은 원인이라 함께 AI 경로로 이동한다(v2 경로 분포 참고).

### 3-2. 2025 선택지 라벨 갈림 ("1 …" vs "① …")
- 원인: 운영 `qa_public_school_rows`가 돌려주는 2025 Q01 대표값이 학교마다 `① 그런 일이…`(5개교)와
  `1 그런 일이…`(58개교) 두 표기로 저장돼 있고, `representativeValue`가 문자열 그대로 묶어 표가 갈렸다.
  (`1점: …` 척도 표기와 2025의 원형 숫자 표기가 섞인 문항도 같은 유형)
- 수정: `optionLabelKey`(①·①~⑳·`N점:`·`N.`·`N ` 접두 제거 후 비교)와 `canonicalOptionDisplay`(숫자 순번 → ①~⑳ 표시;
  `1점:`·`1회미만`·`1년에 1번`처럼 숫자로 시작하는 선택지 문구는 그대로)를 추가해
  `representativeValue`·`aggregateSchools`(값 필터·복수선택 중복 제거·분포 합산)에 적용했다.
  2023~2026 공개 선택지 전체에서 이 정규화로 충돌하는 서로 다른 선택지는 0건임을 감사로 확인했다(3-3절).
- 효과(실측 데이터 형태 재현): 부산 2025 Q01 102개교 → 58 + 5 = **63개교(61.8%)가 「① 그런 일이 존재한다는 게 믿을 수 없다」**로 합산.
- 남는 데이터 문제: 같은 문항 응답에 자유서술형 문자열(예: `구두보고는 없지만 조퇴 사유를…` 1개교)이 섞여 있어
  이는 임의로 보기에 합치지 않고 그대로 둔다(별도 데이터 품질 과제).

### 3-3. 그 밖의 정리
- `isApprovedCatalogItem`: top-level `publicationStatus`가 없으면 연도 항목으로 판정(혼합 카탈로그 방어).
- 로컬 평가 엔진의 미조사 안내에 Lv.0 잠금을 넣었다가 기대 매트릭스와 충돌해 되돌리고, 대신 힌트 매핑으로 해결.


## 4. 검증 결과 (모두 로컬 · 네트워크 0건)

| 테스트 묶음 | 결과 |
|---|---|
| 기존 회귀: `school-qa-core` 65 + `eval-100`·`item-coverage`·`conversation` 19 = **84개** (기존 테스트 파일 무수정) | **84/84 통과** |
| 신규 core 단위: `tests/school-qa-ai-plan.test.mjs` | **12/12 통과** |
| 신규 Edge 통합: `tests/school-qa-edge-plan-v2.test.mjs` (실제 `index.ts` 구동) | **14/14 통과** |
| 로컬 모의 100문항 평가(`scripts/run-school-qa-eval.mjs`) | 100/100 · 종합 100 · 보안위반 0 (변화 없음) |

### 4-1. Edge 통합 테스트가 실제로 하는 일
`tests/helpers/school-qa-edge-harness.mjs`가 Node 22의 TypeScript 타입 스트리핑(`--experimental-strip-types`)으로
**실제 `supabase/functions/beagu-school-qa-v1/index.ts`를 import·실행**한다(Deno 전역 최소 스텁). `fetch`를 가로채
- Supabase RPC/REST(`qa_public_school_rows`, `schools`, `beagu_lv1_school_sort_index`, 한도/버스트 RPC, `qa_questions`, `qa_chat_*`)는
  합성 스냅샷으로, Gemini `generateContent`는 시험이 지정한 **모의 AI JSON(scripted)** 으로 응답한다.
- 검증 항목(14):
  1. 프롬프트 카탈로그: 93키, 별칭 전량, 승인 연도, 연도별 선택지, 미승인 상태 구분, payload 키는 question/catalog/regions/years/previous뿐.
  2. `compare` 문항 비교(Lv.1): 두 학교 대표값·우열 아님 문구·plan_context.
  3. `compare` 백분위(Lv.1 2025 값) / Lv.0 level_locked(값 누출 0).
  4. `region_compare` Lv.0: 두 시도 분포·유효 응답 분모·국면별 계산 / 선택지 지정 비율.
  5. `trend` 문항·학교(Lv.1 잠금 포함)·지역(문항 없음 연도 표기) / `saturday_work` 2023·2024 문항 없음, 2025 4/6개교 66.7%.
  6. `trend` 백분위: 2025만, 2026 질의는 미승인 clarify(환불).
  7. `composite_search`: 교집합 3개교(가람·나래·라온/유효 7개교), 1~2개교 private(이름·수 비노출), Lv.0 level_locked.
  8. `interpretation`: topic만 고르고 문장은 서버 고정.
  9. 공개 승인 전(회식): 규칙 미매칭 → AI 호출 → publication_pending → 2026 Q01·공개 승인 전·대안 문항·환불.
  10. 후속 문맥(클라이언트 context): 규칙 응답 plan_context → "그럼 작년에는?" → 2024 Q02 값, 프롬프트 previous 확인,
      "해강초는?"이 school_info 규칙으로 새지 않음.
  11. 규칙 접기: `부산 토요근무가 2023년보다 줄었어?` → AI trend / 단순 규칙 질문은 AI 미호출·한도 0.
  12. AI 출력 방어: SQL 섞은 값·허용 밖 키·미승인 문항 compare → clarify·환불·원문 비노출. 문맥 조작(허용 키·인젝션·폭주)은
      화이트리스트만 통과 또는 통째로 폐기.
  13. 라벨 정규화(실제 집계 경로): `4 안 하면…` + `④ 안 하면…` 합산 2개교, `1 …` 항목 없음.
  14. 로그인 스레드 문맥: `thread_id`만으로 서버가 직전 답변 payload의 plan_context를 읽어 후속 해석에 사용.

### 4-2. 실행 명령
```bash
N=/workspace/node-v22.24.0-linux-x64/bin/node
$N --test tests/school-qa-core.test.mjs tests/school-qa-edge-contract.test.mjs \
  tests/school-qa-eval-100.test.mjs tests/school-qa-item-coverage.test.mjs tests/school-qa-conversation.test.mjs
#   # tests 84 · pass 84
$N --test tests/school-qa-ai-plan.test.mjs            # 12 pass
$N --experimental-strip-types --test tests/school-qa-edge-plan-v2.test.mjs   # 14 pass
$N scripts/run-school-qa-eval.mjs                     # 100/100 (로컬 모의)
```


## 5. 실제 Gemini 실측 (라이브 v21 대상 · v2 검증 아님)

- 위 1-2절이 이번 작업에서 한 실제 모델 실측의 전부다: 2026-12-22 09:45~09:51 KST, 관리자 미리보기(Lv.2, smart)로
  라이브 v21에 25문항을 실제 전송. AI 경로 15건 중 실제 Gemini가 구조화 질의로 확정한 것은 1건(058), 14건은 clarify
  (13건 출력 `{}`), 규칙 경로 10건 중 answered 3·clarify 7.
- 이 실측은 **v21의 프롬프트·화이트리스트(5개 의도)** 에 대한 것이다. v2의 새 프롬프트·`validateAiPlan`·집행은
  실제 모델로 실행되지 않았다(배포 금지 + 시크릿 미변경). v2는 시험용 모의 AI JSON으로만 검증했다.
- 따라서 "v2가 실제 Gemini에서 의도대로 계획을 내는지"는 **배포 전 검증 공백**으로 남는다. 배포 후 같은 100문항
  데이터셋(`tests/fixtures/school-qa-eval-100.json`)으로 실측할 것을 권한다. 이번에 실시하지 못한 v2 예상 AI 45문항 중
  30문항도 그때 함께 돌리면 된다.


## 6. 남은 한계·차단 (숨기지 않음)

1. **v2 실제 모델 검증 0건**: 위 5절. Edge 배포·PR은 이 작업 범위 밖.
2. **익명 Lv.0 후속 문맥 배선**: 서버는 `context`/`previous_question`을 받으면 처리하고 로그인은 `thread_id`로 처리한다.
   저장소 `main`의 `school-qa.html`은 자리표시자 골격이고 라이브 화면은 릴리스 브랜치에서 나오므로, 라이브 화면이
   `plan_context`를 다음 요청에 되돌려 보내도록 하는 배선은 중앙 릴리스 쪽 작업이 필요하다(이번 브랜치에서 main 골격 수정은 되돌림).
3. **Deno 런타임 미검증**: Deno가 없어 `deno check`·Deno 실행은 못 했다. Node 타입 스트리핑으로 실제 `index.ts`를
   import·실행해 14개 통합 시험을 통과했지만, Deno API 차이(`Deno.env` 등)는 배포 후보 단계에서 확인 필요.
4. **백분위 근거의 범위**: v2의 백분위 비교·추세는 `beagu_lv1_school_sort_index.beagu_percentile_2025`(Lv.1 공개, 2025만)만
   쓴다. 2023·2024 시계열·2026 백분위는 Q&A에서 안내하지 않는다(임의 계산 안 함). 공개된 백분위 소스가 바뀌면 이 배선도 바꿔야 한다.
5. **지원하지 않는 범위**: 전국 단위 집계, 교육지원청 단위 집계, 지역별 수직성 지수 비교·순위·평균 점수는 v2도 만들지 않는다
   (AI가 `interpretation: index_not_provided` 등으로 안내). 100문항 중 061·065·066·070·085 등은 이 범위.
6. **시군구·복합 조건**: `composite_search`는 시도(또는 시군구) 단위로 승인 집계 행이 있는 학교만 센다. 조사 참여 학교
   외의 학교는 포함하지 않는다(문구에 명시). `sido` 시군구 명부 검증은 `DEFAULT_SIDO`에 sigungu 목록이 있는 경우만 한다.
7. **2026 공개 승인 상태 미확인**은 1차와 같음: 저장소 근거상 Q&A RPC가 2026을 열지 않아 unpublished로 다룬다.
8. **이번 실측의 표본 한계**: 라이브 25문항은 v2 예상 AI 45문항 중 15문항 + 규칙 대조 4 + v21 규칙 가로채기 6이며,
   나머지 75문항은 이번에 라이브로 돌리지 않았다. 표본 선택이 AI 경로로 치우쳐 전체 100문항의 answered 비율과 다르다.
9. **관리자 화면 스레드 부작용**: 라이브 화면으로 관리자 계정의 Q&A 채팅 기록에 시험 질문이 저장됐다(관리자 본인 스레드).
   회원 데이터·회원 한도는 건드리지 않았고, 관리자 일일 한도 1회만 사용(나머지 clarify는 환불).


## 7. 브랜치·변경 파일

- 브랜치: `dev/school-qa-ai-plan-v2-20261222` (from `origin/main` `6a495913`), 원격 push. PR·병합·배포 없음.
- 수정:
  - `js/school-qa-core.mjs` — `optionLabelKey`·`canonicalOptionDisplay`(라벨 정규화), `representativeValue`·`aggregateSchools` 적용,
    `isApprovedCatalogItem`·승인 우선/미승인 pending 규칙 매칭, `TOPIC_HINTS` 보강, `prefersAiPlan`,
    `validateAiPlan`·`sanitizePlanContext`·`planContextFromQuery`, `AI_PLAN_INTENTS`·`INTERPRETATION_TOPICS/NOTICES`·`PENDING_ALTERNATIVES`
  - `supabase/functions/beagu-school-qa-v1/core.mjs` — 위 core 사본(바이트 동일, `cmp` 확인)
  - `supabase/functions/beagu-school-qa-v1/index.ts` — 프롬프트 카탈로그 확장(`buildPromptCatalog`), `interpretWithAi`의 plan 검증·반환,
    `answerExtendedPlan`(6개 의도 집행), `prefersAiPlan`에 따른 규칙 접기, `plan_context` 응답 필드,
    `loadThreadContext`(로그인 스레드 문맥), `INTERPRET_OPTIONS` WeakMap(기존 호출 시그니처 유지)
  - `tests/fixtures/school-qa-eval-result-latest.json` — 로컬 평가 최신 실행 결과(100/100, 경로 분류 갱신)
  - (`tests/helpers/school-qa-local-engine.mjs`는 시험 중 고쳤다가 원복해 최종 변경 없음)
- 신규:
  - `tests/helpers/school-qa-edge-harness.mjs` — Edge `index.ts` Node 구동 + 합성 스냅샷·모의 Gemini 하네스
  - `tests/school-qa-ai-plan.test.mjs` — core 단위 12
  - `tests/school-qa-edge-plan-v2.test.mjs` — Edge 통합 14
  - `docs/school-qa-ai-plan-v2-20261222.md` — 이 문서
- 작업 워크스페이스 증거(저장소 밖): `/workspace/work/qa-eval-v21-live/live_v21_qa_questions_20261222.json`(라이브 25행),
  `ai_cases_45.json`(v2 예상 AI 45문항 목록), `/workspace/tmp/core_v21.mjs`(비교용 v21 core).
