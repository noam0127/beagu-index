# 전국 맞춤 교직문화 개선 리포트 (개발 후보)

기준 SHA: 76d4044a330ef7c63dbbc6dea38224bf000f32d0

2026-12-08 공개자료 대조 결과: {
  "schema": "beagu.institution-report-manifest.v1",
  "asOf": "2026-12-08",
  "sourceRevision": "ea18eb4d63505a2e8256d95a37750bc2",
  "counts": {
    "school": 4329,
    "office": 176,
    "province": 17,
    "ministry": 1,
    "national": 1
  },
  "historicalUnique": 4253,
  "participation2026": 997,
  "unmatched": 0,
  "overseas": 18,
  "total": 4524,
  "officeScope": "명부 정규화, 공식 기관명·관할 검증 전",
  "status": "candidate-not-published"
}

- 신규 빌더는 공개 학교 명부·2023~2025 조사 존재 기록·2026 공개 참여 인증 목록·학교알리미 기본정보·공개 연구 요약만 사용한다. 학교 원응답, 비공개 문항, Lv1/2 데이터, 개인 추정 가능 자료를 읽지 않는다.
- 모든 대상의 개별 보고서 객체를 생성한다. 학교별 충분표본 공개 집계 미연결은 구체 진단이 아닌 확인 계획으로 표기한다. 지역 수치를 개별 학교에 귀속시키지 않는다.
- 전국 17 시도 집계와 교육부 제안·국가 종합을 분리. 재외·직속은 지원청 중복 배정하지 않는다. 창원 센터는 통합. 명부상 기관명/관할은 외부 공식 명부 확인 필요.
- 명시적 발행 주체 및 자발적 참여 확대와 독립 평가 기반 국책 시범 제안. 의무 응답·서열화 금지.
- 실행: node scripts/build-institution-reports.mjs --participation /path/to/public-certificate.json --as-of YYYY-MM-DD --out /path/to/fresh-directory
- 결과물은 HTML·동일 JSON, 전체 검색 목록, 다단계 연결을 생성한다. 모든 실제 파일 생성·검증·공개 철회 동기화·기관명 확인과 #587/#583 통합, 기존 공식 CI 및 OIDC 중앙 발행 전에는 운영 게시하지 않는다. robots 정책은 변경하지 않는다. 검색엔진 색인이나 AI 인용은 보장하지 않는다.
- 실운영 배포 전 2026 인증 revision과 현재 공개 범위를 재조회하고 철회된 자료 제거. 신규 또는 수정 내용의 검토·정정 이력·링크 점검 필수.
