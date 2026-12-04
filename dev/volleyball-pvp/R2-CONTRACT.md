# R2 대기방 연결 계약 (승인 전 설계)
실행: node dev/volleyball-pvp/preview-server.mjs → http://127.0.0.1:8765/ (Node 22, 로컬만). 외부 접속 금지. 다른 브라우저 프로필에서 초대 링크를 열고 참가. 현재 HTTP 2초 상태 조회이며 실시간 게임 아님. 브라우저 토큰은 데모 전용, 실제 세션 계약 미확정.

## 저장소
비공개 room(id, invite_hash UNIQUE, status, expires_at, revision, target CHECK 25, mode CHECK friend), membership(room_id, actor_id, role, ready, active; UNIQUE(room_id,role), partial UNIQUE(actor_id) WHERE active). 토큰 원문은 최초 1회만 반환, SHA-256 해시 보관. 서버 검증 세션의 actor만 사용. 일반 클라이언트 직접 접근 차단, RLS 및 권한 최소화. 생성/참가/준비/취소/만료를 단일 트랜잭션으로 처리하고 room row lock, active unique 및 서버 시각으로 경합 방지. 요청 idempotency key와 rate limit, 만료 정리, 서버 장애 복구 필요. 아직 SQL 구현/적용 없음.

## 전송
POST create/join/status/ready/cancel: 세션 검증, 대상 room 멤버만 응답; 초대 토큰은 fragment로 전달하고 즉시 URL에서 삭제. 응답은 상태, role, roomId, target=25, mode, ready flags, expiresAt, 차기 revision. 실제 배포 전 익명 서버 세션 및 세션 복구 규격 확정. 2초 polling은 대기방 fallback만; 경기 프레임 전송 금지. 추후 Supabase private Broadcast는 membership 기반 수신 권한 확인, 서버 발행 revision 힌트만 전달, status 재조회로 복구. 클라이언트 직접 상태/점수 발행 금지. 전역 Realtime 설정 변경 금지. 참고 https://supabase.com/docs/guides/realtime/authorization . 실제 SDK 및 RLS 검증 미수행.
 
## 범위
기존 게임/조작/타격감/25점 규칙 파일 수정 없음. 운영 DB, Edge Function, 배포, CI 및 Chromium 설치 없음. 랜덤 매칭·실제 경기·보상은 후속 버전. R1 기반 로컬 메모리 저장소만 실행; 기기 간 실제 인터넷 연결 및 부정행위 방어 검증은 미완료. 30분 데모 세션, 방 만료 10분은 잠정값. 브라우저 재접속/네트워크 실패/요청 손실에 대한 운영 복구 설계 필요.
