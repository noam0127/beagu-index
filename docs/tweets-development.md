# 익명 트윗과 볼리 알림 개발 기록

기준 소스는 noam0127/beagu-index의 v2.02.34 후보 201a10363179f5cd54e97e3bb54faf402df0f3da다. 실제 서비스에는 배포하지 않았다. 운영 DB는 읽기 전용으로 대조했다. 게시·결제·제재는 로컬 가상 회원으로 검증했다. 실제 Gemini로 게시글을 전송하지 않았다.

## 4차 피클 인수인계

구현 f001ef9. 나의 기록에 회원별 지급액과 직접 답변 수를 추가했다. 지급액은 공개 목록·추천·댓글 응답에 포함하지 않는다. 같은 시간대에 같은 대상에 달린 반응을 종류별로 묶고 최신 항목으로 이동한다. 60개 이후 더 보기와 묶음별 읽음을 지원한다. 차단·삭제 시 관련 반응 알림을 정리한다. 알림 조회 후 수신한 새 반응은 기존 읽음 처리에서 제외한다. 조회 중 취소나 삭제로 묶음이 사라지는 경우 목록을 다시 열어 갱신할 수 있다.

저장소 루트에서 `npm ci --prefix tests/tweets` 후 `bash tests/tweets/check.sh`로 로컬 검사를 실행한다. Node 24와 Deno 2.9, Chromium, PostgreSQL의 initdb와 pg_ctl이 필요하다. PG_BIN으로 실행 파일 디렉터리를 지정할 수 있다. 외부 RPC 전송을 로컬 표준 입출력으로 대체해 실제 Deno 핸들러와 PostgreSQL service_role을 연결했다. 모델 응답·인증 계정·게이트웨이는 가상이다. 외부 Gemini 전송과 운영 DB 변경은 없었다.

- 묶음 읽음·61개 내역·신규 도착 보존, 비공개 지급 내역, 320px 기록 화면, 신고 심사·EXP 차감·이의신청 통합 검사를 포함한 로컬 실행을 통과했다.
- 기존 13개는 원본과 후보 각각 11개 통과, 동일한 2개 실패였다. 탐색 검사의 후보 SQL과 핸들러 파일 해시를 갱신했다. 스테이징은 28P01로 연결되지 않아 공개 전 점검이 남아 있다.

## 3차 후속 변경

구현 커밋 0ddc22f. 스테이징 읽기 연결이 다시 28P01로 실패해 운영·스테이징의 데이터나 설정은 변경하지 않았다.

- 트윗 화면은 baeguindex.com과 www.baeguindex.com의 HTTPS 주소에서만 운영 트윗 API를 사용한다. 다른 출처에서는 위젯의 트윗 연동과 운영 관리자 트윗 요청을 중지한다. 리디렉션을 따라가지 않는다. 이 조치는 기존 사이트의 다른 API에는 적용되지 않는다. 로컬 브라우저 시험은 모든 요청을 가로채 로컬 파일과 가상 계정으로 처리한다.
- 작성창을 취소하면 초안, 글자 수, 대상 별칭과 칩을 비운다. 전송 중에는 창 재사용을 막고 검토 실패 시 수정할 수 있게 내용을 유지한다. 이름과 직함, 띄어쓴 이름, 보이지 않는 구분자 등 일부 개인정보 패턴을 모델 호출 전에 검사한다. 규칙이 모든 실명을 식별하지는 못하며 오탐도 가능하다.
- 나의 기록에서 전체·본글·댓글 및 답글을 서버에서 필터링한다. 볼리 내 글 탭은 로그인한 본인의 최근 작성 기록을 20개씩 불러온다. 번호·종류·하트·직접 답변 수·차단 상태와 이동용 글 번호만 받는다. 원문과 별칭, 회원 식별자, 작성 시각은 보내지 않는다.
- 댓글 등록 시 본글과 직접 답변 대상을 잠근 다음 회원별 보상 잠금을 얻는다. 실제 PostgreSQL에서 하트 처리가 본글을 잠근 상태로 같은 회원의 답글을 대기시킨 후 양쪽 완료와 합계 11개를 확인한다. 49개 사용 후 동시 하트 11건 검사도 유지했다. 작성 보상에 새로운 한도는 추가하지 않았다.

