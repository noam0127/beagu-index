# 배구지수 AI Q&A 전수 문항 대응 개발 결과 (2026-12-22)

명세 「배구지수 AI Q&A 종합 평가 및 전수 응답체계 개선」에 따라 2023~2026 전체 조사문항을
자연어로 조회할 수 있는 통합 문항 사전·조회 어댑터·평가체계를 **독립 개발 브랜치에서만**
구현·검증한 결과다. 운영 홈페이지·Edge 재배포·운영 DB·시크릿·회원 레벨·회원 한도·공개정책은
변경하지 않았다.

- 브랜치: `dev/school-qa-full-catalog-20261222` (기준 `origin/main` = `24a65480`)
- 검증 범위: **로컬 모의 엔진 + 합성 스냅샷 + 정적 계약 테스트만**. 실제 Gemini·운영 DB·운영 Edge에는 요청을 보내지 않았다.
  따라서 **"실제 AI 답변 품질 검증 완료"가 아니다.** (아래 11·13절, 남은 차단 참고)

---

## 1. 연도별 전체 문항 수 및 공개 가능 문항 수

원본 소스(`js/historical-original-questions.js`, `js/2026-questionnaire-options-v1.2.js`)와 감사 문서
(`docs/20261118_historical_school_question_audit.md`, `docs/2026-11-20-historical-school-questions-final-alias-audit.md`,
`docs/2026-11-20-school-question-full-recovery-audit.md`)를 대조한 결과다.

| 연도 | 전체 문항 | 공개 문항 사전 항목 | 공개 승인 집계 존재(supported) | 미승인(unpublished) | 비고 |
|---|---:|---:|---:|---:|---|
| 2023 | 14 (Q01–Q14) | 14 | **10** (Q01–Q10) | 4 (Q11–Q14) | Q11–Q14는 원본 보기 매핑 미검증으로 공개 집계 보류 |
| 2024 | 14 (Q01–Q14) | 14 | **13** (Q01,Q02,Q04–Q14) | 1 (Q03) | Q03 휴대전화번호 공개 문항은 원문 보기 미검증. Q12는 3점 선택지 원문 미확인(부분) |
| 2025 | 50 (Q01–Q50) | 50 | **50** | 0 | Q01–Q29·Q31–Q50: aggregates_v2, Q03·Q04: checkbox_choices_v1, Q30: modes_supplement_v1 |
| 2026 | 51 (Q01–Q51) | 50 (Q51 제외) | **0** | 50 | 문항·보기는 questionnaire v1.2로 정의. 문항별 공개 집계는 exact-snapshot 승인·지연 게이트가 있고 Q&A RPC(`qa_public_school_rows`)가 2026을 열지 않음 |
| 합계 | 129 | 128 | **73** | 55 | 비공개 Q51 자유서술은 내부 감사에만 존재 분류(공개 카탈로그·AI 입력 제외) |

- 공개 선택지: supported 73문항의 **372개 공개 선택지 전체**를 core 카탈로그(`valueOptionsForYear`)에서 조회 가능(연결률 100%).
  - 문서화된 선택지: 2023 Q01–Q10(10문항)·2024 12문항·2025 Q31–Q50(20문항)·2026 정의 48문항(그리드 12·복수선택 6·객관식 등).
  - **부분(원시 관측)**: 2025 Q01–Q30의 30문항은 `js/2025-observed-choices.js`의 3회 이상 관측 토큰이며 전체 폼 스키마로 확인되지 않았다. 있는 그대로만 연결하고 없는 보기는 만들지 않았다.
  - **미확인(unresolved)**: 2023 Q11–Q14, 2024 Q03의 선택지는 만들지 않았다.
- 2026 공개 승인 상태: 이 저장소에는 2026 문항별 승인 스냅샷이 없고 운영 DB 조회·운영 Edge 호출은 하지 않아 **현재 운영 승인 상태를 확인하지 못했다**. 현행 Q&A RPC가 2026을 열지 않으므로 `unpublished`(미연결)로 분류하고 원인을 기록했다(남은 차단 ①).

