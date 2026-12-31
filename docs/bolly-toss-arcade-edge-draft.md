# 볼리 토스 풀세트 — Edge `arcade-leaderboard` 패치 초안 (미적용)

작성 2026-12-31 · 기준 `supabase/functions/arcade-leaderboard/index.ts` (v2.02.42)
※ 이 문서는 **초안**이다. 실 Edge·실 DB는 건드리지 않았다. 적용은 별도 승인·배포 창에서
   `sql/drafts/20261231_bolly_toss_arcade_v1.sql` 과 함께 한다.

## 지금 상태(사실)

- `arcade-leaderboard` 의 `VALID_GAMES = new Set(["volleyball_25","teacher_run_retirement"])` 이라
  `game=bolly_toss` 요청은 **400 `invalid_game`** 이다.
- 프런트엔드(`js/beagu-bolly-toss-full-v1.js`)는
  1. `GET ?school_rank_snapshot=1` 응답의 `categories.bollyToss` 가 **있을 때만** 서버 기록을 읽고,
  2. 그 전에는 「이 기기 기록」으로 학교 순위표를 그린다(400 요청을 보내지 않는다).
- 따라서 이 패치가 없어도 `teacher-bolly-toss.html` 은 완전히 동작한다.

## 패치 내용 (6곳)

### 1) 게임 목록·타입

```ts
const VALID_GAMES = new Set(["volleyball_25", "teacher_run_retirement", "bolly_toss"]);
type Game = "volleyball" | "teacher_run" | "volleyball_25" | "teacher_run_retirement" | "bolly_toss";
```

### 2) 난이도 — 볼리 토스는 쉬움·보통·어려움 세 값만

```ts
const BOLLY_TOSS_TIERS = new Set(["easy", "normal", "hard"]);
// POST 본문 검증부(requestedTier)에서:
if (payload.difficulty !== undefined) {
  if (game === "bolly_toss" && !BOLLY_TOSS_TIERS.has(String(payload.difficulty))) return error("invalid_difficulty", 400, origin);
  if (!requestedTier) return error("invalid_difficulty", 400, origin);
}
```

### 3) 점수 검증 — 클라이언트 신고값을 그대로 믿지 않는다

볼리 토스는 물리 시뮬레이션이 브라우저에서 돌기 때문에 다른 두 게임 같은 "재계산"은 불가능하다.
대신 **세션 경과 시간으로 상한을 걸고**, 저장 점수는 **토스 횟수(hits)** 그대로 쓴다.

```ts
function scoreFromBollyToss(result: any, elapsed: number, difficulty: string): number {
  const hits = result?.hits, seconds = result?.seconds, saves = result?.saves;
  if (!int(hits, 1, 20000) || !int(seconds, 0, 3600) || !int(saves, 0, hits)) throw new Error("invalid_stats");
  if (seconds > Math.floor(elapsed) + 2) throw new Error("invalid_duration");
  // 사람이 칠 수 있는 최대 속도(초당 12회)와 15분 세션 상한을 넘지 못하게 한다.
  if (hits > Math.floor(Math.max(elapsed, 1) * 12) + 5) throw new Error("invalid_score");
  if (difficulty === "hard" && hits < 1) throw new Error("invalid_score");
  return hits;
}
```

- 세션 수명은 기존과 같다(15분 미만 시작 · 3600초 만료 · 한 세션 한 번 제출).
- `public_result` 는 사람이 읽을 수 있는 사실만 남긴다:

```ts
// publicGameResult(game, result) 안에 분기 추가
if (game === "bolly_toss") {
  return { outcome: "round", hits: result.hits, seconds: result.seconds, saves: result.saves };
}
```

### 4) submit 분기

```ts
score = game === "volleyball" ? scoreFromVolleyball(payload.stats, elapsed, session.difficulty)
  : game === "volleyball_25" ? scoreFromVolleyball25(payload.stats, elapsed)
  : game === "teacher_run_retirement" ? scoreFromRetirement(payload.stats, elapsed)
  : game === "bolly_toss" ? scoreFromBollyToss(payload.stats, elapsed, String(payload.difficulty || session.difficulty))
  : scoreFromRun(payload.stats, elapsed);
```

- `win_time_tenths` 는 볼리 토스에서 null.
- 기존 `top()`·`gameHistory()` 는 그대로 동작한다(인덱스·정렬 컬럼이 game 공통).

### 5) (선택) 학교별 볼리 토스 순위 GET

`?bolly_toss_school_rank=1[&difficulty=easy|normal|hard]` 이면 SQL 초안의
`rpc/beagu_bolly_toss_school_rank_v1` 을 읽어 돌려준다.

```ts
if (params.get("bolly_toss_school_rank") === "1") {
  const tier = params.has("difficulty") ? rankTier(params.get("difficulty")) : null;
  if (params.has("difficulty") && !tier) return error("invalid_difficulty", 400, origin);
  const rows = await db("rpc/beagu_bolly_toss_school_rank_v1", "POST", { p_difficulty: tier });
  return json({ rows }, 200, origin);
}
```

프런트엔드는 이 응답이 생기면 순위표에 `plays`(참여 판 수)도 함께 보여 준다.

### 6) (선택) 학교 순위 스냅샷 카테고리

`beagu_school_game_rank_snapshot_v12304` 결과에 `categories.bollyToss`
(`[{schoolId, schoolName, rank, value}]`, 상위 10개교, value = 최고 토스)를 더한다.
이 키가 생기는 순간 프런트엔드의 `serverSupportsBollyToss()` 가 true 가 되고,
학교 순위표가 자동으로 「공식 기록 · 익명」으로 바뀐다.

## 배포 전 점검

- [ ] `sql/drafts/20261231_bolly_toss_arcade_v1.sql` 적용(별도 승인) → RPC 확인
- [ ] `arcade-leaderboard` 새 버전 배포 → `GET ?game=bolly_toss` 200 · `POST action=start` 세션 발급 확인
- [ ] `GET ?school_rank_snapshot=1` 응답에 `categories.bollyToss` 포함 확인
- [ ] **배구공 이중 지급 금지** — 볼리 토스는 이미 `beagu-level-api action=toss_award`(10초 생존)로 배구공을 지급한다.
      `arcade_award` 는 `game === "bolly_toss"` 를 거절한다.
- [ ] 되돌리기: 이전 버전 Edge 로 롤백하면 프런트엔드는 자동으로 「이 기기 기록」으로 돌아간다(현재와 같은 상태).

## 실DB 초안으로 남긴 이유

이 작업 지시가 **로컬 구현·검증만**(push·실웹 배포·실DB DDL 실행 금지)이었기 때문이다.
실DB·실Edge 는 이 저장소 밖에서 운영되므로, 위 두 초안 파일만 저장소에 남기고 실환경은 건드리지 않았다.