3차 재검증에서 신규 7개 묶음과 Deno 타입 검사가 통과했다. 기존 13개 중 원본과 변경본 모두 11개 통과, 2개 실패로 아래 검증 범위와 동일하다. 탐색 검사에 등록된 서버 파일 중 실제로 바뀐 SQL·handler.ts·policy.mjs의 해시를 갱신했다.

## 2차 개발 및 검증 결과

개발 커밋 fa23428. 운영 배포와 DB 변경은 수행하지 않았다. beagu-index-staging-lv2는 두 연결 모두 PostgreSQL 인증 실패(28P01)로 통합 시험이 차단됐다.

| 항목 | 조치와 결과 |
|---|---|
| 기존 회원·배구공 | 실제 함수 인자·회원 연결 방식·원장 제약·학교 하트 경로를 확인했다. 운영 레벨 API v130의 응답을 유지하며 기존 API 코드는 원본과 같다. |
| 개인 회원으로 연결되지 않는 학교 하트 세션 | 기존 학교 하트를 유지한다. 개인 보상과 회원별 합산 한도, 익명 글쓰기·내역은 검증된 개인 계정에서만 적용한다. 세션의 학교 방문자 값으로 회원을 역추정하지 않는다. |
| 익명 검토 | 관리자 공지·콘텐츠에 신고·이의신청 목록을 추가했다. 검증된 JWT, 활성 MFA 세션, owner 또는 admin 역할을 요구한다. 신원·연결 키·신고자 목록을 표시하지 않는다. 닫기·로그아웃·백그라운드 전환 시 내용을 비운다. |
| 알림 | 하트 취소는 해당 반응의 알림만 회수한다. 목록을 열고 나서 생성된 알림은 앞선 읽음 요청이 지우지 않는다. 접수 상태 변화는 알림 탭이 열린 동안 기기에서 감지하고 종 배지에 발급번호나 문의 내용을 전달하지 않는다. |
| AI | 호출 전에 쓰기 권한·수정 대상 소유권을 확인하고 준비 요청을 회원별 분당 10회로 제한한다. 학교·지역 마스킹, 연락처·학생 식별 표현 거부, 응답 형식 검증을 보강했다. 실제 모델 품질과 외부 처리 조건은 추가 검증 대상이다. |

## 개발한 범위

- tweet.html, js/tweets.js, styles/tweets.css에 최신순 목록, 글별 별칭, 댓글·답글 개별 펼침, 작성자 전용 수정·삭제, 하트·신고, 내 기록과 볼리 알림을 구현했다. 로그인 연결이 없는 열람자는 쓰기 권한을 얻을 수 없다. 원문과 알림을 페이지 저장소에 보관하지 않는다.
- 기존 메뉴와 위젯에 연결한다. 서비스 상태 요청 실패 시 기존 화면에서 추가 UI를 마운트하지 않는다. 볼리 접수는 기존 기기별 채팅 절차를 호출한다. 접수 변경 배지는 기기 메모리에서만 처리한다. 새 반응은 활성 탭에서 30초마다 확인한다.
- 기본 한도는 140자다. 스토어에서 본글·댓글·대댓글 모두 280자로 확장하는 7일권을 배구공 100개에 구입할 수 있다. 가격과 기간은 서버가 고정하며 기존 point_spend_v1을 사용한다. 활성 기간 중 재구매와 자동 갱신은 없다. 만료 시 이전 글은 유지하고 저장 한도만 기본값으로 복원한다. 기존 트윗은 길이 자체로 사용 여부를 짐작할 수 있다.
- DB 변경은 supabase/candidates/anonymous-tweets-v1.sql 한 파일로 분리했다. 기존 원장 제약을 보존하면서 신규 사유를 추가하고, 음수 EXP는 별도 조정 기록을 합산한다. 소유권과 회원별 기록은 비공개 스키마에서만 처리한다. 공개 RPC 실행 권한은 service_role에만 부여한다. 공개 화면의 익명성과 서버 내부에서 계정에 귀속되는 보상·제재를 구분한다.
- 심사 코드가 승인하지 않으면 저장을 거부하고 작성창에 내용을 유지한다. 알림에는 원문이나 반응한 사람의 계정을 담지 않는다. 검토 대기 중에는 추천에서 제외한다. AI 자동 차단은 기본 꺼짐이다. 주간·월간 순위는 제외했다.

## 재현

저장소 루트, Node 24와 Chromium 기준이다. 개발 테스트 의존성만 tests/tweets 아래 설치한다.

