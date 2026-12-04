# v1.23.11 — net 공통 권한 변경 전 검토안

기준 SHA 690b5f0ed6201ad3976e3e31a30591016f0f7b14; 누적 성공 기록 900개 보존. 아래 SQL은 검토용이며 실행하지 않았다. 신규 역할은 NOLOGIN 유지.

## 운영 메타데이터 및 모델
- 기존 운영·서비스 역할 16개(명예의 전당 역할 제외, pgbouncer 포함, PostgreSQL 내장 pg_ 역할은 별도). 현재 직접/상속 권한 및 pg_read_all_data/pg_write_all_data의 내장 스키마 권한을 고려하면 8개는 공통 USAGE 제거 후 접근을 유지하고, 8개는 명시적 USAGE 보완 후보이다.
- 보완 후보: authenticator, dashboard_user, pgbouncer, supabase_auth_admin, supabase_privileged_role, supabase_realtime_admin, supabase_replication_admin, supabase_storage_admin.
- 활성 예약 작업 15개 모두 postgres 실행; net 직접 참조 1개. postgres는 현재 직접 USAGE 보유. 정적 의존성 분석은 실제 자동화 호출 성공 보장이 아니다.
- net 스키마 소유자와 현재 PUBLIC USAGE 부여자는 supabase_admin. 관리 연결 postgres는 USAGE WITH GRANT OPTION 없음. 따라서 이 변경은 현재 연결로 실행할 적격성이 없다. 권한 우회 금지. 공급자 지원 및 소유자 권한을 가진 공식 관리 경로가 필요하다.
- PUBLIC의 net 관계 2개 읽기/쓰기 ACL 및 함수 12개 실행 ACL은 그대로 유지하는 최소 스키마 차단 후보이다. 즉 객체 ACL 자체의 쓰기 권한은 여전히 존재하며, 완전한 최소 권한 인증이 아니다. 간접 호출 가능성, 다른 스키마, 기존 권한 경로까지 확인해야 하고, 객체 수준의 쓰기 권한 0 조건을 충족하지 못하면 로그인 활성화를 금지한다. 내장 pg_ 역할 및 미래 확장 재설치/권한 재생성 영향도 공급자 검토가 필요하다.
- 기존 net 공통 권한을 제거한다고 새 역할만 제외되는 것은 아니다. 새로 생성되는 역할과 내장 역할에 대한 영향이 있으며, 이 문서에서는 실제로 확인한 16개 운영·서비스 역할의 유효 스키마 접근을 보존하는 후보만 작성한다.

## 적용 후보 SQL (미실행; 별도 승인 및 공급자 확인 후만)
```sql
BEGIN;
SET LOCAL lock_timeout = '1500ms';
SET LOCAL statement_timeout = '10000ms';
-- Provider-authorized schema owner/grantor ONLY; current management connection cannot apply.
-- Recheck current ACL and role list before proceeding; this is NOT a migration.
GRANT USAGE ON SCHEMA net TO authenticator, dashboard_user, pgbouncer, supabase_auth_admin, supabase_privileged_role, supabase_realtime_admin, supabase_replication_admin, supabase_storage_admin;
REVOKE USAGE ON SCHEMA net FROM PUBLIC RESTRICT;
-- Run all effective-access comparisons in the same transaction.
-- Any mismatch -> ROLLBACK. First rehearsal always ROLLBACK.
ROLLBACK;
```

실제 적용 승인 시에도 첫 시험은 동일 트랜잭션 ROLLBACK으로 종료. 실제 변경을 허용하려면 직전 ACL 재조회, 모든 기존 역할의 has_schema_privilege 비교, 의도한 기존 객체 ACL 불변 확인, 새 역할의 직접/간접 접근 차단 확인, 공급자 관리 역할 영향 확인이 선행되어야 한다. 전부 통과 및 별도 승인 시에만 최종 COMMIT을 검토한다. 기존 역할의 ACL을 새로 부여할 때 소유자와 grantor 일치를 확인하고, 기존 부여분을 중복하거나 삭제하지 않는다.

## 복구 후보 SQL (미실행)
```sql
BEGIN;
SET LOCAL lock_timeout = '1500ms';
GRANT USAGE ON SCHEMA net TO PUBLIC;
REVOKE USAGE ON SCHEMA net FROM authenticator, dashboard_user, pgbouncer, supabase_auth_admin, supabase_privileged_role, supabase_realtime_admin, supabase_replication_admin, supabase_storage_admin RESTRICT;
-- Verify original ACL and existing operating roles before committing.
-- Separate approval required for actual restoration.
ROLLBACK;
```
복구는 적용 후보가 정확하게 해당 8개 직접 USAGE만 새로 추가하고 PUBLIC USAGE만 제거했으며 이후 ACL 변경이 없는 경우에 한한다. 그 외에는 실제 변경 전 ACL 스냅샷에 맞춰 복구안 재작성. 기본 롤백은 적용 트랜잭션 자체의 ROLLBACK이다.

## 전용 역할 실제 SQL 검증 후보
현재 postgres는 신규 역할에 대한 ADMIN TRUE / SET FALSE / INHERIT FALSE 멤버십을 갖는다. PostgreSQL 17에서 ADMIN OPTION 보유자가 별도 SET 권한을 부여할 수 있는 공식 문법을 검토했다.
```sql
BEGIN;
SET LOCAL statement_timeout = '8000ms';
GRANT beagu_honor_reader_v12311 TO postgres WITH SET TRUE, INHERIT FALSE, ADMIN FALSE GRANTED BY postgres;
SET LOCAL ROLE beagu_honor_reader_v12311;
SELECT current_user = 'beagu_honor_reader_v12311' AS correct_role;
-- Run only fixed SELECTs: roster, approved-visible rows, official game snapshot and compact query.
-- No DML. No raw payload or credentials in output.
RESET ROLE;
ROLLBACK;
```
이 시험도 별도 승인 전 실행 금지. 최초 권한 부여가 실패하면 즉시 종료. 관리자의 기존 ADMIN 멤버십(부여자 supabase_admin)은 변경하거나 삭제하지 않는다. 같은 트랜잭션의 ROLLBACK 후 멤버십 원상복구, NOLOGIN 유지 여부 확인. 실제 DB 연결/TLS/pooler 실행 검증을 대체하지 않는다. 읽기 SQL만 실행하며 운영 데이터 및 철회 정책 변경 금지.

공식 문서: https://www.postgresql.org/docs/17/sql-grant.html , https://www.postgresql.org/docs/17/sql-revoke.html , https://www.postgresql.org/docs/17/predefined-roles.html .
신규 DB 테이블·RPC·CI·Chromium, 서버 적용, 실제 배포, Vercel 사용 금지.