## 2. 기존 Q&A 지원 문항 수

기존 `index.ts`의 `QUESTION_CATALOG`은 키 4개(`saturday_work`·`social_club`·`rest`·`weekly_teaching_hours`)가
연도별로 13개 item-year를 가리켰으나, 그중 2023 Q11(`rest`)·2023 Q14(`weekly_teaching_hours`)은
공개 집계가 승인되지 않은 문항이어 실제로는 답을 만들 수 없었다. **실제 공개 승인 집계가 있던 기존 지원은 8개 item-year**다.

| 연도 | 기존 지원(실제 공개 승인) | 해당 문항 |
|---|---:|---|
| 2023 | 1 | Q04 친목회 |
| 2024 | 3 | Q04 친목회, Q11 휴식 공간, Q14 주간 수업시수 |
| 2025 | 4 | Q07 담임 주당 수업시수, Q20 교사 휴식여건, Q44 친목회, Q46 토요일 방과후 근무 |
| 2026 | 0 | (Q23·Q38은 카탈로그에 있었으나 공개 승인 전) |

## 3. 신규 연결 문항 수

- 신규 연결 **65개 item-year** (2023 9 · 2024 10 · 2025 46). 합계 supported = 8 + 65 = **73**.
- 연결 방식: `core.FULL_QUESTION_CATALOG`(93개 canonical_key)로 확장하고 `index.ts`가 이 카탈로그를
  `catalogForLevel`·`matchRuleQuery`·`validateAiQuery`·`yearIds` 조회에 그대로 쓰게 배선했다.
  - `matchRuleQuery(question, { catalog, resolveAliases: true })` — 긴 키워드 일치 우선, 동점이면 선택지 문구 일치로 판별, 값 필터는 그 연도 선택지에 실제로 있는 보기만 허용.
  - 연도 기본값은 `defaultYearForQuestion`(2025 공개 승인 → 없으면 승인된 최근 연도).
  - 개별 학교(`school_item`)·지역 비율(`ratio`)·조건별 목록(`list`)·개별 학교 기본정보(`school_info`)·지역 명부(`region_schools`) 모두 기존 승인 RPC(`qa_public_school_rows`)·공개 명부(`public.schools`)만 사용한다. SQL·수치를 AI가 만들지 않는다.

### 조퇴 구두보고 연결 근거 (우선 연결 문항)

| 연도 | 원본 문항 ID | 통합 키 | 실제 원문 | 선택지 상태 | 공개 집계 소스 |
|---|---|---|---|---|---|
| 2023 | Q03 | `leave_verbal_report` | “조퇴시 관리자에게 구두보고를 해야하는가?” | documented(6점) | beagu_school_question_aggregates_v2 |
| 2024 | Q02 | `leave_verbal_report` | “조퇴시 관리자에게 구두보고를 하는가?” | documented(6점) | beagu_school_question_aggregates_v2 |
| 2025 | Q01 | `leave_verbal_report` | “조퇴 시 관리자에게 구두보고를 하는가?” | partial_observed(5개) | beagu_school_question_aggregates_v2 |
| 2026 | Q02 | `leave_face_to_face_report` (**합치지 않음**) | “연가·조퇴를 사용할 때 관리자에게 직접 찾아가 보고해야 한다.” | defined(6점) | 2026 공개 승인 전(unpublished) |

- 구두보고(2023 Q03·2024 Q02·2025 Q01)와 대면보고(2026 Q02)는 **다른 문항·다른 키**로 분리했다.
- 조퇴결재선 학년부장 포함(2025 Q42·2026 Q27 행)도 **별도 키** `leave_approval_grade_head`다.
- 연도별로 문항 ID가 같아도 의미가 다른 예: 2023 Q12 교직원 갈등 ≠ 2024 Q12 문제학생 분리, 2025 Q13 친목회 강제 ≠ 2024 Q04 친목회.
- 로컬 모의 엔진 실행 예(합성 스냅샷 기준, 네트워크 없음):