```sh
npm install --prefix tests/tweets
node tests/tweets/policy.mjs
node tests/tweets/db.mjs
node tests/tweets/identity.mjs
node tests/tweets/admin.cjs
deno test --allow-env tests/tweets/edge.mjs
node tests/tweets/ui.cjs
deno check supabase/functions/beagu-tweet-v1/index.ts
node tests/school-likes-contract.mjs
node tests/desktop-topic-rows-model.cjs
node tests/bolly-feedback-v202211.cjs
node tests/v202232b-local-batch-31.cjs
```

- UI 검사는 Playwright에서 외부 통신을 차단하고 요청을 로컬 PostgreSQL 호환 PGlite로 연결한다. CHROMIUM_PATH로 실행 경로를 지정할 수 있다. 인증·회원 등급, 기존 계정 및 원장 표는 시험용 대체물이다. 결제 함수는 기존 마이그레이션의 실제 본문을 읽는다. 모델 호출과 운영 권한을 검증하는 시험은 아니다.
- tests/tweets/parallel.mjs는 테스트 역할과 테이블을 생성한다. 별도의 빈 로컬 PostgreSQL 클러스터만 사용한다. /tmp 아래 접근이 제한된 전용 소켓 경로를 TWEET_TEST_SOCKET으로 지정한다. 6개 동시 댓글의 닉네임 일치와 49회에서 11개 동시 하트 중 한 건 승인 검증을 통과했다.
- 위 회귀 검사 4개는 변경 전후 통과했다. 별도 tests/school-search-unification.mjs는 원본과 변경본 모두 search.html의 CSS 버전 검사에서 실패했다. 기대값은 20261118-blue-outline2이고 원본 참조는 13401-readable이다. 테스트를 완화하거나 기존 CSS를 변경하지 않았다. 브라우저 시험에서는 수원 학교 목록과 중앙초등학교 복수 기본카드를 확인했다.

### 검증 범위

- 신규 검사 7개 묶음(policy, db, identity, admin, edge, ui, parallel)과 Deno 타입 검사가 통과했다. identity는 저장소의 실제 회원 연결·승급·MFA·학교 하트 함수와 합성 세션을 결합했다. Edge 검사는 외부 통신 없이 대체 응답으로 AI 전달 필드·비인가 접근 차단·통신 실패를 검증했다.
- 기존 검사 13개 중 11개 통과, 2개는 원본과 같은 실패다. 학교 검색 CSS 버전과 나의 기록 구독 안내 문구(기대 Lv.1·2, 실제 Lv.0부터)가 원인이다. 이 두 검사는 변경하지 않았다. 탐색 계약 검사에서 새 서버 파일이 미등록으로 판정되어 기존 방식대로 다섯 파일의 이름과 SHA-256을 등록한 뒤 재실행했다. 디렉터리 전체를 제외하지 않는다.
- 통과 검사 이름은 school-likes-contract, desktop-topic-rows-model, bolly-feedback-v202211, v202232b-local-batch-31, admin-auth-authorization-static, bolly-chat-reissue-v202210, bolly-home-examples-privacy-v202216, bolly-home-examples-v202212, mixed-home-feed-v1, v11500-harmonious-navigation, v202231a-local-batch-24다. 전체 저장소 검사를 뜻하지 않는다.

## 공개 전 점검

