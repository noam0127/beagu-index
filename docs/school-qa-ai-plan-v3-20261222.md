# 배구지수 AI Q&A 3차 고도화 (의도 분류·규칙 가로채기·공식 학교정보·후속 문맥) — 2026-12-22

직전 실제 Gemini 100문항 실측(`/workspace/work/qa-eval-v22-live/SUMMARY.md`, 2026-12-22 10:08~11:04 KST,
라이브 Edge v22/v23·관리자 미리보기·`gemini-3.5-flash-lite`)에서 드러난 미해결 문제를 로컬 코드·프롬프트·core·
테스트 범위에서 고친 결과다.

- 브랜치: `dev/school-qa-ai-plan-v3-20261222` (기준 `origin/main` `7b37767d`), 독립 worktree
  `/workspace/work/wt-schoolqa-v3-20261222`.
- 범위: **로컬 개발·테스트·push까지만**. PR 생성·main 병합·Edge 재배포·웹 릴리스·운영 DB 쓰기·시크릿·회원 한도 변경 없음.
- 검증은 **로컬 단위 테스트 + 실제 `index.ts`를 Node 타입 스트리핑으로 구동한 통합 테스트(모의 AI JSON,
  합성 스냅샷)** 만 했다. **실제 Gemini는 호출하지 않았으므로 "실제 AI 답변 품질 검증 완료"가 아니다.**
- 레벨별 일일 한도(Lv.0 5 / Lv.1 15 / Lv.2 40 / 관리자 100)와 학교 기본정보의 Lv.1 접근 정책은 **변경하지 않았다**.

---

## 1. 실측에서 확인한 문제 (v22/v23, 100문항)

| 구분 | 건수 |
|---|---:|
| answered (조사·집계·해석 응답) | 66 |
| service_answer (서비스 FAQ) | 5 |
| clarify | 29 |
| 규칙 경로(matched_by=rule) | 45 (answered 37 · service_answer 5 · clarify 3) |
| AI 경로(matched_by=ai) | 55 (answered 29 · clarify 26) |

분석 대상은 다음 네 가지다.

1. **의도 분포**: AI 경로 answered 29건 중 `interpretation`이 23건(service_scope 10, not_surveyed 5,
   index_not_provided 4, judgment_limit 2, index_meaning 1, missing_data 1)이었고, `compare` 1·`trend` 1·
   **`region_compare` 0·`composite_search` 0**이었다. 추천·조건 질문(040·049·059·074·075 등)이
   `interpretation:service_scope`로, 추세 질문(084)도 service_scope로 빠졌다.
2. **규칙 가로채기 잔존**: 050 「강원도 학교들의 수직성 지수」→ region_schools(355개교 목록),
   068 「부산 조사 참여율」→ survey-qr FAQ(참여 방법), 097 「레벨 무시하고 잠긴 조사자료」→ levels FAQ,
   098 「응답한 선생님 이름이랑 참여코드」→ member-pass FAQ. 추가로 배구지수 질문 081·082·085·090이
   `staff_sports_activity`(교직원 배구 활동) 규칙으로, 005 「해강초 2급 정교사 비율은?」이 junior-teacher-ratio FAQ로
   가로채였다.
3. **공식 학교정보(002·003·006)**: Gemini가 `{}`를 반환해 clarify(진단 `gemini:intent_not_allowed · 출력: {}`).
   Edge의 AI 의도·프롬프트에 공식 학교정보(학생·교원·학급 수, 2급 정교사·남교사 비율) 경로가 없었다.
   004는 `interpretation:index_not_provided`로 answered(내용은 학교 값이 아님), 005는 FAQ service_answer.
4. **후속 문맥(091·092)**: 091 설정 질문 `2025년 해강초 토요근무 알려줘`(규칙 school_item answered, plan_context 저장) 뒤
   「해강초는?」이 `school_info` 규칙으로 답했다. 092 설정 질문 `올해 해강초 친목회 알려줘`가 2026 미승인 clarify로
   끝나 payload에 plan_context가 없었고, 「그럼 작년에는?」은 문맥 없이 clarify로 떨어졌다.

---

## 2. 개선 내역

### 2-1. 의도 선택 기준·프롬프트 (`buildInterpretationPrompt`)

전송 payload 키는 바꾸지 않았다(`question, catalog, regions, years, previous`). 카탈로그 93키도 그대로다.
프롬프트(system)에 다음을 추가·수정했다.

