# 배구지수 AI 대화창 — 답변 문장 AI 생성 (answer text) 개발 기록

- 날짜: 2026-12-22
- 브랜치: `dev/school-qa-ai-answer-text-20261222`
- 기준: `origin/main` `2fb54dd1` (v26 배포 소스, v3 official_fact·Codex 복구 포함)
- 주 수정 파일: `supabase/functions/beagu-school-qa-v1/index.ts`
- 테스트: `tests/school-qa-ai-answer-text.test.mjs` 신규, `tests/helpers/school-qa-edge-harness.mjs` 확장, 기존 2개 테스트 파일의 Gemini 호출 횟수 단언 보정
- 이번 작업 범위 밖: PR 생성·병합·Edge 배포·DB/시크릿 변경·웹 릴리스 (하지 않음). `school-qa.html` 수정 없음.

## 1. 목표와 배경

기존 Edge `beagu-school-qa-v1`은 의도 해석(plan)과 clarify 안내(assistant_reply)만 AI를 썼고,
`status: "answered"` 응답의 `message`는 서버 템플릿 고정이었다. 사용자 지시 "실제 대답도 ai를 활용해서 해줘"에 따라
**서버가 계산·검증을 마친 answered 응답의 최종 문장만 AI가 다시 쓰는 단계**를 답변 확정 뒤에 추가했다.

추가로 사용자 지시("해당되는 예시의 링크도 같이 주도록, 강제는 아니고 적절할 때만")에 따라
서버가 만든 **허용 링크 후보** 중 관련 있는 것만 AI 문장에 0~2개 넣을 수 있게 하고, 통과한 링크를
구조화 필드 `answer_links`로 남긴다.

## 2. 대상과 제외

| 대상 (`answer_text_source` 생성) | 제외 (문장 생성 호출 없음) |
| --- | --- |
| 규칙 경로: `ratio`·`list`(집계 경로 `projected.status === "answered"`), `school_item`, `school_info`, `region_schools` | `clarify`, `level_locked`, `service_answer`(FAQ), `provider_unavailable`, `private`, `level_required`, 오류 응답 |
| 확장 계획: `compare`, `region_compare`, `trend`, `composite_search`, `interpretation`, `official_fact` | `publication_pending`(clarify), `tie_hold` 아님(집계 `private`/`level_locked`) |

## 3. 동작 흐름

1. 기존처럼 답변을 계산하고 `recordQuestion(...)`·한도 차감/환불까지 **먼저 끝낸다**(한도 로직 변경 없음).
2. `finalizeAnswerText(...)`가 텍스트 모드 AI 호출(`AI_PROVIDERS[name](system, user, false, ANSWER_TEXT_TIMEOUT_MS)`,
   `QA_AI_PROVIDER_ORDER` 순서)을 1회 시도한다.
3. 검증 게이트를 통과하면 `message`에 AI 문장, `answer_text_source: "ai"`, `answer_links: [...]`.
   거절·실패·타임아웃·빈 응답이면 `message`는 기존 템플릿 그대로, `answer_text_source: "template"`, `answer_links: []`.
4. 응답 상태는 항상 `200 answered` 그대로다. 문장 생성 실패는 사용자에게 노출하지 않는다(로그 코드만 남김).

타임아웃: 문장 생성은 `ANSWER_TEXT_TIMEOUT_MS = 10,000`으로 감싸고, 이 호출에 한해 제공자 fetch에도 같은 값을 `timeoutMs`로 넘긴다
(`AbortSignal.timeout(timeoutMs ?? AI_TIMEOUT_MS)` → 답변 문장 호출은 10초). 의도 해석은 `AI_INTERPRET_TIMEOUT_MS = 15,000`,
자연어 안내·DB·인증 fetch는 `AI_TIMEOUT_MS`(8초) 그대로다.
제공자 `not_configured`/실패/타임아웃은 다음 제공자로 넘어가고, 게이트 거절(환각)은 재시도 없이 템플릿으로 폴백한다.

## 4. AI에 넘기는 것 (개인정보 없음)

`buildAnswerTextPrompt`의 user JSON 키는 `question`, `intent`, `server_message`, `facts`, `links`뿐이다.

