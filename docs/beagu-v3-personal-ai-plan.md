# DEV-0713 | 3.0 내게 맞는 배구지수
1.0 찾아보는 배구지수(데이터 열람형) → 2.0 찾아가는 배구지수(피드형) → 3.0 내게 맞는 배구지수(AI형).

## 1차 코드: 독립 프로토타입
`preview/beagu-v3/index.html`은 기존 내비게이션/메인 화면에 연결하지 않는 실험 화면이다. 웹 서버에서 해당 경로를 열면 채팅·둘러보기 탭, 규칙형 이용 안내, 공개 학교/지역 명부 검색, 직접 선택한 관심 주제 기반 콘텐츠 정렬을 이용할 수 있다. 명부는 기존 public-school snapshot 스키마와 신선도 검증 후 사용한다. 학교 상세는 공개 기존 페이지로 이동한다. 미지원 질문에는 추정 답변을 하지 않는다.
대화/관심사는 메모리에서만 관리; 새로고침 초기화. 서버 전송, LLM, API 키, DB 변경 없음. 프로토타입은 운영 서비스가 아니며 noindex는 접근제어 수단이 아니다. 사용자 동의 및 접근제어 구현 전 운영 발행 금지.
## 확인
`node tests/beagu-v3-preview.mjs` — 합성 fixture 16개 핵심 계약. 이번 회차 함수 본문 16개 검사는 실행했으나 저장소 Node 실행, 브라우저·실제 명부/390px·CI·인증 검증은 미완료.
## 차기 단계
#708 및 실제 2.0 운영 기준 확인, 기존 홈/피드 컴포넌트와 카드 재사용. 명부 검색 및 비교·통계 read-only 도구 서버 계약, Lv별 필드 allowlist/권한 철회, 사용자 동의/삭제/비용 제한, 실제 AI 모델 및 키 별도 검증. #501 중앙 발행 전 exact SHA 공식 6 CI와 실환경 검증. 신규 workflow 없음. DRAFT, READY 아님.

## 2차: 자연어 검색과 실제 비교 화면 연동
- 학교명·지역의 제한된 한국어 자연어 문법, 2개 학교 정확한 명부 매칭과 연도 선택을 구현. 기존 `js/statistics-compare.js`의 `compare=학교ID:연도,학교ID:연도` 계약으로 연결; 기존 비교 화면의 자료 확인·인증 정책을 우회하지 않는다. 동명이교/미일치/동일 학교는 임의 선택하지 않는다. AI 및 교직문화 수치 계산은 아직 미연동.
- 명부 조회는 10초 상한, 동시 요청 공유, 5분 경과 후 재확인, 원래 7일 이내 신선도 검사 유지, 조회 기준일 KST 표시. PR 기준 명부 2026-11-22T23:46:31Z는 만료 상태. main의 2026-12-10T07:53:26Z 명부는 확인했지만 자동 갱신 파일 복사 또는 운영 접근은 하지 않음; 중앙 통합 때 최신 정상 스냅샷 동반 검증 필요.
- 동일 함수 정의로 코드 실행 환경에서 자연어·동명이교·비교 URL·보안 경계 20개 검사 통과, 저장소 테스트 파일에 추가. 실제 Node/390px 브라우저/실데이터·공식 CI 미검증. #708 별도 모바일 PR과 최종 통합 필요. DRAFT/NOT READY 유지.

## 3차: 공개 연구 근거 연결
- 명시적인 연도별/4개년/변화 연구 질문에 한해 기존 공개 `data/research-stories-v1.json`의 카드만 조회. 기존 공개 UI 검증 함수 동일성 테스트, 스키마·출처·표본·기간·방법·한계 검증, 텍스트 렌더링, 10초 상한·동시 공유·인증정보 미전송·새로고침 재조회. 학교별/지역별 추론, 원응답 및 생성형 AI 호출 없음. 4개년 연도별 자료와 2025→2026 잠정 비교 구별.
- 기존 연구 JSON 실제 파일 16개 카드 기반 V8 모델 검사 17/ 17 통과. Node 테스트에는 fetch 실패/재시도와 검증 함수 동일성 검사도 추가; Node·390px 실기기·공식 CI는 별도 확인 필요. 실제 운영 v1.34.43 b682a5a4bb1128a49c3c22ca3296186f3ccdb9aa 중앙 #501 기록 기준; 이번 PR base는 기존 v1.34.42 그대로, 최신 통합은 미수행.
- 다음: 명시 동의 후 채팅에서 관심 주제 선택 연결, 삭제·초기화 검증 및 서버 인증 계약. DRAFT/NOT READY/HOLD 유지.

- 동기적 fetch 예외도 공유 요청을 정리하고 재시도하도록 보완. 공식 CI의 base 패턴 확인 후 동일 기준 SHA의 검증 전용 ref 사용 여부 별도 기록.

## 4차: 명시 동의 기반 채팅-둘러보기 연결
- 초기 개인화 OFF. 둘러보기에서 별도 체크박스 동의 후만 주제 선택 가능. 규칙형 채팅 intent가 허용 주제로 분류될 때 추가 버튼만 제시하고, 실제 클릭 전에는 선택값 변경 없음. 저장 범위는 5개 고정 주제 ID만(질문·학교명·지역명·인증·식별자 저장/전송 없음). 기본 콘텐츠 전체 유지, 순서만 조정; 학교 추천·수치 생성 없음.
- 초기화는 선택을 삭제하되 동의 유지, 동의 철회는 선택 및 채팅의 관심사 제안을 삭제. revision으로 초기화/철회 전 제안 재사용 차단. 새 대화는 대화 삭제와 진행 중 응답 무효화; 관심사 별도 관리. 새로고침 시 초기화되는 메모리 시안이며 계정 동기화·영속 저장·서버 권한/AI는 아직 미구현.
- 정확 코드의 동의/초기화/철회/악성 topic/이전 제안 재사용/독립 세션 테스트 추가. #708 모바일 레이아웃 최신 8455f6b 기록 및 #501 v1.34.43 운영 기록과 대조; 아직 독립 화면. 중앙 운영 통합, 최신 명부, 공식 CI와 390px 실기기, 동시접속 및 서버 인증 검증은 남음. DRAFT/HOLD/NOT READY 유지.

