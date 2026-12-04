# v1.23.11 — 명예의 전당 전용 읽기 연결 승인안

기준 SHA: 6bca5c27241ec168c4649112dce24b01308b285c. 기존 누적 성공 검사 기록 900개 보존.
상태: 검토용 문서. SQL 실행, 계정 생성, 권한 변경, 비밀 설정, 서버 적용 금지(별도 승인 필요).

## 실제 운영 메타데이터 확인
- 대상 10개 관계 모두 RLS 활성. 8개에는 기존 정책 없음. schools 및 beagu_school_game_point_totals에는 기존 읽기 정책 있음.
- 기존 게임 순위 함수 public.beagu_school_game_rank_snapshot_v12304()는 STABLE, SECURITY INVOKER이며 PUBLIC 실행 권한 없음. 따라서 함수 실행 권한뿐 아니라 내부 참조 컬럼과 행의 읽기 권한이 필요함.
- public/beagu_private 범위의 PUBLIC 공통 관계 SELECT/쓰기 권한 및 SECURITY DEFINER 실행 권한이 없는 것으로 확인. 이는 전용 계정 생성 후 전체 유효 권한 감사를 대체하지 않음.
- 제안 역할 beagu_honor_reader_v12311은 현재 없음.

## 최소 권한 계획
신규 역할 하나, NOINHERIT, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS. 초기 NOLOGIN; 승인된 안전한 자격증명 설정 완료 후 LOGIN. CONNECTION LIMIT 3을 초기 후보로 사용하되 pooler에서 실제 전역 제한을 검증. public 및 beagu_private 스키마 USAGE만; 현재 DB CONNECT 필요 여부 확인. 기존 역할 상속/멤버십, 객체 소유권, 데이터 쓰기, RLS 우회, 신규 스키마/함수/테이블 생성 권한 부여 금지. default_transaction_read_only=on, statement_timeout=2500ms, lock_timeout=500ms, idle_in_transaction_session_timeout=4000ms를 기본 설정 후보로 지정. 서버 코드의 READ ONLY 트랜잭션과 제한도 유지. read-only 기본 설정만으로 권한을 강제할 수 있다고 간주하지 않음.

아래는 컬럼 허용 목록과 해당 전용 역할에만 적용할 FOR SELECT 정책의 조건이다. 표 전체 SELECT 권한 부여 금지. 기존 정책 수정·삭제 금지. PostgreSQL SQL 함수의 실제 실행 계획이 컬럼 권한을 요구하는지 전용 계정으로 확인.

| 관계 | SELECT 컬럼 | 전용 행 조건 |
|---|---|---|
| public.schools | school_id, school_name, status, school_kind | status='운영' AND school_kind='초등학교' |
| public.beagu_2026_official_school_profiles | school_id, source_year | source_year=2026 |
| public.beagu_edited_school_rows | school_id, source_row, survey_year, source_tab, release_status | survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED' |
| beagu_private.beagu_2026_civic_publication_hold | school_id, active | active IS TRUE |
| beagu_private.beagu_2026_percentile_v13_decisions | id, school_id, access_level, decision, decided_at | access_level=2 (최신 철회 여부 계산을 위해 REVOKE 외 결정도 포함) |
| public.arcade_game_scores | game, school_id, score, win_time_tenths | game IN ('volleyball_25','teacher_run_retirement') |
| public.beagu_school_game_point_receipts | session_id, school_id, points | true (기존 순위 함수 조인에 필요한 키 및 점수만) |
| public.arcade_game_sessions | id, game, school_id | game IN ('volleyball_25','teacher_run_retirement') |
| public.arcade_fastest25_records | session_id, win_time_tenths | true (기존 순위 함수 조인에 필요한 키 및 시간만) |
| public.beagu_school_game_point_totals | school_id, points | true |

기존 게임 순위 함수 EXECUTE 한 개만 명시적으로 부여. 익명·authenticated·PUBLIC에 신규 권한 부여 금지. 참여자 원자료, 편집본 display_values, profile, ip_hash, 사용자 인증/세션 토큰, 관리자/검토자 신원 및 메모는 직접 읽기 권한에 포함하지 않는다. 게임 세션 조인 키는 서버 내부에서만 사용하고 API에는 반환하지 않는다.

## 별도 승인 후 수행할 순서
1. 정확한 권한 SQL을 검토하고 승인받는다. 1개 역할, 컬럼 SELECT 10개 관계, 역할 전용 SELECT 정책 10개, 기존 함수 EXECUTE 1개, 스키마 USAGE 2개(필요 시 DB CONNECT)만 허용. 운영 스키마에 신규 테이블·RPC 생성하지 않는다. 먼저 NOLOGIN 상태로 준비하고, 권한 및 기존 정책과 충돌 여부를 감사한다.
2. 신뢰할 수 있는 관리자 환경에서 강력한 임의 비밀번호를 생성하고 DB 연결 정보를 설정한다. 채팅, GitHub, 로그, 공개 파일, 명령 기록에 비밀번호나 DSN을 넣지 않는다. 프로젝트 공식 연결 설정에서 해당 역할을 위한 TLS 검증 가능한 접속 방식/포트/사용자 형식을 확인한다. 기존 관리자 또는 service_role 비밀을 재사용하지 않는다. 서버 비밀 BEAGU_HONOR_READ_DB_URL에만 보관한다. 연결 비밀 등록 후에도 BEAGU_HONOR_HALL_ENABLED는 false로 유지한다. 현재 도구에는 비밀 등록·조회 수단이 확인되지 않았으므로 관리자 환경에서 수행한다.
3. 전용 역할의 실제 접속, 권한/행 가시성, 6291개교 집계 및 769개교 승인 판본 시점 일치, 보류·철회 가시성, 기존 공식 게임 순위 일치, 금지 컬럼과 쓰기 권한 거부, 역할 상속·PUBLIC 권한·타 스키마 유효 권한, TLS 및 pooler 연결 한도를 검증한다. 기존 관리자로 검증한 SQL 성공을 전용 역할 성공으로 간주하지 않는다. 철회 보호 검증을 위해 운영 자료를 변경하지 않는다.
4. 별도 서버 적용 승인 후 기존 beagu-level-api 한 개의 전체 파일 구성을 보존하고 업데이트한다. 실제 런타임 의존성 및 제한된 부하 시험을 통과한 경우에만 서버 및 프런트 활성화 여부를 다시 승인받는다. 최종 관리자 등록 전 v1.23.11 릴리스 메타데이터와 선행 버전, 기존 공식 검증 경로를 확인한다.
5. 장애 시 기능 플래그 비활성화, 전용 역할 로그인 차단, 전용 연결 비밀 제거/교체, 기존 서버 원본 복구를 검토한다. 필요한 실제 롤백 변경은 별도 승인. 기존 자료, 기존 역할, 기존 정책은 보존한다.

신규 CI·Chromium·Vercel·홈페이지 실제 배포 금지. 이 문서는 실행된 변경사항이나 등록 가능 판정을 의미하지 않는다.