- `server_message`: 서버 템플릿 문장(검증된 값으로 조립된 문장).
- `facts`: 응답 payload에 이미 실리는 검증된 수치·라벨만 골라 넘긴다.
  - `school_info`: school_name, region, support_office, education_office, address, establishment
  - `school_item`: year, school_name, region, item_label, value_label
  - `region_schools`: region, total_schools, sample_schools(이름), sample_limit
  - `official_fact`: reference_year, school_name, region, fact_label, value, unit
  - `interpretation`: topic
  - `compare`: year, item_label, 학교별 value_label/percentile
  - `region_compare`: year, item_label, value_label, sides(시도별 지표)
  - `trend`: target/학교명, item_label, series(연도별 값·상태)
  - `composite_search`: region, matched_count, valid_school_count, school_names, conditions(조건 문구)
  - `ratio`/`list`: year, region, item_label, value_label, numerator/denominator, region_total,
    response_rate_percent, breakdown(선택지별 count·percent만 — 원시 ratio 제외), sample_school_names(최대 10)
- 학교 단위 원응답·계정 식별자·토큰·참여코드·개인정보는 넘기지 않는다(테스트에서 `SYN-…` 식별자 비전달 확인).

### system 프롬프트 요지

- 제공된 검증된 사실(`server_message`, `facts`)만 사용, 밖의 지식·추측 금지
- 숫자·비율·연도·개수는 원문 그대로만, 새 숫자·순위·평균·추정·과장 금지
- 템플릿의 한계 안내(분모 병기, 비교·순위 아님, 소표본 등)를 빠뜨리지 말 것
- 한국어 2~4문장, 평문(마크다운 금지)
- 링크 후보 중 관련 있는 것만 1~2개, href를 글자 그대로, 후보 밖 링크·도메인 금지, 관련 없으면 생략(강제 아님)
- 문장만 출력(JSON·머리말 금지)

## 5. 검증 게이트 (`validateAnswerText`)

거절 사유가 하나라도 있으면 템플릿으로 폴백한다.

| 검사 | 규칙 |
| --- | --- |
| 길이 | 10자 미만(`too_short`) 또는 600자 초과(`too_long`) 거절 |
| 형식 | `{}`·백틱·`**`·`# 제목`·`- `/`* ` 목록·`1. ` 목록·마크다운 링크 `[..](..)` 거절 (`format`). 한글 없으면 `not_korean` |
| 숫자 | 문장에서 `\d+(?:\.\d+)?`를 모두 뽑아(쉼표 천단위는 제거, 소수 끝 0 정규화) 서버 사실(템플릿·facts·링크 href/label)에 없는 숫자가 하나라도 있으면 `unknown_number` |
| 링크 | `https?://…`, `www.…`, `도메인.com/co.kr/net/org`, `*.html(?query)` 문자열을 모두 찾아 허용 후보 href와 **정확히 일치**할 때만 통과. 하나라도 밖이면 `unknown_link`(절대 URL·오타·다른 school_id 모두 거절) |

통과하면 문장에 실제로 등장한 허용 후보만 `answer_links`로 남긴다(순서·중복 정리, 최대 후보 수만큼).
기본 하네스 모의 응답 `{}`는 형식 검사에서 거절되므로 기존 테스트의 템플릿 `message` 단언은 그대로 통과한다.

## 6. 링크 형식과 후보

- **상대 경로(같은 출처)**를 쓴다. 절대 URL(`https://baeguindex.com/…`)이 아니다.
  기존 응답 형식이 `school_url: "school-report.html?school_id=<id>"`, `limitExceededNotice` 링크가
  `/search.html`·`/statistics.html`이므로 그와 맞췄다.
- 후보:
  - 개별 학교 답변(`school_info`, `school_item`, `official_fact`, 학교 `compare`/`trend`):
    `{ label: "<학교명> 학교 리포트", href: "school-report.html?school_id=<id>" }` (학교 2개 비교면 2개)
  - 지역 답변(`ratio`, `list`, `region_schools`, `region_compare`, `composite_search`, 지역 `trend`):
    `{ label: "통계 보기", href: "/statistics.html" }`, `{ label: "학교 검색", href: "/search.html" }`
  - `interpretation`: `privacy`·`level_policy`는 후보 없음, 그 외에는 지역 답변과 같은 2개