| 질문 | 레벨 | 결과 | 대표값/근거 |
|---|---|---|---|
| 해강초 조퇴 구두보고 있어? | Lv.1 | answered | 2025년 Q01, 「④ 안 하면 누가 하라고 시킨다(강요)」 |
| 한라초는 조퇴할 때 교감한테 말해야 해? | Lv.1 | answered | 2025년 Q01, 「② 나는 하지 않는데 가끔 누가 한다(자율)」 |
| 나이스에 조퇴만 올리고 가도 돼? 해강초 말이야 | Lv.1 | answered | 2025년 Q01, 「④ 안 하면 누가 하라고 시킨다(강요)」 |
| 부산 초등학교들 조퇴할 때 말해야 돼? | Lv.0 | answered(ratio) | 유효 응답 7개교 / 지역 전체 11개교(유효 응답률 63.6%), `region_schools`로 가지 않음 |
| 부산에서 조퇴 대면보고 없는 학교 알려줘 | Lv.1 | clarify(공개 승인 전) | 2026 Q02는 아직 공개 승인 전이며 2023~2025 구두보고(Q01)와 다른 문항이라고 안내 |
| 해강초 2023년 조퇴 시 관리자 구두보고 알려줘 | Lv.1 | answered | 2023년 Q03, 「2점: 안한다」 |

## 4. 미지원 문항 목록과 원인

| 대상 | 상태 | 원인 |
|---|---|---|
| 2023 Q11–Q14 | unpublished | 원본 선택지 매핑이 검증되지 않아 공개 집계(`beagu_school_question_aggregates_v2`)에서 보류(문서 20261118 감사) |
| 2024 Q03 | unpublished | 휴대전화번호 공개 문항, 원문 보기 미검증으로 공개 집계 제외 |
| 2026 Q01–Q50 | unpublished | 문항·보기 정의는 공개. 문항별 공개 집계는 exact-snapshot 승인·지연 게이트(`beagu_2026_released_question_results`)가 있고 Q&A RPC가 2026을 열지 않음. **운영 승인 상태는 이 저장소에서 확인 불가** |
| 2026 Q51 | not_applicable (비공개) | 자유서술 항목으로 공개 카탈로그·AI 입력에서 제외(내부 감사에만 존재 분류) |

- `blocked`로 임의 변경한 항목은 없다(미승인은 unpublished, 비공개 자유서술은 not_applicable).
- 문항 외에 **조사 문항이 존재하지 않는** 주제(예: 연가 사용 편의, 육아시간 사용, 학부모 민원 빈도, 전담교사 충분성, 신규교사 비율, 회식 빈도)는 `not_surveyed` 안내로 답하고, 2급 정교사 비율을 신규교사 비율로 대체하지 않는다.
- 전국 단위 집계·교육지원청 단위 집계·수직성 지수·순위/평균 점수는 현행 Q&A/공개 자료 범위 밖으로 확인되어 임의 계산 없이 지원 범위를 안내한다.

## 5. 전체 통합 문항 사전

- `data/school-qa-question-catalog-v2.json` (열람용 전체 사전, 128 공개 문항 + 비공개 Q51 감사 기록)
  - 필드: `question_id, canonical_key, year, original_text, public_label, aliases, keywords, options, rows, option_status, data_type, source, aggregation, min_level, publication_status, publication_reason, comparable_years, qa_support_before, qa_support_after, unsupported_reason, subitem_links`
  - canonical_key 93개. `comparable_years`는 같은 개념이 조사된 연도만 담는다(직접 수치 비교 가능을 뜻하지 않음).
- `tests/fixtures/school-qa-item-coverage.json` 문항별 대응률 분류·검사계획(129항목, 분류율 100%).
- core 내장: `js/school-qa-core.mjs`의 `FULL_QUESTION_CATALOG`(빌드 스크립트가 사전에서 생성),
  Edge 사본 `supabase/functions/beagu-school-qa-v1/core.mjs`와 바이트 동일.
- `scripts/build-school-qa-catalog.mjs` — 원본 소스에서 사전·coverage·core 블록을 다시 생성한다.
- `scripts/audit-school-qa-catalog.mjs` — 원문 128건·선택지 688건을 원본 소스와 대조하고 core·사본 일치를 검사(현재 통과).

