# 중앙 발행 경로 인계 · #794

운영 전환 승인 후 적용 기준. #501의 2026-12-13 22:20 KST 이후 기록과 #794의 `df0d5946344c2915aa4c1b60ab7d96c3c961ed19`에서 시작했다. 코드 전용 CI는 운영 승인과 별개다.

| 구분 | 고정 기준 |
| --- | --- |
| 기존 main | `4229336bba2133dcd5afc2011dd3f5c5c8320602` |
| 공개판 및 원장 | v2.00.14 · `b73cf32f0a9845dd62524a76e209c73d6e271578` |
| 명부 Git blob | `d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3` |
| #782 | v2.00.15 · `7f16abf45bbfed06275f229aa79e28bc486fdc62` · 기존 [6개 CI 및 정확 SHA 게이트](https://github.com/noam0127/beagu-index/actions/runs/48875256392/job/150542074857) 재사용 |
| 운영 v18 원본 | `docs/pages-785-resume-release-manager-v17-candidate.ts` · Git blob `360ee9bc748a9b627a27e0f5860e953da1c8cef3` · SHA-256 `5493e63ae28cc3664287ed935ee71e400d705016ea143f1efd246ac0936987a7` |
| 기존 컨트롤러 | workflow 425621535 · `.github/workflows/beagu-release-controller.yml` |

## 운영 진단만 별도 수행할 때

`node scripts/release-manager/edge-review-bundle.mjs probe`는 검토용 소스 목록과 해시를 출력한다. `--sources`는 같은 순서의 배포 파일 JSON만 출력한다. `rollback`은 실제 v18 원본 한 파일이다. 세 파일의 진단 묶음 SHA-256은 `5aa3a08528b2d9bffd0e6fa423774b0193395e794889a75cd29459181fc5fcdb`다. 인증 경계와 기존 worker는 그대로 유지한다. 오직 소유자의 활성 MFA, status.check_latest, 활성 작업 없음, 위 두 SHA가 맞는 경우에만 고정된 GitHub GET을 최대 다섯 번 실행한다. 결과는 BEAGU_RELEASE_ACCESS_V1 분류와 HTTP 코드만 남긴다. 평상시 폴링에서는 실행하지 않는다. 확인 후 기존 원본과 설정을 복원하고 소스 바이트를 대조한다. 배포 버전 번호는 증가한다.

기존 토큰의 [workflow dispatch](https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event) 권한은 해당 저장소 Actions 읽기·쓰기다. Contents, Deployments, Pages 조회 성공만으로 실제 POST 성공을 판정하지 않는다. 401, SSO 정책, 403, rate limit, 비활성 workflow를 구분한다. 승인 전 POST나 권한 확인용 테스트 잡을 만들지 않는다.

## 별도 정식 전환 절차