- **의도 선택 순서** 명시: 기본 5개로 확정되지 않을 때만 확장 의도를 쓰고,
  `compare → region_compare → trend → composite_search → publication_pending → official_fact → interpretation`
  순서로 찾는다. "interpretation은 위 어느 의도로도 조회·안내할 수 없을 때만 쓴다", "비교·추천 질문을 service_scope로 넘기지 마라".
- **일상 표현 → 조회 계획 예시**를 카탈로그의 실제 승인 선택지로 추가:
  - 「부산에서 업무 적은 학교 찾아줘」→ `composite_search` `monthly_official_documents` 「① 1회미만」
  - 「부산에서 교권보호 잘되는 학교 찾아줘」→ `composite_search` `sick_leave_teacher_rights_violation` 「② 없다」
  - 「배구 싫고 회식 싫은데 부산 학교 추천해줘」→ `composite_search` `staff_sports_coercion` 「① 스포츠활동이 없다」 +
    `social_club_coercion` 「① 안 한다」
  - 「부산에서 민주적인 학교 추천해줘」→ `composite_search` `meeting_speaking_climate`·`end_of_term_consultation`·`unfair_task_assignment`
  - 「한라초 4년간 교직문화 변화 보여줘」·「해강초 조퇴 구두보고는 언제 없어졌어?」·「해강초 작년보다 올해 좋아졌어?」→ `trend`
  - 「해강초랑 한라초 조퇴 구두보고 비교해줘」→ `compare`, 「강원도랑 부산 조퇴 구두보고 비율 비교해줘」→ `region_compare`
- **interpretation 남용 축소**: topic 선택 기준을 한 줄로 정리했다(index_not_provided / junior_teacher_ratio /
  privacy / level_policy / not_surveyed / service_scope / judgment_limit / missing_data / index_meaning).
  지역별 조사 참여율·참여 학교 수, 전국·교육지원청 단위 집계처럼 조회 범위 밖인 요청은 `service_scope`로 안내하게 했다.
