# 막힘없는 코트 — 중앙 통합 계획기 (개발용)
기존 #501/#534/#711과 #511을 재사용한다. 운영 승인·OIDC·exact SHA gate는 변경하지 않는다.

1. #501 담당은 운영 DB state/history/jobs의 일관된 최신 스냅샷과 검증 완료 PR의 정확 base/head SHA를 수집한다. 전체 활성 job 및 관련 후보를 조회하지 못하면 complete=false. 후보의 state, risk, priority는 최신 승인/HOLD 및 실제 개발 검증 기록을 대조하여 입력한다. 입력의 verified는 배포 승인이 아니다.
2. `node scripts/release-manager/central-batch-plan.cjs inventory.json` 실행. Git 객체가 없으면 먼저 읽기 전용 fetch. 예시 구조: {"schema":1,"complete":true,"production":{"version":"v2.00.11","sha":"<40 hex>"},"jobs":[],"frozen":null,"candidates":[{"number":123,"base":"<40 hex>","head":"<40 hex>","state":"verified","risk":"low","priority":2}]}.
3. 최대 5개/100개 경로, 각 후보 최대 40경로. 실제 Git base/head/live tree entry 비교. 동일 내용은 제외하되 원본 PR 발행 완료라는 뜻은 아니다. 운영 변경과 겹치거나 후보 간 충돌하면 반환. 인증·자료·서버·개발 도구 및 P0는 별도 검토. 후보 priority 0~3, 미검증/보류/차단/대체 제외. 누락·실패를 승인으로 해석하지 않는다.
4. 선택된 후보는 중앙에서 최신 운영판에만 적용하고 변경 범위와 원문을 대조한다. 중앙만 버전/메타를 생성한다. 정확 통합 SHA를 frozen={base,head,prs}로 원장에 등록하고 신규 배포는 같은 공통 잠금에서 대기한다. 동결값은 매 회차 동일하게 사용한다. P0 긴급 상황은 기존 단일 publisher 규칙에 따른다.
5. 공식 CI 6개 및 정확 최종 gate·관리자 MFA/OIDC·발행 이력을 모두 확인한다. 후보가 동결 중이면 새 후보 생성하지 않는다. stale 동결은 운영 재확인 후 다시 통합하며 이전 결과를 다른 SHA에 승계하지 않는다. 실제 발행된 동결은 원장을 대조하고 닫는다.

이 도구는 통합 계획만 생성한다. 자동 재통합, 실제 원장 수집/동기화, 잠금의 서버 강제, 위임 승인은 후속 구현이다. 사용자 데이터·인증 정보를 입력 또는 저장하지 않는다.