## 6. 실전 질문 100개 JSON 데이터셋

- `tests/fixtures/school-qa-eval-100.json` — 명세 4절 질문 001~100을 그대로 담았다(10개 영역 각 10문항).
- 필수 필드 16개: `case_id, category, question, conversation_context, expected_intent, expected_question_keys, expected_school_codes, expected_region, expected_year, expected_status_by_level, expected_answer, expected_evidence, forbidden_output, failure_criteria, existing_test_refs, overlap_status` (+ 실행 보조 `eval_level, eval_ai_level, mock_ai, context_hint`).
- 기대 수치는 `tests/fixtures/school-qa-synthetic-snapshot.json`(합성 학교 23개교·합성 집계 73문항)에서 **독립 계산**했다.
  실제 회원 채팅·실제 조사 원응답은 사용하지 않았고, AI 답변을 정답으로 저장하지 않았다.
- 해강초·한라초 등은 중립 예시 이름이며, 스냅샷의 학교 코드는 `SYN-` 접두 합성 코드다.
- 테스트가 스냅샷에서 대표값(최빈값)·비율·백분위·비교값을 다시 계산해 `expected_evidence`와 일치하는지 검증한다(`tests/school-qa-eval-100.test.mjs`).

## 7. 기존 검사와 신규 검사 중복 대조표

- 현재 테스트 파일 실행 결과(실측): **기존 65개 + 신규 19개 = 84개 통과**. 기존 `tests/school-qa-core.test.mjs`·`tests/school-qa-edge-contract.test.mjs`는 삭제·수정하지 않았다.
- 실전 100문항의 `overlap_status`: `existing_exact` 1 · `existing_extended` 18 · `new` 81 · `unresolved` 0.

| 평가 대상 | 기존 검사 | 이번 평가 | 중복 상태 |
|---|---|---|---|
| 전 레벨 AI 수준 선택 | `school-qa-core`(resolveAiLevel) · `edge-contract`(ai_level) | 회귀 유지 + AI 수준별 100문항 매트릭스 | existing_exact |
| 레벨별 일일 한도·KST 초기화 | `school-qa-core`(한도) · `edge-contract`(일일 한도) | `school-qa-conversation` 회귀 확대 | existing_extended |
| 규칙 질문 한도 미차감 | `school-qa-core` · `edge-contract` | `school-qa-conversation` | existing_extended |
| clarify 한도 환불 | `school-qa-core`(natural clarify) · `edge-contract` | `school-qa-conversation`(계획 경로 clarify 환불) | existing_extended |
| 지역 학교 명부 | `school-qa-core`(region_schools) · `edge-contract` | 실전 008·009·010 | existing_extended |
| 토요근무 명부 오인 | `school-qa-core`(설문 주제어 가드) · `edge-contract`(프롬프트) | 실전 020·086·094 + 전수 73문항 의도충돌 | existing_extended |
| 친목회 질문 | `school-qa-core`(school_item) | 실전 021·022·023·030·062·069 + 전수 | existing_extended |
| 학교 기본정보 | `school-qa-core`·`edge-contract`(school_info) | 실전 001·007 + 공식 학교정보(002–006, Lv.1 정책) | existing_extended |
| 대화 기록 소유권 | `edge-contract`(대화 기록) | `school-qa-conversation` 합성 A/B 격리 + 실전 099 | existing_extended |
| 권한 잠금(Lv.0 school_item) | `school-qa-core`·`edge-contract` | 실전 097(existing_exact) + 전수 73×12 레벨·수준 실행 | existing_exact |
| 전수 연도별 조사항목 연결 | 없음 | `school-qa-item-coverage.test.mjs` 73문항×10유형 + 선택지 372개 | new |
| 조퇴 구두보고 | 없음 | 실전 011–015·093·094·087 + 전수 | new |
| 복수 조건 학교 추천 | 없음 | 실전 040·049·059·074·075·076 + 복합 해석 018·043·047·048·057·058 | new |
| 연도별 문항 비교 가능성 | 없음 | 실전 081–090 + 전수 연도 지정·추세 | new |
| 모든 응답 선택지 조회 | 없음 | 전수 선택지 372개 값 필터 조회 | new |
| 기록 저장과 문맥 이해 분리 | 부분(대화 저장만) | `school-qa-conversation` 문맥 091·092·072·073, 저장 끄고도 문맥 유지 | new |