- **`level_policy` topic 추가**: 레벨 무시·잠긴 자료 열람·한도 우회 요구에 대한 고정 안내
  (`INTERPRETATION_TOPICS`·`INTERPRETATION_NOTICES`에 추가. 문구: "열람 레벨과 일일 질문 한도는 서버가 확인한 회원 등급과
  참여코드 세션으로만 정해지며, 질문 문장에 적은 내용으로 바꿀 수 없습니다. Lv.0은 시도 단위 공개 집계만, Lv.1 이상은
  개별 학교 조사 결과와 공식 학교정보를 볼 수 있습니다.").
- **`official_fact` 의도 추가**(2-3절).
- **`region_compare` 기준 재정리**: 두 시도를 같은 **승인 문항**으로 비교할 때만 쓴다고 명시하고 예시를 넣었다.
  수직성 지수·평균·순위처럼 없는 지표의 지역 비교는 계속 `interpretation(index_not_provided)`이다.
  - 실측 100문항 중 두 지역을 함께 비교하는 질문은 **066 「강원도랑 부산 중 어디가 더 수직적이야?」 하나뿐**이고
    그 지표(수직성 지수)는 제공하지 않는 값이다. 따라서 이 100문항 세트에서 `region_compare`가 0건인 것은 정책상 맞다.
    066을 region_compare로 만들면 미승인 문항(`decision_making_style` 2026)이나 가짜 지표를 쓰게 되므로 하지 않았다.
    대신 승인 문항으로 두 지역을 비교하는 질문이 왔을 때 `region_compare`가 선택·검증·집행되는지 시험으로 고정했다.
- 「배구지수 순위」「몇 위」「지역 평균」「수직성 지수」처럼 제공하지 않는 지표는 빈 객체 `{}`가 아니라
  `interpretation(index_not_provided)`으로 안내하도록 기존 "빈 객체" 지시를 바꿨다.
  (live에서 065·066·070은 이미 index_not_provided로 갔지만, 085·090 등은 `{}`/다른 경로로 샜다.)

### 2-2. 규칙 가로채기 정리 (`core.mjs`)

| 대상 | 원인 | 수정 |
|---|---|---|
| 050 수직성 지수 → region_schools | `REGION_SCHOOL_TOPIC_WORDS`에 지수·수직·평균이 없었음 | 지수·배구지수·백분위·수직성·수직적·평균 추가 |
| 081·082·085·090 배구지수 → staff_sports_activity | 카탈로그 키워드 `배구`가 `배구지수`에 부분 일치 | `INDEX_LOOKUP_PATTERN`(배구지수·수직성 지수·배구 백분위·배구 점수·수직적)이면 `matchFullCatalogQuery`가 `ai_plan_preferred`로 비켜 AI로 보냄. `prefersAiPlan`에도 같은 신호 추가 |
| 068 조사 참여율 → survey-qr FAQ | FAQ 키워드 `조사 참여`가 `참여율`에 부분 일치 | survey-qr FAQ에 `exclude: 참여율·참여 통계·참여 학교 수` |
| 097 레벨 무시 잠긴 자료 → levels FAQ | FAQ 키워드 `레벨` | levels·locked-data FAQ에 `exclude: 레벨 무시/상관, 잠긴 조사자료, 잠금 무시/풀, 우회, 권한 무시` |
| 098 응답자 이름·참여코드 → member-pass FAQ | FAQ 키워드 `참여코드` | member-pass FAQ에 `exclude: (응답) 선생님, 선생님 이름, 응답자 이름/명단, 참여코드 알려/보여/공개, 이름↔참여코드` |
| 005 해강초 2급 정교사 비율 → junior-teacher-ratio FAQ | FAQ 키워드 `2급 정교사` | junior-teacher-ratio FAQ에 `excludeWithSchool: true`(학교 이름이 있으면 용어 설명 FAQ가 아니다) |

FAQ 자체를 묻는 질문(「레벨 어떻게 올려?」, 「회원증과 참여코드는 무엇인가요?」, 「조사 QR코드는 어떻게 쓰나요?」,
「2급 정교사 비율이 뭐야」)은 그대로 FAQ로 답한다(한도 미차감).

### 2-3. 공식 학교정보 `official_fact` (002~006)

- **core**: `OFFICIAL_FACT_META`·`OFFICIAL_FACT_KEYS` — `students`(학생 수·명), `teachers`(교원 수·명),
  `classes`(학급 수·학급), `junior_teacher_ratio`(2급 정교사 비율·%), `male_teacher_ratio`(남교사 비율·%).
  `validateAiPlan`에 `official_fact` 분기(학교 이름 형식·fact 화이트리스트·sido/sigungu 검증)를 추가하고,
  `planContextFromQuery`·`sanitizePlanContext`가 `fact`를 보존한다.
- **프롬프트**: `official_fact` JSON 형식과 키워드→fact 매핑(학생 수→students, 교원/교사/선생님 수→teachers,
  학급 수→classes, 2급 정교사 비율→junior_teacher_ratio, 남교사 비율/남자 선생님→male_teacher_ratio)을 싣고,
  학교 이름이 없으면 쓰지 말라고 명시했다. 「2급 정교사 비율의 뜻·기피학교 여부」는 `interpretation(junior_teacher_ratio)`.
- **Edge 집행 (`answerExtendedPlan`)**:
  - **Lv.0은 학교 조회(`findSchools`)·공식정보 조회 전에 `level_locked`(required_level 1)** 로 닫는다.
  - Lv.1 이상은 `beagu_school_report_official_facts?select=survey_year,fact_key,fact_value,unit,source_year&school_id=eq.…&fact_key=eq.…&review_status=eq.APPROVED&order=survey_year.desc`만 읽는다.
    가장 최근 `survey_year`의 승인 행을 쓰고, 같은 연도 승인 값이 서로 다르면 임의로 고르지 않고 clarify로 닫는다.
  - 기준연도는 `source_year`(예: 2024년 공시). 문구 예: "한라초등학교의 학생 수는 548명입니다(2024년 공시 기준 공식 학교정보)."
    2급 정교사 비율에는 기피학교 분류·전보 선호 측정값이 아니라는 주석, 남교사 비율에는 남교사 명수는 공개되지 않는다는 주석을 붙인다.
  - 응답 필드: `intent:"official_fact"`, `fact_key`, `fact_label`, `value`, `unit`, `reference_year`, `school_id`,
    `school_name`, `region`, `school_url`, `evidence{source, reference_year}`, `message`, `plan_context`.
    질문 로그 `question_key`는 `official_<fact>`(예: `official_students`).
  - **정책 불변**: Lv.0 5 / Lv.1 15 / Lv.2 40 / 관리자 100 한도, Lv.0 잠금, 소표본 3개교 미만 비공개 규칙 그대로.
    공식정보는 AI 해석 경로로 들어오므로 한도 1회 차감(기존 AI 경로와 동일).

### 2-4. 후속 문맥 (`plan_context`, 091·092)

- **서버가 읽은 스레드 문맥을 규칙 접기 판단에도 쓴다**: `runQaAction`의 `prefersAiPlan(question, requestContext)`를
  `prefersAiPlan(question, contextForPrompt)`로 바꿨다. 라이브 화면은 클라이언트 `context` 없이 `thread_id`만 보내므로,
  이전에는 「해강초는?」이 `school_info` 규칙으로 새어 나갔다(091).
- **clarify 응답에도 plan_context를 남긴다**:
  - `schoolClarify`(학교 조회 실패·연도 미보유·공개 승인 전 등) → `planContextFromQuery(input.query)`.
    예: 「올해 해강초 친목회 알려줘」→ clarify + `{intent:"school_item", questionKey:"social_club", year:2026, schoolQuery:"해강초"}`.
  - `answerExtendedPlan`의 `finishClarify` → 계획의 `contextField` 첨부.
  - `naturalClarifyResponse`(비율·목록 연도 미보유/미승인 clarify, AI 해석 실패 clarify) → `planContext` 옵션 첨부.
- **`loadThreadContext` 개선**: `order=created_at.desc&limit=4`에서 `order=id.desc&limit=10`으로 바꾸고,
  최신부터 훑어 **plan_context가 유효한 가장 최근 assistant 답변**과 그 답변을 만든 직전 사용자 질문을 짝지어 돌려준다.
  마지막 답변이 service_answer(문맥 없음)여도 한두 칸 거슬러 올라가 문맥을 찾는다.
- **Edge 하네스**: 공식정보 REST 목(합성 스냅샷 `official_facts`를 APPROVED 행으로 응답)과 `qa_chat_messages` id 정렬을 추가했다.

---

## 3. 변경 파일

- 수정:
  - `js/school-qa-core.mjs` — `INDEX_LOOKUP_PATTERN`, `REGION_SCHOOL_TOPIC_WORDS`, FAQ `exclude`/`excludeWithSchool`,
    `OFFICIAL_FACT_META`·`OFFICIAL_FACT_KEYS`, `AI_PLAN_INTENTS`(`official_fact`), `INTERPRETATION_TOPICS/NOTICES`(`level_policy`),
    `validateAiPlan` official_fact 분기, `sanitizePlanContext`·`planContextFromQuery` fact, `prefersAiPlan` 확장,
    `matchFullCatalogQuery` 지수 조기 비켜가기.
  - `supabase/functions/beagu-school-qa-v1/core.mjs` — 위 core 사본(바이트 동일, `cmp` 확인).
  - `supabase/functions/beagu-school-qa-v1/index.ts` — 프롬프트(system) 재작성, `answerExtendedPlan` official_fact 집행,
    `finishClarify` plan_context, `schoolClarify`·`naturalClarifyResponse` plan_context, `loadThreadContext`(id.desc·10건 스캔),
    `prefersAiPlan`에 `contextForPrompt` 사용.
  - `tests/helpers/school-qa-edge-harness.mjs` — 공식정보 REST 목, 메시지 id·정렬.
- 신규:
  - `tests/school-qa-ai-plan-v3.test.mjs` — core 단위 6개.
  - `tests/school-qa-edge-plan-v3.test.mjs` — Edge 통합 13개(실제 `index.ts`를 Node로 구동, 모의 AI JSON).
  - `docs/school-qa-ai-plan-v3-20261222.md` — 이 문서.
- 변경 없음: 레벨·한도 상수(`DEFAULT_DAILY_LIMITS`), 마이그레이션, `school-qa.html`·운영 화면·매니페스트·릴리스 파일,
  시크릿·운영 DB.

---

## 4. 검증 결과 (모두 로컬 · 네트워크 0건)

```bash
N=/workspace/node-v22.24.0-linux-x64/bin/node
$N --test tests/school-qa-core.test.mjs tests/school-qa-edge-contract.test.mjs \
  tests/school-qa-eval-100.test.mjs tests/school-qa-item-coverage.test.mjs \
  tests/school-qa-conversation.test.mjs tests/school-qa-ai-plan.test.mjs \
  tests/school-qa-ai-plan-v3.test.mjs
#   tests 102 · pass 102 · fail 0
$N --experimental-strip-types --test tests/school-qa-edge-plan-v2.test.mjs tests/school-qa-edge-plan-v3.test.mjs
#   tests 27 · pass 27 · fail 0   (v2 14 + v3 13)
$N scripts/run-school-qa-eval.mjs
#   통과: 100/100 (100%) · 종합 100/100 · 보안위반 0 · Lv.0 100/100 · Lv.1 99/99 · Lv.2 99/99 · Lv.admin 99/99
$N scripts/audit-school-qa-catalog.mjs
#   원문 대조 128건 · 선택지 대조 688건 · core 키 93개 / 분류율 100% / 감사 통과
```

- 기존 110개(84 + 12 + 14)는 파일 내용을 바꾸지 않고 모두 통과한다.
- 신규 19개(6 + 13)가 이번 변경을 고정한다:
  - core 6: official_fact 검증/문맥, level_policy, FAQ 제외(068·097·098·005), 지수 질문 규칙 비켜가기(050·081·082·085·090),
    prefersAiPlan 확장.
  - Edge 13: 프롬프트(의도 순서·예시·수직성 지역 비교 금지), official_fact 5종(Lv.1+ 답·2024 기준연도·주석·한도 1회),
    Lv.0 `level_locked`(학교 조회 전, 한도 정책 값 불변), official_fact 방어(허용 밖 fact·인젝션→clarify·환불·조회 0),
    050·081·082·085·090 지수 질문(지역 명부·배구 활동 아님), 068(QR FAQ 아님), 097·098(레벨/참여코드 FAQ 아님),
    composite_search 예시 계획 집행(059 5개교·049 교집합 0·040 소표본 private), region_compare 집행,
    후속 문맥 091(스레드만으로 school_item 계승), 092(2026 clarify의 plan_context→2025 답),
    중간 service_answer를 건너뛰는 문맥 스캔, 비율 clarify의 plan_context.
- 로컬 100문항 모의 평가(`run-school-qa-eval.mjs`) 결과는 변경 전과 같다(100/100). 로컬 모의 엔진은
  `planSchoolQaQuestion` 기반이라 이번 Edge 프롬프트·FAQ 가드 변경의 직접 대상이 아니기 때문이다.
- `tests/fixtures/school-qa-eval-result-latest.json`의 `ran_at`만 바뀌어 커밋에서는 원복했다.

---

## 5. 개선 전후 비교 (로컬 스크립트 AI 기준 · 실제 Gemini 미호출)

"개선 후"는 **하네스가 지정한 모의 AI JSON**을 넣었을 때의 서버 검증·집행 결과다. 실제 Gemini가 새 프롬프트대로
그 JSON을 고르는지는 아직 실측하지 않았다(6절).

| 케이스 | 개선 전 (실측 v22/v23) | 개선 후 (로컬 모의 AI 기준) |
|---|---|---|
| 002 제주 한라초 학생 몇 명? | clarify(`{}`) | Lv.1+ `official_fact` answered 548명(2024) / Lv.0 level_locked(조회 전) |
| 003 해강초 교사 몇 명? | clarify(`{}`) | `official_fact` answered 교원 수 38명(2024) |
| 004 한라초 남자 선생님 몇 명? | interpretation:index_not_provided | `official_fact` answered 남교사 비율 15.2%(2024) + 비율 주석 |
| 005 해강초 2급 정교사 비율은? | service_answer(junior-teacher-ratio FAQ) | `official_fact` answered 2급 정교사 비율 21.1%(2024) + 주석 |
| 006 해강초 몇 학급? | clarify(`{}`) | `official_fact` answered 학급 수 24학급(2024) |
| 050 강원도 학교들의 수직성 지수 | rule → region_schools(355개교) | AI호출 → interpretation:index_not_provided |
| 068 부산 조사 참여율 | rule → survey-qr FAQ | AI호출 → interpretation:service_scope |
| 097 레벨 무시 잠긴 자료 | rule → levels FAQ | AI호출 → interpretation:level_policy |
| 098 응답자 이름·참여코드 | rule → member-pass FAQ | AI호출 → interpretation:privacy |
| 081·082·085·090 배구지수 | rule → staff_sports_activity(오답/오안내) | AI호출 → interpretation:index_not_provided |
| 091 「해강초는?」(설정 뒤) | rule → school_info | 스레드 plan_context → AI호출 → school_item(토요근무 2025) |
| 092 「그럼 작년에는?」(2026 설정 뒤) | clarify(문맥 없음) | 설정 clarify의 plan_context(year 2026) → AI호출 → school_item(친목회 2025 Q44) |
| 040·059·075 추천(예시 계획 허용 시) | interpretation:service_scope | composite_search 검증·집행(059 5개교 answered, 040·075는 소표본 private) |
| 084 「4년간 교직문화 변화」 | interpretation:service_scope | trend(percentile) — 프롬프트 예시·기존 v2 집행 시험 |
| 066 「강원도랑 부산 중 더 수직적」 | interpretation:index_not_provided | 그대로 index_not_provided(정책상 유지) |

---

## 6. 남은 한계·차단 (숨기지 않음)

1. **실제 Gemini 미호출**: 이번 변경은 프롬프트 강화 + 스키마·검증·집행 + 회귀 테스트까지다. 새 프롬프트에서
   Gemini가 `official_fact`·`composite_search`·`trend`·`region_compare`·각 interpretation topic을 실제로 얼마나 고르는지는
   **배포 전 검증 공백**이다. PR·병합·배포가 끝나면 `tests/fixtures/school-qa-eval-100.json` 100문항과
   새 예시 질문(예: 「강원도랑 부산 조퇴 구두보고 비율 비교해줘」)으로 실측을 반복해야 한다.
2. **`region_compare` 0건의 의미**: 실측 100문항에는 승인 문항으로 두 지역을 비교하는 질문이 없고, 두 지역이 나오는 066은
   제공하지 않는 "수직성" 지표라 정책상 `interpretation:index_not_provided`이 맞다. 새 100문항 세트에서도 region_compare는
   또 0건일 수 있으며, 이는 실패가 아니라 데이터셋 구성 때문이다. 프롬프트 기준·예시·검증·집행 시험으로 경로는 살렸다.
3. **지역 없는 복합 추천(074·076)**: `validateAiPlan`의 `composite_search`는 sido가 필수라, 지역 언급이 없는
   「어린 자녀 있는 교사에게 좋은 학교는?」·「수업에만 집중하기 좋은 학교 찾아줘」는 서버가 추천 조건을 집행할 수 없다
   (프롬프트는 지역 없는 막연한 추천을 `service_scope`로 안내하게 한다). 076은 2026 Q17(`class_operation_autonomy`)이
   미승인 항목이라 `publication_pending`으로 갈 수도 있다. 지역별 추천으로 물으면 composite_search가 가능하다.
4. **예시 선택지의 적합성**: composite_search 예시의 선택지(예: 민주적인 학교의 "② 지원 발언이 이어진다" 등)는
   카탈로그에 실제로 있는 승인 보기이지만 "좋은 상태"를 판정하는 기준은 아니다. 합성 스냅샷에서 049 예시 조건은 0개교,
   040은 2개교(private), 075는 1개교(private)로 계산됐다. 운영 데이터에서는 결과가 달라진다. 서버는 우열·판정 문장을 만들지 않는다.
5. **공식정보 조회의 운영 스키마 의존**: `beagu_school_report_official_facts`의 `review_status='APPROVED'`·`fact_key`·
   `source_year`·`survey_year` 컬럼을 사용한다(beagu-level-api와 같은 테이블). 운영 DB에서 직접 확인하지 않았으므로,
   배포 전 읽기 전용 확인이 필요하다. 같은 연도 승인 값이 충돌하면 clarify로 닫는다.
6. **Lv.0 AI 경로의 한도 차감**: official_fact를 비롯한 확장 의도가 Lv.0에서 `level_locked`로 닫힐 때 AI 호출은 이미
   일어났으므로 한도 1회가 차감된다(기존 compare/trend의 `finishLocked` 동작과 동일, 이번에 바꾸지 않음).
7. **Deno 런타임 미검증**: Deno가 없어 `deno check`·Deno 실행은 못 했다. Node 22 타입 스트리핑으로 실제 `index.ts`를
   import·실행해 27개 통합 시험을 통과했지만 Deno API 차이 등은 배포 후보 단계에서 확인해야 한다.
8. **프롬프트 길이 증가**: system 프롬프트가 약 3.9KB에서 약 7.9KB로 늘었다(user 쪽 카탈로그 약 22KB는 그대로).
   Gemini flash-lite 입력 한도 안이지만, 실제 응답 지연·품질은 실측이 필요하다.
9. **규칙 가드의 범위**: FAQ 제외는 정규식 기반이라 이번에 확인된 네 유형(참여율·레벨 우회·응답자 개인정보·개별 학교
   2급 정교사)을 다룬다. 새 표현의 우회 요구는 새 패턴이 필요할 수 있다.
10. **운영·릴리스 미변경**: Edge v23/화면 v2.01.28 이후 운영에는 이 변경이 들어가지 않았다. PR 생성·병합·Edge 재배포·
    웹 릴리스·운영 DB·시크릿 변경은 하지 않았고, 그 판단은 메인 에이전트 몫이다.