1. main, 원장, 공개판 네 파일, 명부, 활성 잡과 실행 중인 컨트롤러를 다시 확인한다. 이전 #782 실패, 종료한 명부 사건, #790과 #803은 재사용하지 않는다. #796과 #809는 완료된 기준선이다.
2. 전환 승인 후 활성 작업이 없는 동안 신규 승인 접수를 중단한다. 운영 DB의 기존 transition_v2와 상태 스키마를 확인한다. 검토한 SQL 순서는 docs 아래 pages-general-{claim,dispatch,publish,ack,failure}-install-candidate.sql, pages-data-refresh-claim-install-candidate.sql 이다. 이전 복구 SQL과 테스트 fixture는 운영에서 실행하지 않는다. service_role 전용 권한과 기존 데이터 보존을 확인한다.
3. `staged` 모드로 만든 전체 Edge 소스를 동일한 함수에 사용한다. 기존 verify_jwt=false 및 함수 내부 소유자·세션·AAL2 검증, GitHub OIDC issuer/audience/repo/ref/workflow 검증을 유지한다. 파일명 v19는 후보 명칭이다. 운영 버전 번호는 서버가 지정한다. 기존 BEAGU_RELEASE_DISPATCH_TOKEN을 유지한다. pages-general-download-hosts.mjs에 해당 저장소에서 관측한 GitHub Actions의 정확한 저장소 호스트 23개를 고정했다. 선택 설정 BEAGU_RELEASE_ARTIFACT_DOWNLOAD_HOSTS와 BEAGU_RELEASE_LOG_DOWNLOAD_HOSTS는 쉼표로 구분한 부분집합으로만 제한할 수 있다. 서명 URL이나 와일드카드는 사용하지 않는다. 새 호스트, 누락, 파일 검증 실패는 중단한다. 저장소 자격은 다운로드 호스트나 공개 사이트로 전달하지 않는다.
4. 정식 PR로만 기존 단일 컨트롤러를 교체한다. main push는 설치 확인만 하고 환경을 만들지 않는다. 전환 시점의 서명된 push에서만 기존 ZIP과 CI 로그를 GET으로 읽고 BEAGU_RELEASE_INSTALL_V1에 판정만 남긴다. 이 일회성 관측은 보존 기한에 영향을 받으며 새 발행의 증명에 쓰지 않는다. 예약 실행은 일반 승인 잡을 가져가지 않는다. 초기 설치가 끝난 운영 서비스의 bootstrap과 과거 복구 요청은 차단한다. 코드 변경 없는 명부 경로는 기존 서명된 생성기와 이전 발행 증거를 결합하고 일반 발행과 같은 검증을 거친다. 롤백도 별도 새 컨트롤러 명세, 직전 이력과 소유자 MFA가 필요하다.
5. 최신 main의 실제 SHA, workflow blob과 normal-release-manifest.json, 공개판, GitHub Pages 상태 및 기존 배포 0건을 확인한다. #782 소유자 MFA 승인 한 건만 접수한다. 성공 기준은 예약된 작업의 HTTP 200 및 저장된 run ID, 동일 첫 실행 OIDC, 고유한 실제 main SHA, 해당 환경 실행 귀속, 허가 전 실제 ZIP 검증, 단회 Pages POST, provider 성공, 공개 네 파일 연속 두 번 일치, 독립 검증 및 단회 ACK와 이력이다. 204·시간 초과·저장 불일치·발행 불확실성은 조정 대기로 남긴다. 예약을 풀거나 수동 재시작하지 않는다.
6. ACK 후 자동 검토는 #801의 고정 SHA 및 브랜치, 선행 원장과 이력, 정확 CI와 버전을 확인한다. 현재 #801은 #782를 포함하며 같은 v2.00.15를 사용하므로 새 버전과 별도 검증이 필요하다. 기존 #798은 중복 발행하지 않는다. 후속 배포마다 검토된 명세 PR의 새 main SHA 및 별도 MFA를 사용한다.

## 중단과 원복

운영 연결 중 불일치가 발생하면 접수를 막고 실제 작업과 발행 허가 유무를 먼저 확인한다. 활성 작업이나 발행 가능성이 남아 있으면 기존 worker로 돌리거나 작업·이력·배포 증거를 지우지 않는다. 작업이 없을 때만 검토된 역방향 PR 및 보존한 Edge 원본으로 돌아간다. 추가 컬럼과 감사는 유지하고 신규 RPC의 실행 권한을 검토한다. 임시 진단 복원은 SQL이나 컨트롤러를 변경하지 않는다.

## #794 이후 권한 거절 처리

소유자 승인이 기록되고 dispatch가 403으로 거절되면 예약과 응답을 그대로 보존한다. 기존 승인으로 수동 실행, 재전송, cron 인수, 워커 대체 실행을 하지 않는다. 기존 prepublish 실패 RPC는 실행 ID가 있는 running 작업에만 사용한다. 이 거절 건에는 적용할 수 없다.

후속 후보는 GitHub GET 두 개로 토큰 종류와 계정·저장소·저장소에 대한 사용자의 push 권한을 확인한다. BEAGU_RELEASE_IDENTITY_V1의 만료일 비교는 운영 진단 참고용이다. Actions 쓰기 권한은 실제 승인 후 HTTP 200과 run ID로 확인한다. 새 POST의 403은 DB에 결과를 저장한 뒤 BEAGU_RELEASE_DENIED_V1에 사유와 GitHub 요청 ID 헤더 존재 여부, 요구 권한 표시 여부만 기록한다. 응답 본문이나 헤더 값은 기록하지 않는다.

이전 건의 종료는 소유자 지시와 별도로 확인된 미실행 증거에 한정한다. 해당 main의 dispatch 0건, 실행된 발행 단계 0건, Pages 상태 빈 값, 환경 배포 0건, 기존 공개 네 파일 두 차례 일치, 원장·감사·실행·허가·이력 불변을 확인한다. 승인·예약·HTTP 결과와 controller SHA를 지우거나 재사용하지 않는다. 다음 시도는 새 정식 PR로 만든 미사용 main, 해당 저장소 전용 토큰 확인, 소유자 새 MFA가 필요하다. 명세만 변경된 push도 설치 확인만 수행한다.