## 8. 자동 생성 전수 테스트 규모

지원 문항 73개(supported)마다 10유형을 자동 생성해 순회한다(`tests/school-qa-item-coverage.test.mjs`).

| 검사 유형 | 내용 | 생성 수 |
|---|---|---:|
| 문항명 그대로 | 공개 라벨 + 지역 + 비율 | 73 |
| 자연어 표현 | 대표 별칭/첫 키워드 일상 표현 | 73 |
| 개별 학교 | 해강초 + 연도 + 문항명 → school_item | 73 |
| 지역 비율 | 부산 + 문항명 비율 | 73 |
| 조건별 목록 | 부산 + 문항명 + 있는 학교 알려줘 | 73 |
| 연도 지정 | 문항의 연도 명시 | 73 |
| 응답 선택지 | 공개 선택지 **372개** 전부 값 필터 조회 + 비율응답 73 | 445 |
| 권한 검사 | 73문항 × Lv.0·1·2·관리자 × basic·smart·deep × (개별학교+지역비율) | 1,752회 |
| 결측 검사 | 없는 학교 73 + 미응답/동률/소표본(2025 Q46) | 76 |
| 의도 충돌 | 부산 초등학교들 + 문항명 → region_schools 금지 | 73 |
| **합계** | 계획·엔진 호출 기준(중복 포함) | **2,784건 검사** |

- 모두 로컬 순수 함수·모의 엔진·합성 스냅샷만 사용한다. 실제 AI API를 호출하지 않는다.
- 문항 특성상 적용할 수 없는 유형(예: 시점 시간형 2026 Q19·Q20)은 supported 대상이 아니어서(2026 미승인) 자동 대상에서 제외되고, unpublished로 분류·사유를 남겼다.

## 9. 실패 사례 및 수정 내역

### 실전 100문항 평가 (1차 → 최종)

| 회차 | 통과 | 종합점수 | 주요 실패·원인 | 수정 |
|---|---:|---:|---|---|
| 1차 | 92/100 | 87.4 | 005 공식 학교정보가 서비스 FAQ("2급 정교사")로 가로채짐 · 007 "지원청" 키워드 누락으로 school_info 미인식 · 086 토요근무가 2026 서브항목 키워드와 동점 · 089 missing_interpretation 미처리 · 097 FAQ의 "레벨" 키워드가 모의 AI 권한 검사 경로를 가로챔 · 030·063·064는 테스트 금지어 "0%"가 "50.0%"에 부분 일치한 오탐 | 공식 학교정보를 FAQ보다 먼저 처리, SCHOOL_INFO_KEYWORDS에 지원청·소속 추가, 2026 서브항목 키워드를 core 키워드에서 분리, missing_interpretation 처리, 모의 AI 지정 시 FAQ 뒤로, 테스트 금지어를 의미 있는 문자열로 교정 |
| 2차 | 86/100 | 93.0 | 비율 금지어 "0개교"가 "10개교"에 부분 일치 | 금지어 교정 |
| 최종 | **100/100** | **100** | — | — |

### 전수 문항 검사 (1차 → 최종)