## 5차: 공개 연구 전용 서버 계약 (2026-12-11 KST)
- `preview/beagu-v3/server-contract.mjs`는 배포되지 않은 순수 모듈. 기존 공개 연구 검증기를 재사용하며 action/year만 요청으로 받는다. 인증 어댑터는 신뢰할 수 있는 서버 컨텍스트에서 Lv0~2, 주체, 권한 revision 및 만료를 검증해야 한다. 호출 전후 재조회, 만료/철회/수정 시 실패, 공개 전국 연구 이외의 도구는 모두 거부한다. 선택 테스트 더블에는 공개 카드 ID·연도·고정 동작만 전달; 반환 ID를 allowlist 검증하고 근거·연도·표본은 원본에서 재구성. 생성 문장·학교 추천·비공개 원문·인증/질문 전송 없음.
- 단일 인스턴스 보수적 시안: 분당 전역 60회/주체 6회, 동시 8개, 주체 카운터 최대 1,000개, 2.5초 제한, 실패 시 슬롯 실제 종료까지 유지. 운영 한도가 아님; 실제 다중 인스턴스 원자적 사용량/비용 한도, 입구 인증/요청 크기·DoS 보호, 부하·키·결제 검증 필요. 응답 캐시·서버 대화 저장 없음. 기존 브라우저 대화 초기화 유지, 영속 기억·삭제 API 미구현. 실제 서버 인증 어댑터와 엔드포인트는 승인 전 미연결.
- `node tests/beagu-v3-server-contract.mjs` 신규 39 assertion: 기존 공개 JSON 기반 V8 실행 성공(AbortController만 테스트 더블, 실제 타이머). 이전 정확 HEAD 79edb301447ca74aef004b22c048e8924570c206 공식 5/6 성공, Clean 내부 6개 성공/최종 gate 실패: [로그](https://github.com/noam0127/beagu-index/actions/runs/48620447980/job/149418448633) 운영 v1.34.43 b682a5a4… vs 기대 d759769f… stale candidate. 게이트/릴리스 메타 수정 금지; 중앙 통합 필요. #708 HEAD f49d43a… 별도 미검증 수정 기록. 최신 운영/명부 및 2.0 통합, 실제 390px 실기기 및 200~500명 부하 시험 남음.
- 다음: 인증 서버 계약 대조 및 대화 삭제/취소 경계, 실제 Node 테스트와 CI 확인, 최신 운영 통합 준비. 12/14 Astra Pro 인계 시 정확 HEAD, 검증 결과, 미완 범위 및 운영 승인 경계 전달. 모델 자동 전환 가정 없음. DRAFT/HOLD/NOT READY.

## 6차: 대화 삭제와 진행 중 조회 취소 (2026-12-11 KST)
- 요청별 토큰과 AbortController로 새 대화/페이지 이탈 시 기존 요청 무효화 및 취소. 공개 학교 명부는 성공한 현재 요청만 5분 캐시하고 초기화 시 캐시도 제거. 공개 연구 요청은 대화별 분리, 이전 응답이 새 대화 또는 전송 버튼을 변경하지 못한다. 페이지 이탈 시 휘발 대화와 관심사 동의도 초기화해 bfcache 재진입 시 복원을 막는다. 계정 저장·영속 삭제 API는 아직 없음.
- 서버 계약은 신뢰할 수 있는 transport의 AbortSignal만 별도 인자로 수용, 취소 시 테스트 더블에 전달하며 실제 종료까지 동시성 슬롯 보유. 운영 연결/키/DB 변경 없음. 신규 테스트 `node tests/beagu-v3-chat-lifecycle.mjs`.
- 직전 SHA 169b45fb90d3f22d8a40f1dc8036b906e7624e85 공식 5/6, Clean 내부 6/6, [최종 gate](https://github.com/noam0127/beagu-index/actions/runs/48632481455/job/149461900831) stale candidate 확인. 중앙 #501 05시 v1.34.43 운영, #716 인증 후보 6/6 승인 대기, #708 모바일 후보 별도 5/6. 통합/정식 발행 금지 유지. 이전 PR Cloudflare Workers 자동 배포 성공 댓글이 있어 운영/preview 구분 별도 확인 필요; 본 회차 배포 실행 금지.

## 7차: 기존 레벨 서버 인증 계약 대조 및 독립 어댑터 (2026-12-11 KST)
- 중앙 #501 06시 원장상 운영 v1.34.43 b682a5a4bb1128a49c3c22ca3296186f3ccdb9aa; #716 v1.34.44 인증 클라이언트 개선은 승인대기. 해당 운영 Git의 `supabase/functions/beagu-level-api/index.ts` 33~49, 218~225행 실제 확인: 64자 세션 토큰의 해시 조회, 만료, earned visitor RPC 재확인, logout 행 삭제. 공개 verify 응답에는 내부 identity 및 revision이 없으므로 브라우저 verify 결과를 서버 권한 증명으로 재사용하지 않는다.
- `level-authorizer.mjs`: 신뢰 transport가 헤더에서만 요청별 opaque context 생성. 토큰 부재만 Lv0 공개 연구 허용, 제시한 잘못된/철회 토큰은 강등 없이 거부. 기존 check(req)를 매번 호출하는 주입형 어댑터 계약. 실제 구현 시 checkSession(token, signal)은 기존 서버 내부 check 함수와 연결해야 하며 별도 HTTP verify 응답으로 대체 금지. 실제 endpoint/DB/키 미변경. 세션 해시 subject와 요청 내 관측 revision 사용, broker는 만료 변경도 차단. 원문 토큰/방문자 ID는 AI 선택기에 전달 금지.
- 한계: 익명 요청은 임시 공용 bucket(개별 익명 주체 아님), 인증 주체는 세션 단위라 재발급 간 통합 한도 미지원. 현재 revision은 요청 내 관측값이며 DB의 단조 증가 revision이 없어 ABA 변경을 보장 탐지하지 못한다. 다중 인스턴스 원자적 quota, 영속 동의/삭제, transport 크기/입구 제한 및 실서버 권한 대조·부하 검증 필요. 60초 익명 context 수명과 세션별 한도는 임시 보수 정책. 기존 server check 자체 변경 없음.
- 직전 정확 3d3b752570a729bb7a06d2a8a6cb3168847a5cbc 공식 5/6, Clean 내부 6/6 성공, 최종 gate stale candidate (https://github.com/noam0127/beagu-index/actions/runs/48645087402/job/149506390787). DRAFT/HOLD 유지. 신규 테스트: node tests/beagu-v3-level-authorizer.mjs 및 broker expiry change 회귀. 신규 테스트의 실제 Node/실기기 결과는 별도 확인.

## 8차: 공개 연구 HTTP 입구 계약 (2026-12-11 KST)
- 미등록 Fetch API 어댑터 `research-transport.mjs`: 명시 HTTPS origin 허용 목록, POST/JSON 및 제한 preflight, 요청 스트림 크기 512B·수신 1초 제한(임시값), X-Beagu-Session 헤더만 읽고 형식 오류는 거부. 허용 action/year만 새 객체로 전달하고 요청 취소 신호 전달. 오류 응답은 고정 코드만, 모든 응답 no-store. 실제 인증과 quota는 기존 server-contract/level-authorizer의 주입 인터페이스로 연결할 예정. CORS는 인증/봇 차단이 아니며 성공 응답은 신뢰 broker 계약에 의존한다.
- Node v22.16.0 실제 Fetch API/AbortController/ReadableStream으로 신규 독립 transport 29 HTTP 사례 통과. 테스트의 broker/open은 더블; 서버·DB·유료 AI 미연결. 느린 본문·취소·크기·잘못된 origin/레벨/질문·에러 내부정보 차단 확인. 신규 파일 두 blob 로컬 Git hash와 원격 일치 확인. 기존 전체 테스트/390px/부하/실제 CORS 및 운영 인증 미검증.
- 직전 ab6e022177347dcb51600e1809afe8e093989786 공식 5/6, Clean 내부 6 성공, [exact gate 실패](https://github.com/noam0127/beagu-index/actions/runs/48655703838/job/149544200817); 이번 실패 상세 원문 미조회. #501 07시 기록 운영 v1.34.43 b682a5a4…, #716 승인대기. #714 draft/미병합/HOLD 유지. 운영 endpoint·workflow·키·결제·DB 변경 금지. 향후 분산 원자적 한도/ingress rate limit, transport+broker+권한 실제 통합, 계정 기반 동의 및 삭제, 2.0 통합·명부 갱신·12/14 인계.

## 9차: 인증·broker·HTTP 통합 및 공통 사용량 계약 (2026-12-11 KST)
- 신규 `research-service.mjs`는 세 독립 모듈을 실제 Fetch handler로 조립하되 미등록 상태 유지. 기본 선택기는 공개 카드 ID 전체를 반환하는 규칙형이며 외부 API 호출 없음. 서버 checkSession/readPublic/reserveQuota 필수 주입. POST 수신 입구 동시 32개, broker 동시 8개(임시 한도). 입구 제한 초과 시 본문을 읽기 전 503; 취소/timeout 후 실제 종료까지 broker 슬롯 유지.
- broker에 공유 한도 예약 계약 추가: 인증된 서버 주체의 opaque ID와 1 unit만 전달. 정확 true일 때만 자료 조회, false는 429, 오류/불명은 503. 기존 독립 broker 테스트 호환 기본 adapter는 실서비스에서 금지(조립기에서는 필수). 원자적 전역/주체 한도 구현 및 사용량/비용 저장소는 승인 전 미적용. 합성 공유 adapter 두 서비스로 검증, 실제 다중 인스턴스 DB 시험 아님. 단위는 호출 수로 토큰 비용과 다름; 재발급 계정 통합/ABA 및 운영 ingress 제한 별도 필요.
- Node v22.16.0 실제 Fetch/crypto/Abort/streams 사용, 정확 이전 blob 5개를 로컬로 복원하여 신규 HTTP 통합 22건 및 부가 단언 성공. 합성 자료·인증·quota·선택 더블 사용; 실제 운영 자료 및 서버 인증 검증 아님. 이전 SHA f794d2d374551e6a8e7753592b15517e6fa11d61 공식 5/6, Clean release code-only failure 확인(상세 이번 미조회). #501 07시 기준 운영 v1.34.43 b682a5a4… #716 승인 대기. #714 DRAFT/HOLD/NOT READY. 실제 Node 전체 suite, 390px 실기기, 200~500명 실환경 부하, 2.0/명부 통합, 계정 기억/동의/삭제, 공유 quota 및 실제 서버 연결 남음. main/운영 endpoint/DB/workflow/키/결제/직접 발행 변경 없음.

## 10차: 분산 사용량 및 비용 예약 후보 (2026-12-11 KST)
- `quota-adapter.mjs`는 기존 research-service의 필수 reserveQuota 주입용 서버 전용 어댑터. 익명 공용 또는 해시 세션 ID와 단일 호출만 허용. 서버에서 설정한 최대 예상 비용(정수 micro-USD)만 RPC로 전달. boolean 응답 및 error=null만 수용, 오류/취소/불명확 결과는 실패, 자동 재시도 없음. 실제 RPC/유료 API 미연결.
- `docs/beagu-v3-quota-candidate.sql`은 검토용 초안(마이그레이션 아님). 전역 row lock으로 분당/일간 호출·주체별 호출·일 비용 예약을 같은 트랜잭션에서 처리하도록 작성. 예시 60/min 전역, 6/min 주체, 1000/day, 1 USD/day 상한, 500ms lock timeout. UTC 고정 창/경계 버스트·세션 재발급·익명 공용·유휴 시 주체 삭제 지연 한계. 이 수치는 운영 승인/가격 확인이 아니며 실제 유료 모델 호출 시 검증된 최대 비용 예약과 별도 승인 필요. 서버 service_role 전용 권한을 명시했으나 실제 DB owner/권한/동시성/SQL 구문 검증 미실행. 운영 DB 미접속·미적용.
- 신규 37개 JS 사례를 V8에서 실제 adapter 함수로 실행 성공, 500개 합성 요청은 메모리 공유 더블이며 실DB/부하 시험 아님. 취소 signal도 테스트 더블. 이후 정확 Git blob a3a6020f1ee80364e7681bda03c7ef292449e05a / fa1e59fc0c84545336a1bcda05f5172531244218을 로컬 복원·해시 일치 확인 후 실제 Node v22.16.0에서 37/37 재실행 성공. 500개는 공유 메모리 더블이며 SQL/네트워크 부하 아님. 직전 f1ec9f57f9fe3f7b17e72a297b0ad73fdc37d70e 공식 5/6, Clean 내부 6 성공 및 exact gate 실패 job 149593012666 (실패 단계 확인, 상세 로그 원문 미조회). #501 08시 운영 v1.34.44 00df730d57df26b5d3eb93835a3415b28c321877, #718 v2.00.01 draft. 최신 운영 통합은 미실시. 390px/실환경 200~500명/전체 Node suite/계정 동의·삭제/실제 권한 및 DB 테스트 남음. DRAFT/HOLD/NOT READY 유지. main/운영 DB/endpoint/키/결제/직접 발행 변경 없음.

## 11차: 2.0 실시간 검색 연결 및 오래된 명부 차단 (2026-12-11 KST)
- 중앙 #501에서 09:38:24 KST v2.00.01 손안의 코트 exact `235b517d02703ebef90eb5e5a5d066b4d0a03b9f` 운영 발행 확인. 기존 독립 PR base는 v1.34.42로 유지하며 최신 운영판을 직접 병합하거나 바꾸지 않음. 최신 Git의 index.html 및 js/beagu-home-school-search-v1.js에서 `q` 검색 파라미터 및 기존 인증별 검색, search.html 지역 화면, statistics.html 비교 화면, school-report.html school_id 경로 확인.
- 현재 운영 SHA와 개발 SHA의 공개 비교 명부 blob 동일 `81d8085124e53f90802e3b9ec9079f07869cc34c`: generated_at 2026-11-22T23:46:31.240Z (KST 11/23), 6369행(명부 행 수이며 전국 학교 수 또는 참여 수 아님). 7일 제한 초과이므로 3.0에서 학교·지역 결과를 보여주지 않는 기존 정책 유지. 날짜를 화면에 명확히 표시하고 기존 2.0 검색/지역/비교로 사용자 클릭 이동. 학교명 형태만 q에 입력, 일반 질문·토큰·임의 권한·지역/비교 원문 자동 전달 금지. 지역/비교는 파라미터 추정 없이 수동 선택. 정상 명부에서도 기존 카드로 이동 가능. 캐시 조회마다 신선도 재검사. 기존 2.0의 검색 및 인증 정책 자체 미변경.
- Node v22.16.0 신규 독립 freshness/handoff 22/22 통과, 정확 두 blob 비교 후 commit. 실제 명부는 Git JSON 읽기로 확인; actual snapshot stale + fresh fixture lookup PASS. 기존 전체 Node suite, 브라우저/390px 실기기, 실제 검색 응답/권한 및 200~500명 실환경 미검증. 직전 SHA 6b2fbe90… 공식 5/6, Clean release code-only failure; 상세 미조회. 계정 기억·실제 DB quota 및 AI 연결 미완. 별도 disposable postgres 실행환경 없음. 다음: 최신 명부 갱신을 기존 데이터 담당과 조율, 실제 2.0 카드 검색 및 공개 연구 연결/회귀, 개인정보 보호된 관심사 계정 계약, 12/14 인계. DRAFT/NOT READY/HOLD, 운영 DB/endpoint/main/키/결제/직접 배포 없음.


## 12차: 동의 기반 관심사 기억·철회 서버 계약 (2026-12-11 KST)
- 중앙 #501 최신 확인 운영 v2.00.01 `235b517d02703ebef90eb5e5a5d066b4d0a03b9f`. 해당 Git의 `supabase/functions/beagu-level-api/index.ts` check는 session SHA-256, 만료 및 2026 earned visitor를 검증하며 내부 identity_visitor_id/identity_campaign을 반환한다. 일반 계정과는 다름. 현재 후보는 2026 earned Lv2 stable visitor만 서버 기억 주체로 인정하고 Lv0/Lv1 및 다른 Lv2는 기존 휘발 방식 유지(보수적 임시 설계; 운영 정책 미확정).
- 신규 preference-contract.mjs: 서버 주체는 별도 32B secret HMAC으로 도메인 분리한 가명키, 세션 토큰은 SHA-256 digest만 신뢰 저장소 어댑터에 전달. 5개 고정 주제만 허용, 기본 OFF, 명시 enable, setTopics/reset/withdraw, 모든 변경 revision CAS. 철회는 선택값 삭제 및 OFF, stale 수정/이전 동의 복원 방지를 위해 revision tombstone은 유지. 질문/학교명/원문/토큰 저장 및 AI 전달 없음. 전후 실제 checkSession 주입, expiry/identity 변경 시 응답 거부, 반환 데이터 엄격 검사. executeAuthorized는 세션·earned·주체를 변경 트랜잭션 내부에서 재검증하는 신뢰 계약으로 필수 주입. 실제 저장소/HTTP/UI 연결 없음. 트랜잭션 검증 없이는 철회/권한 변경 레이스 안전 보장 불가; 재인증 불가능한 사용자 삭제 경로, tombstone 보존기간·삭제/비밀키 교체 정책, quota/입구 제한 추가 필요.
- Node v22.16.0 신규 39/39 계약 사례 + 추가 단언 성공. 실제 crypto, synthetic auth 및 단일 isolate 메모리 CAS 더블; 실제 DB 원자성/다중 인스턴스·운영 인증 미검증. 직전 0ada459c436a22b5271be132d7d2a768ce0f5310 공식 5/6 통과(Clean release code-only validation failure, run 48684258942; 상세 미조회). 기존 DRAFT/HOLD/NOT READY 유지. 전체 Node suite, 2.0 통합, 공개 명부 갱신, 390px 실기기 및 200~500명 실환경 검증, 실제 서버 동의/삭제 및 대화 기억/AI 미완료. main/운영 endpoint/DB/키/결제/직접 발행 변경 없음. 다음: 기존 2.0 기능 진입점 누락 대조 및 모바일 회귀, 계정 UI 및 삭제 경계, 12/14 인계; 자동 모델 전환 가정 없음.

## 13차: 기존 2.0 탐색·함께하기 진입점 보강 (2026-12-11)
- 운영 기준 v2.00.01 235b517d02703ebef90eb5e5a5d066b4d0a03b9f (#501 11:27 KST), 실제 index.html desktop nav 13개, js/beagu-pocket-court-v2.js drawer 7개 대조. 기존 10 route에 참여통계/명예의 전당/학교MBTI/안내/AI 활용/공개정책/커뮤니티 7개 추가. 조사 참여도 feed에 포함. 참여통계와 조사 참여는 기존 동일 survey.html 진입점 유지. 채팅의 접이식 기존 메뉴 및 둘러보기 총 17개 기능 진입점, 함께하기 질문은 고정 6개 링크. 기존 운영 페이지의 실제 권한 판단 유지, 추가 조회/인증/비공개 데이터 전송 없음. 커뮤니티는 기존 고정 URL 및 noreferrer, 새 탭. 관심사 5개 유지(임시 분류: 명예의 전당=game, MBTI=school, 통계=culture, 안내=guide), 동의 없어도 모든 링크 제공. 모바일 링크 44px 최소 높이·반응형 그리드. 기존 운영 홈/메뉴 직접 변경 없음.
- 정확 작성 소스 기반 V8 87 assertions 성공(신규 Node용 회귀 파일 51 단언 및 운영 링크/파일 존재 대조 포함), app 구문 파싱 성공. Node 실제 전체 suite·DOM/390px 실기기·200~500명 부하 미실행. 직전 a79f917f51c4246f98745dc2c5875ffafc92a55c 공식 CI 5/6, Clean release code-only 실패(상세 미조회). 최신 운영 통합/명부 갱신/실서버 인증·quota·계정 기억/삭제·AI 남음. DRAFT/HOLD/NOT READY, main/운영 DB/endpoint/키/결제/직접 배포 금지. 12/14 인계 시 자동 모델 전환 가정 없음.

## 14차: 2.0 → 3.0 홈 진입점 통합 후보 (2026-12-11 KST)
- 중앙 #501 12:27 운영 기록 v2.00.01 `235b517d02703ebef90eb5e5a5d066b4d0a03b9f`; 기존 PR base v1.34.42 대비 운영 직계 5커밋/56파일 변경, 3.0 기존 26 추가파일과 경로 중첩 0. 기존 PR base와 운영은 여전히 다르며 병합·rebase·READY 하지 않는다. #720/#727/#729 등 선행 후보 발행 후 다시 대조 필요.
- `preview/beagu-v3/home-integration.mjs`는 검토된 운영 홈 Git blob `1fdbb726509c3c084161298afa043f64548073e8`에만 적용하는 순수 가산형 후보. 기존 학교·지역 검색/전체·학교·지역 필터/피드/인증/메뉴의 원문을 보존하며 검색과 피드 사이에 44px 최소 높이의 고정 3.0 링크 1개 추가. 기본 홈을 AI로 대체하지 않는 점진적 진입 방식(임시 설계). 사용자 질의·인증·URL 파라미터·스크립트 전송 없음. 이미 삽입되었거나 기준/구조/앵커 불일치 시 거부. `scripts/build-beagu-v3-home-candidate.mjs`는 제공된 파일 Git blob 해시 검사 후 stdout으로만 후보 생성. 실제 root index.html 및 운영 내비게이션 변경 없음.
- 정확 운영 Git index.html 원문에 19개 V8 단언 통과, 삽입을 역변환하면 원문과 정확히 동일. Node용 테스트 추가; 실제 Node 전체 suite/DOM/390px 실기기 검증은 미실행. 직전 SHA d33064632eaf036da51c973be40e2905c47171bf 공식 5/6, Clean 내부6 성공/최종 exact gate 실패 단계 확인: https://github.com/noam0127/beagu-index/actions/runs/48701671098/job/149703448513 (로그 상세 미조회). 명부 갱신·실제 서버/DB/계정 동의 및 대화 기억/AI·200~500명 실환경 검증 남음. 중앙 추적 전용 DRAFT/HOLD/NOT READY, main/운영 DB/endpoint/workflow/키/결제/직접 발행 변경 없음. 12/14 인계 시 최신 운영 기준에서 재생성 및 공식 검증 필요.

## 15차: 공개 학교 명부·연구자료 수신 한도와 취소 (2026-12-11 KST)
- #501 13:27 운영 원장 v2.00.01 `235b517d02703ebef90eb5e5a5d066b4d0a03b9f` 유지, #720/#727/#729 선행 및 USER HOLD. 해당 운영 Git tree의 공개 명부 blob `81d8085124e53f90802e3b9ec9079f07869cc34c` 585817B, 공개 연구 blob `2190a98510b17562ecf45bfb709bfe5cddff6313` 29409B (asOf 2026-12-08; 연도별 카드 2/3/4/3, 변화4). 자료 자체 변경 없음.
- 기존 directory res.json()과 연구 res.text()의 수신 후 크기 확인 문제를 공통 `public-json.mjs`로 개선. 고정 공개 URL 두 개, credentials omit/no-cache/redirect error 유지. 실제 읽은 바이트 기준 명부 2MiB, 연구 256KiB 임시 cap, Content-Length 및 JSON MIME 검증, 고정 크기 버퍼, UTF-8 fatal decode, 취소/초과/오류 시 스트림 종료. 기존 명부 7일 신선도 및 research schema/근거 검증 유지. 일반 질문/세션/비공개 원문 전달 없음. 기존 preview 회귀 테스트 fetch double을 실제 Response로 변경.
- Node v22.16.0 실제 Response/ReadableStream/AbortController 18/18 신규 독립 사례 통과; 정확 신규 파일 blob 일치 확인 예정. 실제 Pages MIME·브라우저/390px/전체 suite/200~500 실환경 부하 및 서버 연동 미검증. 직전 805b93b78e1897881f48807d5b210adba6c8d8a2 공식 5/6 성공, Clean release code-only failure run 48708125112 (상세 미조회). 실제 최신 운영 통합/명부 갱신, 개인화 서버 기억/삭제, AI/DB/키/결제 승인 경계와 12/14 인계 남음. main/운영 DB/endpoint/workflow/직접 발행 변경 없음. DRAFT/HOLD/NOT READY.

## 16차: 실제 공개 스냅샷 통합 및 관할·동명이교 검색 보완 (2026-12-11 KST)
- 중앙 #501 13:52 기록상 운영 v2.00.01 `235b517d02703ebef90eb5e5a5d066b4d0a03b9f` 유지, #720 v2.00.02 승인 작업 queued(실제 발행 미확인). 독립 #714 DRAFT/NOT READY/USER HOLD 유지.
- 실제 운영 Git 공개 명부 6369행(2026-11-23 KST, 만료)에서 기존 `부산 동래` 검색 0건 문제와 유천초 동명이교 3곳 확인. `directory-search.mjs`로 시도 별칭·교육지원청 정규화/정확 관할 일치, 행정구역 추정 금지, 학교명 정확 일치 우선, 시도+학교명 검색/비교 지원. 기존 비교는 후보 단일일 때만 기존 페이지 링크 생성. 시도 포함 질문은 확인되지 않은 2.0 prefill로 전달하지 않음. 7일 신선도·권한 보호 유지. 결과 문구에서 교육지원청과 행정구역을 구분하고 비교 예시 변경. 검색 규칙은 임시 보수적 선택이며 일부 행정구역/축약명은 기존 화면에서 직접 검색 필요.
- 새 통합 테스트 `tests/beagu-v3-directory-real-data.mjs`는 공개 명부·연구 원본과 역사적 clock(테스트 한정), stale 차단, 검색·관할·동명이교·연도/출처/표본 경계 검증. 정확 운영 Git blob `81d8085124e53f90802e3b9ec9079f07869cc34c` 및 `2190a98510b17562ecf45bfb709bfe5cddff6313`, V8 모듈 import/export 제거 후 실제 함수 실행에서 통합 단언 25/25 통과; 실제 Node 전체 suite/DOM/390px 실기기 아님. 직전 CI는 4 success/1 failure/1 in_progress(Clean failure 상세 미조회). 명부 갱신·운영 통합·서버/DB/계정 기억·비용/부하 검증 남음. main/운영 DB/endpoint/workflow/키/결제/직접 배포 변경 없음. 다음 실제 Node·390px 브라우저 회귀 및 최신 운영 통합 후보 재검토. 12/14 Astra 인계, 모델 자동 전환 미확인.

## 17차: 모바일 채팅 입력·둘러보기 독립 스크롤 및 조회 취소 (2026-12-11 KST)
- 중앙 #501 최신 기록 운영 v2.00.02 `57e05d10c07cacabbdb1a7b03fddeeaa2856078d`, #727/#730 등 선행 후보 별도 진행. 기존 #714 base v1.34.42 및 USER HOLD/DRAFT/NOT READY 유지. root index/운영 메뉴 변경·merge/rebase 금지.
- 독립 preview의 chatScroll/chatComposer 분리, 모바일 767px 이하 화면에 입력창·하단탭 유지, 둘러보기 독립 스크롤, 16px 입력글자 및 최소 44px 조작 영역, visualViewport 높이 갱신, 300px 미만 또는 확대 시 문서 스크롤로 전환(임시 기준). 새 대화와 별개인 조회 취소 버튼을 기존 chatScope AbortController에 연결: 대화 보존·늦은 응답 무효화·다음 요청 잠금 보호. 탭 전환 중 숨겨진 영역에 focus가 남지 않도록 이동. 기존 공개 검색/권한/관심사/페이지 이탈 초기화 유지, 새 저장소/네트워크/AI 없음.
- 실제 로컬 Chromium 144.0.7559.96 / Python Playwright: 390x844·390x420·320x640·390x260·1024x768에서 신규 30/30 UI 검증 통과. 실제 app/HTML/CSS/mobile-shell/chat-lifecycle 사용, 외부 navigation 차단으로 about:blank에 CSS와 import URL만 변환해 삽입, 데이터 및 라우팅/개인화 모듈은 합성 더블. 12턴(24 메시지), 입력/하단탭 가시성·overflow·취소 후 이전 응답/신규 요청 충돌·pagehide·확대 정책·desktop 확인. 실제 물리 스마트폰/키보드/Safari/운영 네트워크/전체 모듈 브라우저 검증은 아님. 원격 tree와 로컬 검증 파일 blob 일치 확인 후 commit. 신규 테스트 tests/beagu-v3-mobile-shell.py(기존 CI 변경 없이 선택 실행).
- 직전 정확 SHA 181f5c596fd7cb68455a5c8e2cab3fdf3c868399 공식 5/6 완료, Clean release code-only failure(run 48717368199, 상세 미조회). 최신 운영 통합/명부 갱신·계정 기억/삭제/실제 인증·AI·실환경 200~500 부하 및 공식 게이트 남음. 운영 DB/main/endpoint/workflow/키/결제/직접 배포 변경 없음. 다음: 실제 전체 모듈 브라우저 검증과 v2.00.02 이후 운영 홈 후보 재검토 및 개인화 삭제·12/14 인계. 모델 자동 전환 미확인.

## 18차: 개인화 동의/삭제 HTTP 경계 및 최신 홈 재대조 (2026-12-11 KST)
- 중앙 #501 14:27 기록에서 v2.00.02 `57e05d10c07cacabbdb1a7b03fddeeaa2856078d` 실제 발행 확인. 해당 Git index.html blob `1fdbb726509c3c084161298afa043f64548073e8`는 직전 검토본과 동일. home-integration.mjs의 검토 기준 SHA만 최신화. 실제 운영 홈 원문으로 V8 12/12 검사(삽입 1회, 기존 5개 ID, 검색-진입-피드 순서, 완전 역변환). 실제 root index 변경/통합/발행 아님. 운영 및 독립 base 차이 유지.
- 새 미설치 preference-transport.mjs: 기존 Lv2 서버 contract의 고정 명령(get/enable/setTopics/reset/withdraw)·상태 검증 재사용. 정확 HTTPS Origin, POST·preflight, X-Beagu-Session 필수, no-store, JSON MIME/UTF-8/실제 bytes 및 길이, 압축 요청 차단, 결과 allowlist 및 토큰/임의 필드 제거. 512B body, 1s body/3s operation, isolate 16개 실행 슬롯(임시 정책): 취소/timeout 시에도 실제 adapter 정착까지 슬롯 점유. 변경 요청 timeout/cancel 결과는 확정 삭제가 아니라 unknown; 재인증 조회 후 사용자 확인, 자동 재시도 금지. 실제 DB transaction·분산 rate limit·인증 회수 후 별도 개인정보 삭제 절차·보존기간 정책은 미구현. 질문/학교/자유문장 저장 금지 유지.
- Node 22.16.0 실제 Fetch Request/Response/ReadableStream/WebCrypto, 기존 contract와 lifecycle, 합성 세션/원자 CAS 더블: 신규 44/44 HTTP 사례 통과. 동의/변경/초기화/철회/이전 revision 재삽입 차단, 인증 철회, 응답 누출, 제한·취소·timeout 후 슬롯 유지. 기존 모바일 Chromium 30/30 회귀 재실행(기존 17차와 동일 합성 데이터 모듈). 물리 기기/전체 모듈 브라우저/실 DB·분산 부하 검증 아님. 검증 신규 코드/테스트 Git blob을 원격 tree에서 일치 확인 후 커밋.
- 직전 exact HEAD `c548e7f095427d7883efcca1236c68e1a90398f9` 공식 5/6, Clean 6개 선행 job 모두 성공, 실패는 exact SHA release gate의 live baseline/6-run 확인 단계(job 149763755467; 로그 원인 미확인). 운영 DB/main/endpoint/workflow/키/결제/직접 배포 변경 없음. DRAFT/NOT READY/USER HOLD. 다음: 개인화 클라이언트 권한·동의 철회 동기화, 전체 실제 모듈 브라우저, 최신 운영 통합, 12/14 Astra 인계; 자동 모델 전환 미확인.

## 19차: 개인화 클라이언트 권한·철회 조정 후보 (2026-12-11 KST)
- 미설치 preference-client.mjs: immutable session lease attach/detach, 이전 계정 요청 취소·응답 격리, 조회 중 개인화 숨김, revision/응답 스키마 검증, 철회 중 기본 피드 투영, unknown 결과 재조회 및 명시 철회만 허용. 인증 이벤트와 실제 UI/HTTP adapter 미연결, 토큰 저장·실 API 호출 없음. 철회 대기 상태는 메모리 한정(재접속 후 별도 삭제 확인 경로 필요). 실제 DB CAS·분산 한도·인증 철회 후 삭제 미완료.
- 실제 transitionPreference 및 신규 client 함수, 합성 요청/세션·지연 응답 V8 37/37 검사(import/export 제거, AbortController 단순 플래그 더블), 운영 v2.00.03 b1b10c50bba50ac41c40a5f1f9edbad89f8c370a index blob e5f2b7a2bf3cfd1ec85f2671be67e2251aba1fe8 실제 Git 원문 역변환/단일 진입점 2/2. root index 미변경. 직전 공식 4/6: 학교자료 PostgreSQL atomic publication/restore fixture 실패(48723192692), Clean exact SHA/live baseline gate 실패(48723192701), 로그 미확인. 실제 Node 전체 suite/390px 실기기/전체 브라우저/200~500 부하 미실행. DRAFT/NOT READY/USER HOLD, 직접 배포·main·운영 DB/키/결제 변경 없음. 다음 실인증 adapter 및 UI 연동, 철회 후 삭제 경계와 전체 모듈 브라우저, 12/14 인계.

## 20차: 계정 관심사 UI 연결 후보 및 철회 CAS 경계 (2026-12-11 KST)
- 기존 preview의 휘발 개인화 기본값 유지. 명시적 connectAccountPreferences({request}) 호출 시에만 계정 패널 활성화; 기존 로컬 동의/질문 추천 제거, 계정 상태 기반 피드, 페이지 이탈 시 기본 피드. 실제 인증 adapter·endpoint·운영 연결 없음. 상태 조회, 동의, 주제 수정, 초기화, 철회 및 미확인 안내 연결.
- 취소된 enable이 늦게 도착하는 경우 disabled 조회만으로 삭제 완료 간주하지 않음. 비활성 상태라도 pending 철회는 CAS tombstone 성공 후 종료. 진행 중인 철회 중복 클릭 차단. 인증/재접속 이후 미확정 삭제 복구 및 실DB transaction은 남음.
- 기존 client 검사 및 신규 panel 합성 DOM/세션/CAS 검사: PASS 37 client checks; PASS 20 preference panel checks (V8, import/export 변환, AbortController 플래그 더블, 실제 transition 부분). HTML ID 9개 대조. 기존 모바일 회귀 runner의 data URL 의존성 갱신, 실제 브라우저/물리기기 재실행 미수행. 직전 SHA 29488ca17060fd47f683cd3220da8746cfb8292d 공식 CI 4/6, Browser 및 Clean 실패. 상세 원인 미확인. 운영 #501 기록 v2.00.03 유지, main/DB/키/결제/직접 배포 없음. DRAFT/NOT READY/USER HOLD.

## 21차: 기존 인증 계약 기반 개인화 세션·HTTP adapter 후보 (2026-12-11 KST)
- #501 최근 기록 실제 운영 v2.00.03 b1b10c50bba50ac41c40a5f1f9edbad89f8c370a, v2.00.05 #735 승인 대기(실제 발행 미확인). 운영 원문 js/beagu-level-state-v1.js blob d6c3d91062713db22242bfce5f4e42b372a77602 및 honor-hall auth blob f209eb281cf8bfa85f90083f6cb713d84d6c3cd3, participation auth blob 5e6057300d40cffca382bc4fad9f033bf313c5c5 대조. 기존 local session key, verify 응답 level 2/provisional false/expires_at, auth/storage/pagehide/focus 이벤트 계약 활용. 실제 기존 코드 변경 없음.
- 신규 미설치 preference-session.mjs: 명시적 후보 URL만 허용(설치·활성화 안 함), 토큰 없는 opaque lease, 확정 Lv2/만료/토큰 일치 재검증, 로그인 변경·로그아웃·탭 저장 변경·만료·페이지 이탈/포커스 시 즉시 무효화 및 늦은 응답 격리, no-store/redirect error/credentials omit/no-referrer, 고정 명령·응답 스키마 및 4096B 상한, 검증 12초/요청 4초/동시 요청1(임시 값), 자동 재시도/복구 없음. UI에서 실제 auth 이벤트·readToken·verify·fetcher 결합은 아직 하지 않음. 재접속 시 미확정 삭제 복구·서버 트랜잭션/분산 quota·권한 재검증 필요.
- Node 22.16.0 실제 Fetch Response/ReadableStream/AbortController/EventTarget, 실제 신규 adapter/lifecycle 원문 및 기존 contract의 동일 검증 함수만 추출, 합성 verifier/fetch/token/events로 35/35 통과. 로컬 신규 adapter blob 61b6c30704ab54ecf8ded7574c53103e4b06f766, test blob 0a3089645b1d7eb6399fb819f3cfaade6826e294, lifecycle 90735f1ebbf989ba2c6a25f0b6dd404756849bdf. GitHub 직접 네트워크 DNS 제한으로 전체 clone/전체 모듈 브라우저 미실행. 물리 기기/실제 인증 및 DB/부하 미검증.
- 직전 exact SHA 9abbf25b97de39a204fd31b76ccd4ae96eb4aa19 공식 5/6 (Browser 포함), Clean 실패 run48732256162 job149805220499의 Verify exact six-run release evidence and live baseline(read only) 단계, 로그 상세 미조회. DRAFT/NOT READY/USER HOLD. 운영 main/DB/endpoint/workflow/키/결제/직접 배포 변경 없음. 다음 UI 통합 테스트, 재접속 삭제 복구 및 12/14 Astra 인계(모델 자동 변경 미확인).

## 22차: 인증·개인화 UI·서버 계약 연결 및 동일 토큰 철회 복구 (2026-12-11 KST)
- #501 최근 운영 기록 v2.00.07 5291d339fcb30ab6e4f9a1fef1ec84422877283c. #730 CMS 별도 설치 승인만 존재, 3.0 서버 승인 아님. 기존 홈 후보는 v2.00.03에 고정되어 최신 운영과 재대조 필요.
- 명시적으로만 호출하는 preference-bridge 및 app connectVerifiedAccountPreferences 연결, 인증 확인 버튼 기본 hidden. endpoint/기존 verifier/credential reader/fetcher를 향후 trusted host가 주입해야 동작. 기존 root 및 운영 auth 코드, DB/Edge/workflow 변경 없음.
- 인증 무효화 전 미확정 동의 철회를 opaque continuity scope로 메모리에만 보존. 동일 토큰 재인증 후에도 주제 숨김, 명시적 상태 확인 및 CAS 철회 성공 전 재동의 차단. 다른 토큰/계정으로 복구 의도 이전 금지. 토큰 회전/페이지 새로고침/브라우저 종료 이후 영속 복구는 불가능하며 서버 측 안정적 principal 기반 삭제 receipt/재조회 설계 필요. 기존 토큰의 메모리 복제는 동일 토큰 continuity에 한정되고 토큰 변경/폐기 시 제거. 자동 재시도/자동 인증 없음.
- Node22.16.0: 실제 기존 contract/transport/lifecycle 원본 blob 각각 856ead7459d7fb8031b3c8a5d3486a2a1198d967 / 249bf72255112a2336f5c018d44f96611fdfc66a / 90735f1ebbf989ba2c6a25f0b6dd404756849bdf 대조. 기존 세션35/35, 신규 bridge23/23 통과(실제 Request/Response/streams/HMAC, 합성 verifier/인메모리 CAS/DOM 더블). Chromium390px 전체 신규 통합 검증 미통과: localhost 및 fixture origin 탐색 관리자 차단, about:blank data URL의 WebCrypto 미지원, 합성 서버 치환 후에도 explicit read 실패(Origin 등 원인 미확정). 실제 페이지 app 연결은 코드 작성만, 전체 DOM·실기기·실DB·부하 미검증. 우회 성공으로 처리하지 않음.
- 직전 exact 7cb8f5de19d4ee87feb93b9d21bfaffba8d604bb 공식5/6, Clean run48734846743 job149813645643 exact six-run release evidence/live baseline 단계 실패. DRAFT/NOT READY/USER HOLD. 다음 최신 홈 기준 재대조, 실제 브라우저 테스트 환경 및 영속 삭제 receipt 후보, 12/14 Astra 인계(자동 모델 전환 미확인).

- 22차 후속: 기존 mobile-shell.py의 data URL 모듈 목록에 session/bridge 추가, 미활성 계정 인증 UI 숨김 검사 추가. 러너 재실행은 전체 소스 로컬 확보 필요; 통과 미확인.

## 23차: 영속 철회 영수증 전이 후보 및 최신 홈 재검토 (2026-12-11 KST)
- #501 최신 운영 기록 v2.00.08 5cd848081c843d802d8a81e1d100812eb9afe707, v2.00.10 #739 승인 대기(발행 미확인). 정확 Git index.html blob f81e802aa165f794bf058fd2721535188a454b87 원문에서 검색/toolbar/feed/nav/level ID, 단일 삽입 위치, 완전 역변환 등 19개 검사 통과. 홈 기준/CLI 설명 갱신. root index.html/운영 변경 없음.
- 신규 미설치 withdrawal-receipt.mjs: 안정 principal의 저장 행에 상태와 마지막 성공 철회 receipt(128bit operation ID, revision)를 원자적으로 기록하기 위한 순수 전이. 기존 CAS 재사용, 동일 receipt 재전송은 역사적 증거만 반환하며 재동의 삭제 금지. lookup은 해당 행의 최근 receipt만 조회, 주제/토큰/principal/receipt ID 응답 금지. 실패·미도착은 성공 아님. 행당 최근 receipt 1개(과거/다른 행은 unknown), legacy 철회 시 이전 receipt 폐기. nextRow는 내부 transaction 값이며 HTTP 전송 금지. 실제 stable-principal 인증/DB CAS/HTTP/브라우저 영속 marker 연결 미완; helper 자체가 권한 강제 아님. 재접속 삭제 복구 완료 아님.
- PASS 35 withdrawal receipt checks (V8, 실제 contract의 순수 전이/validator 추출 및 helper/test import/export 연결 변환, 인메모리 행/JSON 재시작 fixture), 홈 19/19 실제 Git 원문 V8. 직전 44cba3dc087840f49f9adf674a4aadce4c9af3d9 공식 5/6(Browser 포함), Clean run48739701379 job149829716265 exact six-run/live baseline 단계 실패(상세 로그 미조회). 저장소 clone DNS 제한, 전체 ESM/실제 390px/200~500 부하 미검증. 다음 receipt 명령 서버/HTTP·명시적 클라이언트 복구 연결, DB transaction 승인 전 검증. DRAFT/NOT READY/USER HOLD. main/운영 DB/endpoint/workflow/키/결제/배포 변경 없음. 12/14 Astra 인계, 자동 모델 전환 미확인.

## 24차 — 철회 영수증 인증·HTTP 연결 후보 (2026-12-11)
- 운영 #501 최신 기록 v2.00.10 d1ba394c551653e13d0a6301d64f01c07cd26035, #740 v2.00.11 DRAFT. 홈 후보는 v2.00.08 기준이라 통합 전 재대조 필요.
- 신규 withdrawal-protocol.mjs 및 기존 preference-contract/transport/withdrawal-receipt 연동. receipt 조회·CAS 철회는 계약과 HTTP 양쪽 명시적 withdrawalReceipts=true일 때만 허용(기본 false), 기존 명령 불변. 안정 principal HMAC 기반 전후 재인가와 executeAuthorized 내부 원자 권한/CAS 계약 유지. receipt는 현재 동의가 아닌 역사 증거이며, 성공 응답은 status/revision만; 다른 계정/오래된 ID unknown, malformed/extra 응답 fail closed. 실제 DB/endpoint 연결 없음. 새로고침/토큰 갱신 이후 브라우저 복구 marker·UI 연결은 아직 미완료.
- 신규 Node22+ ESM 테스트 파일 tests/beagu-v3-withdrawal-http.mjs 작성. 이번 실제 실행은 V8에서 원본 모듈 import/export 변환 및 synthetic Request/Response/UTF8(ASCII fixture)/AbortController/crypto(비암호학적 deterministic hash)/Map transaction double로 PASS 35 withdrawal HTTP checks. 실제 Node Web APIs, crypto, 물리 390px/전체 브라우저/200~500 부하/DB 미검증. 가상 원자 저장소만 사용.
- 직전 정확 6b71409d08ace7147b82ad00827fa431a8f283a3 공식5/6 (Browser 포함), Clean run48748953016 job149860930669 exact six-run/live baseline 단계 실패. 상세 로그 미확인. DRAFT/NOT READY/USER HOLD, main/운영 DB/endpoint/workflow/키/결제/배포 변경 없음. 다음: 실제 ESM 테스트 실행, 클라이언트 receipt 명령 및 영속 복구 설계(계정 분리), 최신 홈 재대조, 12/14 Astra 인계.

- 24차 후속 회귀: wire validator의 MAX_SAFE_INTEGER는 유효 revision으로 허용하여 기존 순수 전이 overflow unavailable을 보존(현재 revision과 불일치하면 conflict). mobile data-URL fixture에 withdrawal-protocol.mjs를 contract 이전에 등록(정적 순서 확인만). 동일 synthetic V8 하네스에서 PASS 35 withdrawal HTTP checks; PASS 35 withdrawal receipt checks. 실제 Git clone 재시도 DNS 실패, Node/Chromium 전체 원격 소스 실행 및 물리기기 미검증. 두 커밋 모두 독립 DRAFT.

## 25차: 철회 영수증 클라이언트 및 탭 새로고침 복구 후보 (2026-12-11 KST)
- 기존 #714 HOLD 유지. 이전 75000fb9065f14e3d4d4a1c246755c58a2ca7724 공식 CI 5/6 성공(Browser 포함), Clean exact SHA gate 실패 run48758319824 job149892868700. #501 최신 기록 실제 v2.00.11 88e19c3f07051f8cc82a16e5f56203e5d440cbda, 홈 후보는 v2.00.08 기준이며 이번 미갱신.
- opt-in receipt client/session/bridge/panel/app 연결: receipt mode 기본 false. 미래 신뢰 verifier가 계정별 domain-separated 64hex withdrawal_scope 제공하고 명시적으로 탭 sessionStorage adapter 전달해야 활성화. 기존 production verifier에는 이 scope 없음. token 원문/학교/관심사/질문 저장 금지. journal은 scope별 pending receipt ID와 CAS revision만, storage 오류/변조 fail closed, 의도 기록 전 철회 요청 금지, 미확정 응답 이후 새로고침 recovery는 read-only receipt 조회, unknown이면 숨김 유지 및 명시적 재요청만. committed는 역사적 증거, 현재 설정을 표시하려면 별도 명시적 get 필요. 타 계정 분리 및 기존 모드 유지. 동일 탭 새로고침 후보이며 탭 종료, 다른 브라우저/기기, cross-tab 동기화, scope 발급 서버 구현/개인정보 보존 정책·실DB/원자적 권한 재검증/분산 quota/실제 UI 및 브라우저 검증은 미완료. 실제 storage wiring 없음.
- 1차 커밋 3878501f04d0e542a1253c7f8406f9efb0e5846a: 기존 client 37/37 및 신규 recovery 29/29. 실제 원문 V8 import/export 변환, 합성 AbortController/Map sessionStorage/서버 transaction double. 2차 session/bridge/panel 구문 검사 통과, 신규 session test 작성(이 기록 작성 시 실행 전). 전체 ESM/실기기/실제 200~500 부하 미검증. 12/14 Astra 인계 필요(자동 모델 전환 미확인). main/운영 DB/endpoint/workflow/키/결제/배포 변경0.

## 26차 — 복구 scope 발급 후보와 v2.00.11 홈 기준 (2026-12-11)
- DRAFT/NOT READY/USER HOLD. 신규 withdrawal-scope.mjs는 서버 전용 미설치 후보. 기본 disabled; 신뢰 checkSession은 실제 운영 check(req)의 해시 세션 조회·만료·earned-credit 재검증 계약을 구현해야 함. 운영 v2.00.11 88e19c3f07051f8cc82a16e5f56203e5d440cbda의 supabase/functions/beagu-level-api/index.ts blob 6efc7e830c9c1f58670a71e052c10dbbbc48e9ff, check 및 verify 분기 직접 대조. 운영 verify 미변경.
- 확정 Lv2/2026 visitor/expiry 확인 후 HMAC-SHA256 32byte 비밀키로 별도 v1 domain의 scope 생성, 재인가 동일 identity/expiry 확인. 최소 응답 level/provisional/expires_at/withdrawal_scope만. 실제 visitor, 저장 principal, 토큰 원문 미반환. 토큰 갱신 동일 identity·키에서만 복구 scope 유지. 별도 후보 verifier로 기존 badge 응답을 대체하지 않음. 키 회전·캠페인 전환·권한 회수 후의 복구 및 여러 탭/기기 동기화 정책 미완료: scope 변경은 기존 journal을 잃을 수 있으므로 실서비스 활성화 금지. 두 차례 checkSession 추가 부하 및 분산 rate limit 필요.
- Node 22.16.0 실제 ESM/WebCrypto HMAC, 독립 node:crypto HMAC 비교, 합성 checkSession/clock으로 33/33. 로컬 Git blob 97627c865ecbd3ef881f95161d87bd20fbdc1d2f, 테스트 cf1dae82be9aead04a3f416681b122d7e3b7b93e. 실제 DB·키·인증 API 호출 없음. git clone DNS 실패.
- 최신 중앙 기록 v2.00.11 88e19c3f07051f8cc82a16e5f56203e5d440cbda index.html blob f81e802aa165f794bf058fd2721535188a454b87 (이전 v2.00.08과 동일 blob). 홈 후보 LIVE_SHA만 변경, 원본 marker6/6 및 삽입 역변환·단일 ID/링크 검사3/3. root index 미수정. 직전 exact CI 5/6, Clean run48768085944 실패. 신규 CI 별도 조회 필요. 전체 390px/물리기기·200~500 부하·서버 CAS·AI API·정식 발행 미완료. 12/14 Astra 인계, 자동 전환 미확인.