1. 운영 버전과 실제 회원 세션, 레거시·재발급·차단 회원 판정, 원장 제약, EXP 함수, 학교 actor 연결, 다른 공개 집계와 앱 로그를 대조한다. 테스트 DB 계정과 운영 계정은 연결하지 않는다. 관리자 화면·실시간 구독·분석 도구·공개 순위에서 글과 보상 시점을 대조해 신원을 추정할 수 있는지 확인한다.
2. 별도 스테이징 DB에서 후보 SQL을 한 번만 검토 적용한다. 실제 스키마와 다르면 중단한다. 서버의 기존 함수 정의와 제약은 복구용으로 보존한다. 브라우저 공개 키로 비공개 스키마, RPC, 알림과 소유 정보에 접근할 수 없어야 한다.
3. Edge 함수 beagu-tweet-v1은 서버 설정 TWEET_ENABLED=true와 쉼표로 구분한 정확한 TWEET_ORIGINS가 필요하다. 익명 읽기는 게이트웨이의 공개 호출 설정을 별도 확인한다. 쓰기는 X-Beagu-Session을 서버에서 검증한다. 클라이언트의 endpoint는 기존 API 호스트를 참조하므로 스테이징에서는 클라이언트의 허용 출처와 API 주소, 관리자 Supabase 설정을 함께 격리된 값으로 바꿔야 한다. 운영 주소에 스테이징 출처만 허용하지 않는다. SUPABASE_SERVICE_ROLE_KEY와 GEMINI_API_KEY는 서버 전용이다.
4. TWEET_FLASH_MODEL에 허용된 Gemini Flash 모델을 지정한다. 다른 AI로 전환하지 않는다. 학생·교직원 이름과 간접 식별 정보는 규칙만으로 완벽하게 가릴 수 없다. 외부 처리 조건과 로그 보유 정책, 비식별 평가와 오판 검증 전에는 실제 이용자의 글을 보내지 않는다. TWEET_AUTO_REVIEW는 기본 꺼짐을 유지하고 EXP 차감 폭은 TWEET_EXP_PENALTY로 별도 확정한다. 관리자 검토함에서 정상·차단·복구·유지를 처리한다. 1~100 범위의 차감 폭 설정 전에는 차단이 실행되지 않는다. 미완료 검토는 관리자 목록에 남으며 무인 재처리 스케줄은 아직 없다.
5. 학교 하트는 후보 SQL 설치만으로 바뀌지 않도록 tweet_private.switches.school을 false로 둔다. 계정 매핑이 하나로 결정되는지 확인하고 기존 당일 사용분을 이관하거나 한국 시간 날짜 경계에 전환한다. 학교 연동 스위치를 켜고 기존 add/set/취소 클라이언트로 합산 한도를 재검증한 뒤 트윗을 연다. 회원 매핑이 없는 세션의 학교 하트 예외는 출시 전 확정한다.
6. 남은 과제는 작성 보상 악용 방지 한도 확정, 실제 모델·재발급·권한 전파·캐시·로그를 포함한 스테이징 통합 시험이다. 원문 삭제 시 보존되는 제재 증빙과 소유 관계의 보유기간도 확정해야 한다.
7. TWEET_WRITES=false는 등록·수정·결제·하트 요청을 멈추되 삭제와 신고는 유지한다. TWEET_FEED=false, TWEET_ALERTS=false로 추천과 반응 알림을 각각 중지할 수 있다. 전체 장애 시 TWEET_ENABLED=false로 Edge 노출을 끄고 기존 클라이언트로 복구한다. 학교 지급은 별도 스위치로 멈춘다. 기존 EXP 합산 함수를 복구하기 전 조정 원장과 회원별 잔액을 대조한다. 기록을 삭제하거나 운영 데이터를 덮어쓰는 롤백은 사용하지 않는다.

## v2.02.47 자정 배포 준비 (2027-01-02, `dev/v20270102-tweets-v4-prep`)

기준을 실웹 `v2.02.46`(`de2f8710d6ff90d8631c061b4a3585d93de9b58e`)으로 리베이스했다. 실웹 배포·push·운영 DB 쓰기는 하지 않았다.

