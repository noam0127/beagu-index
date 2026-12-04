# R5 경량 연결 후보 (미적용)
Parent 2a1323742567431e9e6856c4080667bed6492c9e. 36 신규 JS 단언 실행 성공 (모의 RTCPeerConnection 및 메모리 신호 중계). 기존 테스트 재실행 없음. 실제 WebRTC 네트워크, Safari/PC, 타격감 및 실시간 물리 검증 없음.
- 별도 제어 채널 reliable/ordered, 이동 snapshot unreliable/unordered, 20Hz 기본 상한(잠정), 송신 buffer 상한, 오래된 이동 패킷 무시, ICE 선행 수신 보관. Host offer/guest answer. 조작/충돌/25점 경기 본체에 연결하지 않음. 새 연결을 위한 signaling epoch, ACK/retention/cleanup, retry/timeout/ICE restart 및 전송 오류 복구 필요. 이 참조 모델의 메모리 저장소는 다중 인스턴스 배포 불가.
- 신호 relay는 서버 확인된 room membership 주입 전제; 같은 방 상대만 조회, SDP/ICE만 허용, room/actor 분당 60 요청(잠정), 64개 inbox 상한. 실제 서버 인증/영속 RPC/레이트 제한 검증 필요. 직접 연결의 IP 노출 가능성, TURN 비용/정책 및 iOS 네트워크 전환 검증 필요.
- R4B 학교명/공통 대기열/공개 모집/친구 링크 그대로 보존. 학교명을 검증된 기존 선택 계약으로 전달, 참가 동의 명시. RPC와 DOM 연동은 아직 미완료. 이번 모델은 별도 API를 가정하고 실제 운영에 접속하지 않음.
- 포인트 부정 획득 방지, 서버 경기 판정은 사용자 요청으로 범위 제외. 포인트 2배는 기존 결과 처리 연동 후속. 점수 조작 가능성 수용. 서버 접근 권한/요청 제한은 유지. 
- 부하 예시 100명, 10분, 20Hz, 1:1, 순수 이동/상태 메시지만: 서버 경유 Realtime 송수신 합산 240만건 대 P2P direct 경기 메시지 서버 0건(조건부), 설정 시 signaling 추정 3900 requests(플레이어당 24 send+15 poll 가정). TURN 100% relay이면 양방향 relay ingress+egress payload 약 384MB, 실제 overhead 제외. signaling/대기/결과/재접속/기존 트래픽은 별도. 실제 비용·처리량 보장 아님. 초기 동시 경기 상한은 실측 이후 결정.
- 신규 CI/Chromium/운영 DB/서버 적용/배포/선행 통합/Vercel 없음. Reference https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/createDataChannel and https://developer.mozilla.org/en-US/docs/Web/API/RTCDataChannel/bufferedAmount.
