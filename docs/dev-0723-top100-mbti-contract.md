# DEV-0723 2차 후보: 공식 TOP100 + Lv2 MBTI 유형 학교 추천
- 2026-12-11 직접 운영 PostgreSQL 읽기 전용: 기존 공식 함수의 동일 산식/동점 규칙에서 limit 10→100만 변경한 SELECT 비교. 누적100/최단51/배구점수100/교직47, 각 첫10 기존과 정확 일치. 운영 DDL/쓰기 없음.
- 기존 공식 TOP10 RPC/트로피 계약 유지. 신규 별도 service_role 전용 TOP100 SQL 설치 후보 및 Edge GET school_rank_snapshot=100. 게임기록 화면에 한해서 10개씩 더보기, 최초 10, 최대100, 부족 시 실제 기록까지만. 더보기 시 최신 전체 공식 스냅샷으로 한 번에 교체하여 서로 다른 스냅샷 혼합 방지.
- 신규 MBTI 타입 추천 RPC는 기존 Lv2 세션·현재 승인판 집계에서 허용된 유형·보류/철회·공개 범위에 결합, 최대 15 후보를 랜덤 샘플링, Edge 기존 등록 학교별 reader로 재검증. 화면은 기존 기기 내 선호 이력 기반 최대5 표시. 원응답/축 점수/보호 문항/신규 개인화 정보 전송 없음. 세션 변경/탭 숨김/30초 후 추천 삭제. 기존 aggregate가 미제공이면 추천 미제공.
- 미설치 SQL 2개/Edge 2개, 실제 서비스 적용 금지. 새 RPC 권한/DB/Edge 실제 검증, 모바일/PC, 기존 #708 병합, CI 계약 정정 남음.

## 권한 대조 및 기존 계약 복구
- 운영 역할 메타데이터 SELECT: service_role의 기존 게임 집계 테이블 접근 허용. MBTI private edition 및 audit 직접 SELECT는 금지되어 있으므로 기존 권한 확대 없이 private SECURITY DEFINER 함수(명시적 Lv2 해시/만료/identity 검증)와 service_role만 허용한 public SECURITY INVOKER wrapper를 사용. 실제 설치 후 role별 권한/함수 결과 검증 필요.
- 기존 개인 경기 아카이브 JS는 운영 기준 원본으로 복구·보존하고 새 게임기록 페이지에서만 신규 학교 순위 JS 로드. 기존 동작 검증을 삭제하지 않고 새 페이지 전용 순위/링크/권한 계약 추가. 기존 CI에 새 테스트 import. 전체 nav cache revision 및 2.0 통합/브라우저 검증 추가 필요.