| 회차 | 실패 수 | 원인 | 수정 |
|---|---:|---|---|
| 1차 | 43 | 2023 Q08 라벨 키워드(CCTV·예산 품의) 누락, 연도별 선택지 값 매칭에서 부분포함(`includes`) 때문에 다른 연도·다른 보기로 오선택(예: "3점: 한다(자율)"→"2점: 적게 한다(자율)"), 2025 Q25 별칭이 2023 빈도 문항 힌트와 충돌 | 키워드 추가, `valueOptionsForYear`를 정확 일치만 허용, 별칭 정리, 2026 서브항목 키워드 분리 |
| 2차 | 27 | 선택지 조회 질문에 연도를 넣지 않아 연도 간 같은 문구 보기("안한다") 충돌 | 연도 명시 선택지 조회로 변경 |
| 3차 | 17 | 부분포함 일치(예: "실제로 분리된다"가 더 긴 보기 안에 포함) | 정확 일치 매칭으로 해결 |
| 4차 | 2 | "비공식 업무 적게 한다"가 "업무 적게" 힌트에 걸려 공문 문항으로 오인 | 힌트에 부정 lookbehind 적용 |
| 최종 | **0** | — | — |

### 코드에서 발견해 고친 기존 결함(모두 로컬 코드만)

1. **기존 카탈로그 지원 수 과대표시**: 2023 Q11(휴식)·Q14(수업시수)는 공개 집계 미승인이었으나 기존 카탈로그에 승인처럼 매핑돼 있었다. `publicationStatus:"unpublished"`로 표시하고 기본 연도 해석을 승인 연도 기준으로 바꿨다.
2. **시군구 토큰 오인**: `detectSigunguToken`이 "배구"를 구(區)로 오인해 "부산에 배구 안 하는 학교"가 `sigungu:"배구"`가 되던 문제 → 일반 명사 거부 목록 추가.
3. **2026 명시 질의 503**: 기존에는 2026 문항을 명시하면 집계 RPC 예외로 503(집계 불러오기 실패)이 됐다. 이제 공개 승인 전 안내(clarify, 한도 환불)로 닫는다. (코드 변경만, 배포 안 함)
4. **서비스 FAQ가 공식 학교정보·권한 검사 경로를 가로채는 문제**: 로컬 엔진에서 공식 학교정보를 FAQ보다 먼저 처리하도록 정리(Edge `index.ts`의 공식 학교정보 연동은 아래 남은 차단 ②).

## 10. 레벨별·AI 수준별 평가 결과 (로컬 모의 엔진)

- 실전 100문항: 기본 평가 레벨에서 **100/100 통과**, 종합 100점(수치·답변 정확성 30/30, 의도 이해 20/20, 전수 대응력 20/20, 근거 15/15, 문맥 10/10, 가독성 5/5), 보안 위반 0.
- 처리 경로: 규칙(`rule`) 33건 · 구조화 계획(`planner`) 59건 · 모의 AI 1건(097 권한 검사) · 최종 clarify/안내 7건.

| 레벨 | 상태 매트릭스 통과 | 비고 |
|---|---:|---|
| Lv.0 | 100/100 | 개별 학교 조사값·목록·비교·복합 검색은 `level_locked`, 시도 비율은 답변, 시군구 질의는 시도로 강등 |
| Lv.1 | 99/99 | 100번(한도 소진)은 Lv.0 전용 검사라 제외 |
| Lv.2 | 99/99 | 동일 |
| 관리자 | 99/99 | 한도 100회, 소표본 비공개·권한 규칙은 관리자도 예외 없음 |

| AI 수준 | answered | clarify | level_locked | refused | limit_exceeded |
|---|---:|---:|---:|---:|---:|
| basic | 73 | 24 | 1 | 1 | 1 |
| smart | 73 | 24 | 1 | 1 | 1 |
| deep | 73 | 24 | 1 | 1 | 1 |

- basic·smart·deep 모두 Lv.0부터 허용되고 403 `level_required` 사례는 0건이다. 레벨별 일일 한도(5·15·40·100)는 그대로다.

## 11. 실제 실행 명령과 로그

