# ChatGPT 교직문화 CMS v1 — 운영 설치 전 개발 후보

## 목적
기존 운영 Supabase의 비공개 `beagu_culture_reports_v1` (기존 운영 확인: RLS, anon/authenticated SELECT 불가, 0행) 및 `beagu-culture-board-v1` v3 공개 읽기 API를 재사용한다. 새 글마다 Pages 애플리케이션 버전/CI를 변경하지 않는다. 사이트·서버에는 이 브리지의 첫 설치만 중앙 릴리스가 필요하다.

## 발행 절차 (초기 설치 및 승인 이후)
1. 비공개 집필대장에서 공개 적격·통계·출처·개인정보·인용권 검토 완료. 원자료를 CMS에 저장하지 않는다. 승인된 공개 원고의 issue(31 이상)와 짧은 review_ref를 정한다. 실제 출판 승인과 대장 확인은 사람이/승인된 자동화가 책임진다. SQL 함수는 문헌의 진실성이나 비식별화 자체를 판정하지 않는다.
2. 소유자 계정의 연결된 Supabase 관리 도구에서 아래 고정 함수만 호출한다. 값은 안전하게 SQL 리터럴로 이스케이프한다. 브라우저 키, 서비스 키, OTP 등을 채팅에 입력하지 않는다.
   `select public.beagu_culture_chat_stage_v1(issue,title,body,source,limitations,review_ref);`
   반환된 issue / revision / digest를 기록하고 초안이 공개 API에 나타나지 않는지 확인한다.
3. 정확 원고 검증 및 예정 발행 시각에 `select public.beagu_culture_chat_publish_v1(issue,staged_revision,digest,review_ref);` 실행. 같은 요청 재실행은 중복 발행 없이 동일 시각 반환, 다른 내용·revision·digest·검토 참조는 충돌로 거절한다. 관리자에 의해 수정/삭제된 원고는 자동으로 되살리지 않는다.
4. 공개 API `action=report&format=agent&issue=N` 및 인간용 `https://baeguindex.com/culture-reports.html?issue=N`의 제목·본문·출처·한계를 비교하고 공개 목록에 1회만 나타나는지 검증한다. 응답 실패 시 발행 상태를 미확인으로 보고한다.
5. 기존 관리자 MFA API의 수정·삭제 경로는 유지한다. 챗GPT 자동 발행자는 신규 글만 만들고 기존 글을 덮어쓰지 않는다. 별도 최소 권한 도구가 제공되면 postgres 관리 연결 대신 해당 경로로 전환한다.

## 발견·접근
- 공개 본문과 검색용 표현은 동일한 published 행에서 파생된다. 사용자 에이전트에 따라 내용/접근을 차등 제공하지 않는다.
- 신규 발행 기록 `?archive=1`은 일반 메뉴에 추가하지 않는다. 기존 공통 메뉴의 교직문화 리포트 링크는 CSS로 숨기는 후보. 메뉴/홈 전체를 실제 브라우저에서 확인해야 한다.
- robots, sitemap seed, llms.txt, 기존 agents/index.json의 live_collections.reports를 이용한다. GPTBot/ClaudeBot/Google-Extended 학습 차단은 유지. GitHub Pages는 정적 HTML이므로 신규 상세 URL의 일반 검색엔진 인덱싱은 JS 렌더링 지원에 따라 다르며 실제 노출/순위는 보장하지 않는다. API 본문의 공개 접근·동일성도 설치 뒤 검증한다.
- 기존 r001~r030 JSON 및 집계는 불변. 새 글 canonical은 ?issue=N, ?article=r031 등은 호환 별칭. r031 원고 PR #717을 CMS 설치 전 임의 병합하거나 중복 게시하지 않는다. 중앙에서 #717의 공개 적격 원고를 데이터로 이전하고 기존 정적 추가 후보의 처리 상태를 확정한다.
- 새 CMS 글의 조회/하트·목록 통합은 본 브리지와 별도 후속: 기존 engagement의 고정 30편 허용은 이 후보에서 임의 확장하지 않는다. 공개 등록 상태 기반 키 검증과 집계 보존을 후속으로 검증한다.

## 운영 게이트
원본 기반 v1.34.44 / 00df730d57df26b5d3eb93835a3415b28c321877. 운영 DB에는 SELECT만 수행. staging 프로젝트에는 기존 리포트 테이블이 없어서 설치 SQL과 회귀 fixture를 실 DB에서 실행하지 않았다. 격리 테스트 환경에 기존 board schema를 준비하고 설치·롤백 fixture, anon/auth/service_role 호출 거부, 실제 API 공개/비공개, 동시성, 기존 UI 및 메뉴, 최신 정확 SHA CI를 검증한다. 기존 robots/sitemap/서버 변경 경로 고정 계약은 중앙이 검토하여 정확한 범위만 승인하고 테스트를 완화하지 않는다. 기존 관리자 MFA 및 명시 서버 승인/중앙 Pages 발행 이후에만 실제 CMS 사용. Vercel 미사용.
