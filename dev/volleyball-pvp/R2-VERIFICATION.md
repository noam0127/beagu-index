# R2 신규 검증 기록
기준 R1 d6e421c013e10cd112587f3d41ca39bba2f6e64f 보존. R2 코드 e8db41ada9b9b9566f388550c062a54558a7becf.
로컬 테스트 3개 파일 Git blob SHA와 GitHub 원본 일치: lobby.mjs 7a95ff0600ff4e42285d8767d582138fd866282d, preview-server.mjs 519b5f2613a48d4b0af2f22842f7529468f42433, preview.html 31625303d1e484393446766d4aea3fb7368613bc.
Node 구문 검사 2개 성공. 신규 HTTP 계층 15/15: distinct session credentials, origin check, no bearer denied, invalid bearer denied, create target 25, client actor ignored, join second session, host receives pair, guest cannot view token, ready HTTP, guest receives host ready, both ready HTTP, host observes both ready, cancel HTTP, host observes cancellation.
기존 설치 Chromium 정적 화면 12/12: 390x844 / 1440x900, entry/waiting/paired 각각 overflow 없음 및 표시 버튼 높이 48px 이상. JS를 제거한 정적 마크업에 상태별 hidden 속성만 설정하여 검증. 실제 UI 이벤트/클립보드/브라우저 네트워크 연동은 검증되지 않음. localhost navigation ERR_BLOCKED_BY_ADMINISTRATOR로 브라우저 통합 시험 중단, 우회하지 않음. Safari 미검증. 기존 R1 34개 검사를 별도로 재실행하지 않음.
Supabase 실제 DB 및 Realtime 변경/호출 없음. 계약 문서만 추가. SDK/인증/영속 저장소/동시성/실제 기기 접속/재접속/게임 물리/포인트 모두 출시 전 별도 검증 필요. 운영 배포 및 선행 버전 통합 없음.