- AI는 후보 중 관련 있는 것만 문장에 0~2개 넣는다. 후보가 없으면 링크를 넣지 않는다.

## 7. 응답 계약 변경 (추가 필드만)

- 모든 `status: "answered"` 응답에
  - `answer_text_source: "ai" | "template"`
  - `answer_links: [{ label, href }]` (통과한 링크만, 없으면 `[]`)
- 집계(`ratio`/`list`) 응답은 기존처럼 문장이 `result.message`에 있으므로 `result.answer_text_source`,
  `result.answer_links`도 함께 넣고, 최상위에도 같은 값을 둔다. 그 외 필드·구조·상태 코드는 변경 없음.
- `clarify`, `level_locked`, `service_answer`, `private`, `provider_unavailable`에는 두 필드를 넣지 않는다.

## 8. 테스트

- 기존: `node --test tests/school-qa-*.test.mjs` — 199개 전부 통과.
  - 템플릿 `message` 단언은 기본 모의 `{}`가 거절돼 그대로 통과.
  - Gemini 호출 횟수 단언 12곳은 "해석/규칙 + 답변 문장 생성 1회" 실제 횟수로 보정
    (`school-qa-edge-plan-v2.test.mjs` 3곳, `school-qa-edge-plan-v3.test.mjs` 9곳). 해석 프롬프트 검사(`getPrompt`)는
    하네스가 문장 생성 요청을 별도로 분류해 그대로 유지된다.
- 신규 `tests/school-qa-ai-answer-text.test.mjs` 10개:
  1. official_fact·ratio·school_info·school_item 숫자 일치 AI 문장 채택, source·링크·프롬프트 경계 확인
  2. 없는 숫자(39명·77.7%) → 템플릿 폴백
  3. 허용 밖 링크/절대 URL/도메인/마크다운/JSON/빈 응답/길이 초과 → 템플릿 폴백, 허용 링크는 통과·`answer_links` 기록
  4. 제공자 down(503) → 200 answered 템플릿 폴백(규칙 경로 한도 0, AI 경로 한도 1 유지)
  5. clarify·level_locked·service_answer·private·provider_unavailable은 문장 생성 미호출
  6. interpretation(privacy) 링크 후보 없음·폴백·채택
  7. 레벨·한도 불변(DEFAULT_DAILY_LIMITS, 규칙 미차감, AI 1회 차감, 429 한도, Lv.0 잠금)
- 하네스 확장: `setAnswerText(question, text)`, `setAnswerTextStatus(status)`, `setAiStatus(status)`,
  `getAnswerPrompts()`. 답변 문장 생성 요청(user payload에 `server_message`)을 해석 요청과 분리해
  `lastPrompt`(해석 프롬프트)를 덮어쓰지 않는다.
- 실제 Gemini 실측(100문항)은 하지 않았다. 모의 테스트만 수행.

## 9. 한계와 남은 일

- **웹 UI 링크 칩 렌더는 별도 웹 작업 필요**: 이 브랜치는 `school-qa.html`을 건드리지 않았다.
  main의 `school-qa.html`은 오래된 파일(약 17KB)이고 실제 라이브는 v2.01.31 후보(약 97KB)라 웹 UI 계보가 따로 있다.
  웹 작업에서 `answer_links`를 받아 칩/링크로 그리고, `answer_text_source`는 필요 시 진단 표시에만 쓰면 된다.
- 실제 모델 문장 품질(프롬프트 준수, 2~4문장, 링크 선택 적절성)은 실측 전이다. 게이트는 숫자·링크·형식을 기계적으로 막지만
  의미 왜곡(템플릿 한계 안내 생략 등)은 프롬프트에 의존한다.
- 문장 생성으로 응답 지연이 늘 수 있다(최대 10초 추가, 실패 시 템플릿 폴백). 규칙 경로도 이제 AI 호출 1회를 쓴다.
- Edge 배포·시크릿·DB 변경은 하지 않았으므로 라이브에는 아직 반영되지 않았다.