- **리베이스**: `491c5286`(v2.02.37 기준 v4 후보)을 `de2f8710` 위로 이식. 충돌 4곳 해소 — `index.html`·`school-qa.html`(둘러보기·체류 배구공 스크립트 유지 + `js/tweets.js?v=20270102-tweets4` 추가), `js/beagu-bolly-widget-v1.js`(출석 체크 리스너와 `beagu:points-refresh` 리스너 양쪽 유지), `tests/v11500-harmonious-navigation.mjs`(v2.02.46 허용목록 + `tweetSources` 해시 고정). `tweet.html`은 v2.02.46 머리글·메뉴(지역찾기·지역·학교비교)·자산 캐시 키에 맞췄다.
- **기존 점검 결함 수정**: `js/beagu-points-widget-v1.js`에 `TWEET/REPLY/HEART/HEART_UNDO` 라벨 추가(회원증과 동일). `tweets.js`·`tweets.css`·`tweet-review.js`·`tweet.html` 자산에 `?v=20270102-tweets4` 캐시 키 추가(커뮤니케이션 코트 동적 로더 포함). 페이지 수 계약 테스트는 `tweet.html` 편입으로 늘어난 쪽 수(위젯·메뉴·참여 인증 46/24→47/25 등)에 맞춰 갱신했고, v2.02.46에서 이미 낡아 있던 `v202220`·`v202228p` 페이지 수 부분도 현행 키·쪽수로 맞췄다.
- **최소 안전장치(설정값 구조)**: `tweet_private.settings`에 `reward_daily {"post":3,"comment":5}`, `report_hide_members 3`, `school_chips false`를 시드했다.
  - 작성 보상 일일 상한: 본글 하루 3회·댓글(답글) 하루 5회. 초과해도 글은 저장되고 `ownership.awarded=0`, 보상 원장만 적립하지 않는다. `status.rewards`로 오늘 사용량/한도를 내려 작성창과 등록 뒤 안내문을 띄운다. 같은 회원이 같은 맥락(본글 목록 또는 같은 부모 댓글)에 같은 문장을 연달아 올리면 `DUPLICATE`로 거부한다.
  - 학교 칩 자동 부착 OFF: `settings.school_chips=false` 기본이며 `prepare`가 값을 내려준다. 작성자가 작성창의 「학교 이름을 칩으로 붙이기」를 명시적으로 켰을 때만 학교 칩을 붙인다. 관리자가 설정을 true로 바꾸면 자동 부착.
  - 신고 누적 자동 숨김: 서로 다른 회원 3명(`report_hide_members`)이 신고하면 `state='hidden'`으로 가려지고 검토 대기열(`review.reason='pending'`)에 올라간다. 공개 목록·피드·댓글에서 빠지고 작성자 「나의 기록」에만 원문·상태가 보인다. 관리자 정상 처리는 `live`, 차단은 `blocked`, 이의신청·복구 흐름은 그대로다.
  - `TWEET_EXP_PENALTY`: env 미설정/잘못된 값은 명시적 기본값 `0`(경험치 차감 없음). 관리자 수동 차단은 0~100에서 허용하고, 자동 심사(`TWEET_AUTO_REVIEW=true`) 차단은 1~100이 설정된 때만 실행한다.
  - `waitUntil(review)` 실패는 더 이상 무음으로 삼키지 않고 `console.error("beagu-tweet review failed:", …)`로 남긴다. RPC 오류도 던져 로그에 남긴다.
- **공식 계정·큐레이션 표시 구조**: `content.post_kind`(`user`·`official_topic`·`archive_curation`)를 추가하고 `project`·`feed` 응답에 `kind`·`official`을 내려준다. UI는 `🤖 볼리`(`official_topic`), `📌 배구지수 에디터`+`「역대 응답에서」`(`archive_curation`)를 표시한다. 공식 글은 회원 계정·`ownership`·`aliases`가 없고, 하트는 받을 수 있지만 알림 대상은 없으며, 회원의 수정·삭제는 `DENIED`다. 신고가 3명 모이면 `review.member` 없이(`null`) 가려지고 검토 대기열에 오른다.
  - 초안 시드: `supabase/candidates/anonymous-tweets-v1-seed-official.sql` — 공식 화두 2건(볼리) + 역대 공개 통계 큐레이션 2건(에디터, 2023~2026 응답 20,823건·4,277곳·2026 1,188곳 18.8% / 2026 전국 3기준 T 38.58·J 34.42·P 41.39) 초안. **실행하지 않았다.** 특정 학교·개인 실명 없음(`명주초`·`유천초` 금지).
- **검증**: `bash tests/tweets/check.sh` 전체 PASS(policy·Deno type·edge·admin·db·신규 safety·identity·ui·parallel). 신규 `tests/tweets/safety.mjs`가 설정 기본값, 보상 상한·초과 저장, 연속 중복 거부, 신고 3명 숨김·검토·차단(penalty 0), 공식 시드 4건·회원 권한 거부를 검사한다. v11500 탐색 해시 갱신 후 PASS. 로컬 정적 209종 기준선 대비 새 실패 0(기존 실패 28→27, `v202220` 회복). `generate-candidate-metadata --check` PASS. 로컬 Playwright 1440/390 15검사 PASS(피드·작성 UI·공식 배지/「역대 응답에서」 라벨·가로 넘침 0·콘솔/페이지 오류 0) 및 스크린샷 `attachments/2027-01-02/tweets-v4-prep/`.
- 배포 순서·env·단계 오픈·롤백은 `work/v202247/tweets-deploy-checklist.md`에 정리했다.