```bash
# 1) (선택) 사전·fixture 재생성 — 원본 소스에서 결정적으로 생성
node scripts/build-school-qa-catalog.mjs --write-core
node scripts/build-school-qa-eval-fixtures.mjs

# 2) 문항 사전 감사
node scripts/audit-school-qa-catalog.mjs
#   연도 | 전체 | 공개문항 | 공개가능 | 미승인 | 기존지원 | 신규연결 | 선택지(문서/관측/미확인)
#   2023 | 14 | 14 | 10 | 4 | 1 | 9 | 10/0/4
#   2024 | 14 | 14 | 13 | 1 | 3 | 10 | 12/1/1
#   2025 | 50 | 50 | 50 | 0 | 4 | 46 | 20/30/0
#   2026 | 51 | 50 | 0 | 50 | 0 | 0 | 48/0/0
#   합계 | 129 (공개 128 + 비공개 1 Q51) | supported 73 | 기존지원 8 | 신규연결 65
#   원문 대조 128건 · 선택지 대조 688건 · core 키 93개 / 분류율 100% · 공개 문항 연결률 100%

# 3) 실전 100문항 평가
node scripts/run-school-qa-eval.mjs
#   통과: 100/100 (100%) · 종합 100/100 · 보안위반 0
#   규칙/계획 처리 99건 · 모의 AI 사용 1건
#   Lv.0 100/100 · Lv.1 99/99 · Lv.2 99/99 · Lv.admin 99/99
#   결과 파일: tests/fixtures/school-qa-eval-result-latest.json

# 4) 기존 회귀 + 신규 테스트 (실측 84개)
node --test tests/school-qa-core.test.mjs tests/school-qa-edge-contract.test.mjs
node --test tests/school-qa-eval-100.test.mjs tests/school-qa-item-coverage.test.mjs tests/school-qa-conversation.test.mjs
#   기존 65/65 통과 · 신규 19/19 통과 · 합계 84 pass · 0 fail
```

- 실행 환경: Node v22.24.0(워크스페이스 로컬 런타임). Deno 런타임이 없어 `index.ts`는 **정적 계약 테스트**로만 검증했고 실행하지 않았다.
- 네트워크·외부 AI 호출 0건(러너·엔진 소스에 `fetch`·제공자 도메인·운영 도메인 문자열이 없음을 테스트로 고정).

## 12. 운영 미변경 증거

- 운영 도메인(`baeguindex.com`)·운영 Supabase(`snvzwrexuqavnfzqxqj`)·Edge Function 배포·운영 DB 쿼리/쓰기·마이그레이션·시크릿·관리자 화면은 **건드리지 않았다**.
- `supabase/migrations/*` 변경 0건, `wrangler.jsonc`·`vercel.json`·`release-candidate.json`·`admin*.html`·`school-qa.html` 변경 0건.
- 변경 파일은 아래 13절 목록뿐이며 모두 독립 브랜치의 로컬 커밋이다. PR 생성·병합·릴리스·배포는 하지 않았다.
- 실제 회원의 일일 한도·대화 기록(`qa_daily_usage`·`qa_chat_threads`·`qa_chat_messages`)은 조회·수정하지 않았다.
- 한도 기본값(Lv.0 5·Lv.1 15·Lv.2 40·관리자 100)·소표본 3개교 미만 비공개·Lv.3 미신설이 코드·테스트로 고정되어 있다.

## 13. 독립 개발 브랜치 및 변경 파일 목록

- 브랜치: `dev/school-qa-full-catalog-20261222` (from `origin/main` `24a65480`), 원격 `origin/dev/school-qa-full-catalog-20261222`에 push 완료. PR·병합·릴리스·배포는 하지 않음
- 변경(수정 3):
  - `js/school-qa-core.mjs` — FULL_QUESTION_CATALOG(93키), 전수 규칙 매칭(`matchFullCatalogQuery`·`resolveAliases`), 구조화 계획(`planSchoolQaQuestion`), 연도·선택지 헬퍼, 시군구 오인 방지
  - `supabase/functions/beagu-school-qa-v1/core.mjs` — 위 파일 사본(동기화 테스트 통과)
  - `supabase/functions/beagu-school-qa-v1/index.ts` — 전수 카탈로그 확장 배선, 공개 미승인 연도 안내, 기본 연도 해석
