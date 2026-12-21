# 학교별 조회수

2026-12-20 코드 대조로 정정. 기준 코드: `js/search-telemetry-v1.js`,
`js/school-view-counts-v1.js`, `supabase/school-view-combined-v2.sql`,
`supabase/migrations/20261120_admin_owner_school_view_exclusion.sql`.
이 문서는 셈 방식을 바꾸지 않고 실제 동작만 기술한다.

## 무엇을 세는가

- Lv.0/Lv.1/Lv.2 검색 카드와 공개 학교 보고서에 눈 아이콘 카운터를
  표시한다. 표시 문구는 「검색 및 상세조회 합계 N회 · 유형별 하루
  중복 제외」이다.
- 합계는 두 종류의 합이다. 같은 브라우저·같은 학교·같은 날
  (Asia/Seoul)에는 종류별로 최대 1회씩, 하루 최대 2회까지 오른다.
  1. **검색 종류**: 검색 확정(`search_confirmed`, 명시 검색에서
     결과가 정확히 1곳일 때) 또는 검색 화면에서 학교 선택
     (`school_selected`, 출처가 `search`/`search-lv1`/`search-lv2`인
     경우). 두 이벤트는 같은 일별 중복 제거 표
     (`beagu_private.school_search_view_daily_v2`)를 공유하므로,
     같은 날 확정과 선택이 모두 있어도 검색 종류는 1회만 센다.
  2. **상세 종류**: 상세 열람(`detail_viewed`). Lv.1/Lv.2 상세 펼침과
     공개 보고서 페이지 열람이 여기에 속한다. 일별 중복 제거 표는
     `beagu_private.school_view_daily`이다.
- 보고서 페이지에서 학교를 여는 동작은 선택이 아니라 상세 종류로
  센다. 보고서의 `school_selected`(출처 `school-report`) 이벤트는
  기록만 남고 조회수 RPC를 부르지 않으며, 이어지는 `detail_viewed`가
  센다. 따라서 그날 이미 상세를 본 브라우저가 보고서를 다시 열어도
  오르지 않는다.
- 검색 결과 노출(인상)과 결과 여러 건인 일반 텍스트 검색 자체는
  세지 않는다.

## 기록 경로

1. `js/search-telemetry-v1.js`가 이벤트를 `beagu_log_school_search`
   RPC로 먼저 저장한다. 저장이 성공(`data === true`)한 경우에만
   이어서 `beagu_record_school_view_v2` RPC를 호출한다. 위젯
   (`BeaguSchoolViewCounts`)이 없거나 늦게 로드돼도 기록은 시도한다.
2. 서버 RPC는 저장된 이벤트가 10분 이내이고 학교가 운영 중이며
   이벤트 종류·출처가 위 규칙에 맞을 때만 센다. 방문자 UUID는
   솔트 SHA-256 다이제스트로만 바꿔 비공개 일별 표에 남기고,
   공개 표(`public.beagu_school_view_totals`)에는 합계만 있다.
   원본 UUID·IP·이름·이메일·검색어는 조회수 표에 저장하지 않는다.
3. 표시 위젯은 `beagu_school_view_counts` RPC로 최대 40곳의 합계를
   읽고, 서버가 확인한 수치만 표시한다(`applyConfirmedCount`).
   네트워크 실패 시 가짜 값을 만들지 않고 비워 둔다.
4. 위젯의 구 `record()` 경로는 호출하는 곳이 없는 죽은 코드이며
   구 RPC `beagu_record_school_view`를 부른다. 실제 기록은 위
   텔레메트리 경로만 쓴다. 제거 여부는 별도 결정 사항이다.

## 제외

- 관리자 계정(`public.beagu_admin_accounts`에 활성화된 Supabase Auth
  사용자)으로 로그인한 상태의 기록과, 비공개 소유자 브라우저
  다이제스트(`beagu_private.school_view_admin_exclusions`)에 등록된
  브라우저는 서버에서 제외된다. 다이제스트는 미등록 상태라 이
  경로만으로는 로그인하지 않은 운영자 브라우저를 거르지 못한다.
- 운영자 기기 표시(v2.01.05에 포함): 기기·브라우저마다 한 번
  `https://baeguindex.com/?owner-device=on`을 열면 localStorage
  플래그 `beagu-owner-device-v1='1'`이 켜지고, 그 브라우저에서는
  방문 기록·검색 이벤트·조회수 기록을 보내지 않는다
  (`?owner-device=off`로 해제). 플래그는 서버로 보내지 않으며
  신원 증명이 아니다. 자기 기기 기록만 빠지므로 조회수를 부풀릴
  수 없다. 사이트 데이터 삭제·시크릿 모드·새 브라우저에서는 다시
  켜야 하고, 이미 오른 조회수는 되돌리지 않는다.

## 그 밖의 성질

- 계측 시작 전 이벤트는 소급하지 않는다. 과거 이벤트는 반복
  브라우저 중복 제거와 테스트·관리자 동작 식별이 불가능하기
  때문이다.
- 클라이언트는 같은 학교·종류·페이지 이벤트를 5초 안에 다시
  보내지 않고, 상세 열람은 페이지 로드당 학교별 1회만 보낸다.
  최종 중복 제거는 서버 몫이다.
- 모든 조회수 표는 RLS가 켜져 있고 anon 직접 접근이 없다.
  공개 경로는 위 RPC 두 개뿐이다.
