# Workers AI 바인딩 — wrangler 패치 제안 (기존 파일 미수정)

- 상태: **제안 문서**. 기존 `wrangler.toml`/`wrangler.jsonc`는 읽지도,
  고치지도 않았다. 실제 패치는 기존 설정을 확인한 뒤 별도 PR에서 한다.
- 전제: #713 HOLD 유지. 바인딩 추가 자체가 기능 활성화를 뜻하지 않으며,
  킬스위치(`QA_ENABLED`)는 기본 `false`로 둔다.

## 먼저 정할 것: AI를 어디서 부르는가

Workers AI **바인딩**(`env.AI`)은 Cloudflare Worker 안에서만 쓸 수 있다.
Supabase Edge Function에서는 바인딩을 쓸 수 없으므로, 두 경로 중 하나를
골라야 한다. 이 PR 골격은 경로 A로 구현돼 있다.

| | 경로 A (골격 구현) | 경로 B (바인딩 필요) |
|---|---|---|
| 호출 위치 | Supabase Edge Function `beagu-school-qa-v1` | 별도 Cloudflare Worker |
| Workers AI 접근 | REST API + API 토큰 (`WORKERS_AI_*` 환경변수) | `[ai]` 바인딩 `env.AI.run(...)` |
| wrangler 변경 | **없음** | 아래 패치 필요 |
| 추가 결정 | 토큰 발급·보관 위치 | Worker 라우트, 인증 토큰 전달, 한도 RPC 호출 주체를 Worker로 옮길지 여부 |

경로 B를 택하면 인증·관리자 확인·한도 원자 증가·공개 집계 조회까지
Worker 쪽에 다시 세워야 하므로, 단순 바인딩 추가가 아니라 서버 구조
결정이 된다. 골격 단계에서는 경로 A를 유지하고, 바인딩은 Worker를
실제로 둘 때만 추가하는 것을 제안한다.

## 경로 B를 택할 경우의 패치 제안

기존 파일 형식에 맞춰 한쪽만 적용한다. 기존 항목은 지우지 않고
아래 블록만 덧붙인다.

### wrangler.toml인 경우

```toml
# --- 자연어 학교정보 Q&A (관리자 미리보기, #713 HOLD) ---
# 바인딩 이름 AI는 Worker 코드의 env.AI와 일치해야 한다.
[ai]
binding = "AI"

[vars]
# 킬스위치. 활성화는 별도 승인 후에만 true로 바꾼다.
QA_ENABLED = "false"
# 제공자 폴백 순서 (Worker 구현 시 동일 규칙 적용)
QA_AI_PROVIDER_ORDER = "workers,groq,gemini"
QA_DAILY_LIMIT = "20"
```

### wrangler.jsonc인 경우

```jsonc
{
  // 기존 설정 유지, 아래 키만 추가
  "ai": { "binding": "AI" },
  "vars": {
    "QA_ENABLED": "false",
    "QA_AI_PROVIDER_ORDER": "workers,groq,gemini",
    "QA_DAILY_LIMIT": "20"
  }
}
```

### 비밀값 (값은 문서·코드에 적지 않는다)

경로 A(Supabase Edge)에서는 Supabase 함수 비밀값으로, 경로 B에서는
`wrangler secret put <이름>`으로 등록한다. 이름만 나열한다.

| 이름 | 용도 | 비고 |
|---|---|---|
| `WORKERS_AI_ACCOUNT_ID` | 경로 A 전용 | 경로 B(바인딩)에서는 불필요 |
| `WORKERS_AI_API_TOKEN` | 경로 A 전용 | 최소 권한 토큰으로 발급할 것 |
| `WORKERS_AI_MODEL` | 사용할 모델 식별자 | 모델 확정 후 등록. 없으면 Workers AI 단계는 건너뜀 |
| `GROQ_API_KEY` / `GROQ_MODEL` | 폴백 2순위 | 없으면 건너뜀 |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | 폴백 3순위 | 없으면 건너뜀 |

키가 하나도 없으면 Q&A는 규칙 매칭과 되묻기(clarify)만으로 동작한다.
이는 의도된 닫힌 실패이며, 키 등록 전에도 골격 검증이 가능하다.

## 적용 전 확인 목록

1. 기존 wrangler 파일의 형식(toml/jsonc), Worker 이름, 라우트, 이미 있는
   바인딩·vars와 이름 충돌이 없는지 확인한다. (이 제안은 기존 파일을
   확인하지 않은 상태에서 작성됐다.)
2. Workers AI의 현재 무료 한도·과금 단위·모델 목록을 Cloudflare 공식
   문서에서 다시 확인한다. 이 문서는 수치를 단정하지 않는다.
3. AI 제공자별 로그 보존·학습 사용 정책을 확인하고 사용자 고지 문구와
   맞춘다. 확인 전 실제 연동 금지 원칙 유지.
4. `QA_ENABLED=false` 상태로 먼저 배포해 바인딩만으로는 기능이 열리지
   않음을 확인한 뒤, 활성화는 별도 승인으로 분리한다.

## 롤백

- 즉시 차단: `QA_ENABLED`를 `false`로 되돌린다 (코드 배포 없이 가능해야 함).
- 바인딩 제거: `[ai]` 블록(또는 `"ai"` 키)을 지우고 재배포한다.
  경로 A로 되돌리면 wrangler 변경 자체가 필요 없어진다.