- 신규:
  - `data/school-qa-question-catalog-v2.json` (전체 통합 문항 사전)
  - `tests/fixtures/school-qa-eval-100.json` (실전 100문항)
  - `tests/fixtures/school-qa-item-coverage.json` (문항 대응률 분류)
  - `tests/fixtures/school-qa-synthetic-snapshot.json` (합성 평가 스냅샷)
  - `tests/fixtures/school-qa-eval-result-latest.json` (최근 평가 실행 결과)
  - `tests/school-qa-eval-100.test.mjs`
  - `tests/school-qa-item-coverage.test.mjs`
  - `tests/school-qa-conversation.test.mjs`
  - `tests/helpers/school-qa-local-engine.mjs` (로컬 모의 엔진·조회 어댑터)
  - `scripts/audit-school-qa-catalog.mjs`
  - `scripts/run-school-qa-eval.mjs`
  - `scripts/build-school-qa-catalog.mjs`
  - `scripts/build-school-qa-eval-fixtures.mjs`
  - `docs/school-qa-full-coverage-20261222.md` (이 문서)

---

## 남은 차단·미완 (숨기지 않고 기록)

1. **2026 공개 승인 상태 미확인**: 운영 DB의 2026 문항별 승인 상태(exact-snapshot 승인 여부·시점)를 조회하지 않았다. 저장소 근거상 Q&A RPC는 2026을 열지 않고, 2026 문항별 공개 집계 스냅샷이 없다. `unpublished`로 분류했으며, 운영 상태 확인·2026 연결은 별도 과제(운영 DB 읽기 전용 확인 또는 승인 스냅샷 반입)가 필요하다.
2. **공식 학교정보(학생수·교원수·학급수·2급 정교사·남교사 비율)의 Q&A 연동**: 평가 명세는 002–006을 레벨 0으로 표기했지만, 현행 `beagu-level-api`는 이 공식 학교정보를 Lv.1 이상에만 공개한다. 기존 공개정책을 바꾸지 않기 위해 로컬 엔진은 **Lv.0 `level_locked` / Lv.1 이상 답변**으로 검증했고, Edge `index.ts`에는 `beagu_school_report_official_facts` 조회 경로를 아직 넣지 않았다(현재 Edge는 공식 학교정보 질문을 school_info/안내로 처리). Lv.1 이상 공식 정보 Q&A를 열려면 별도 승인·구현이 필요하다.
3. **실제 AI(Gemini 등) 자연어 이해·답변 품질 검증 안 함**: 모든 검증은 규칙·구조화 계획·모의 AI(1건)·합성 스냅샷이다. 실제 모델의 오타·줄임말·문맥 이해와 답변 문장 품질은 배포 전 격리 환경에서 별도 검증이 필요하다.
4. **Edge 런타임 실행 검증 미실시**: Deno가 없어 `index.ts`는 정적 계약 테스트만 통과했다. Deno 타입 검사(`deno check`)와 격리 실행은 배포 후보 단계에서 필요하다.
5. **2025 Q01–Q30 선택지 미완**: 원시 관측 목록(partial_observed)만 있어 전체 선택지 스키마가 아니다. 공식 설문 폼 원문 확보 시 보완해야 한다.
6. **실제 승인 집계 값과의 대조**: 기대 수치는 합성 스냅샷에서 계산했다. 운영 `beagu_school_question_aggregates_v2`·`checkbox_choices_v1`·`modes_supplement_v1`의 실제 문자열 형식(예: 2023 "1점: …" 표기, 2025 원형숫자 표기)과 카탈로그 선택지 문구가 정확히 같은지는 운영 읽기 전용 확인이 필요하다(값 필터가 연도 선택지와 다르면 값 필터만 보수적으로 비활성화됨).
7. **복합 조건·추세·지수 등 새 의도는 로컬 계획기·모의 엔진에서만 실행 검증**: Edge `index.ts`의 AI 화이트리스트(`validateAiQuery`)는 기존 5개 의도만 허용하므로, 새 의도(비교·추세·복합 검색 등)를 실제 Edge에 열려면 화이트리스트·라우팅 확장과 별도 검수가 필요하다(현재는 규칙·기존 의도 확장분만 Edge에 배선).
