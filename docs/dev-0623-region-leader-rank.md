# DEV-0623 · 지역의 얼굴 (예정 v1.34.17, 중앙 확정 전)
2026-12-10 현직 교육감 명단: https://www.kgea.kr/page/gov/sub1_3.php (16명, 17개 조사 지역). 광주/전남 통합교육감 김대중, 기존 조사 지역은 분리한다.
## 최종 사용자 UI 정정
세 줄 독립 배치: 1행 지역 특징, 2행 기존 교육청 슬로건, 3행 교육감 이름 · 2026 전국 N위. 2·3행 12px 동일, 전 레벨 및 양 검색 페이지 공통. 좁은 화면 자연 줄바꿈, 기존 단일 상세 링크 유지. 순위 데이터 변경 없음.
## 지역 순위
2026-12-10 KST 운영 DB 읽기 전용 집계. 운영 학교의 승인된 2026 최종 편집본 백분위 중 유효 0~100, 기존 두 레벨 홀드·철회 제외, 학교 동등 가중 평균으로 비교. 17개 지역 모두 유효 학교가 존재하며 중복 학교 없음. 개인 평가 또는 교육청 전체 대표 평가가 아니다. 순위와 집계일만 정적 자산에 저장하고 평균 및 개별학교 값/원자료는 공개하지 않는다.
지역 순위 공개는 사용자 명시 요청으로 Lv0/Lv1/Lv2 동일 적용한다. 기존 학교별 접근 권한은 변경하지 않는다.
## 갱신
향후 2026 승인 공개판 변경(신규 승인, 철회, 홀드, 학교 명부 변경) 시 기존 릴리스 생성 경로에서 이 순위 스냅샷도 동일한 공식 승인본에 대해 다시 계산하여 REGION_RANK_AS_OF 및 REGION_LEADERS의 순위만 선택 갱신한다. 아래 SQL은 읽기 전용 재현용이며 공개되지 않은 자료를 직접 반환하지 않는다. 자동 갱신 연결은 중앙 릴리스에서 별도 검증 필요; 현재 후보는 날짜가 명시된 스냅샷이다. 집계 조건 불일치/중복/누락 시 새 순위 발행 금지.
```sql
with eligible as (
 select s.sido_standard region,r.school_id,(r.display_values->>'percentile')::numeric p
 from public.beagu_edited_school_rows r join public.schools s using(school_id)
 where r.survey_year=2026 and r.source_tab='2026 최종 편집본' and r.release_status='APPROVED'
 and s.status='운영' and s.sido_standard in ('서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주')
 and jsonb_typeof(r.display_values->'percentile')='number'
 and not exists(select 1 from beagu_private.beagu_2026_civic_publication_hold h where h.school_id=r.school_id and h.active)
 and not exists(select 1 from (select distinct on(d.access_level) d.decision
 from beagu_private.beagu_2026_percentile_v13_decisions d where d.school_id=r.school_id
 and d.access_level in (1,2) order by d.access_level,d.decided_at desc,d.id desc) d where d.decision='REVOKE')
), region as (select region,count(*) n,count(distinct school_id) distinct_n,avg(p) mean
 from eligible where p between 0 and 100 group by region)
select region,rank() over(order by mean desc) as rank from region
where n=distinct_n order by rank,region;
```
재현 시 17개 행 및 전체 eligible 중복 없음 확인. 변경된 순위는 기존 출판 승인 경로로만 반영한다.
## 검증
기존 모의 DOM 테스트 두 파일에 17개 명단/순위, 교육지원청 불변, 두 검색 페이지의 동일한 JS/CSS, 해외·미선택 숨김, 기능 링크를 보존하는 검사를 추가. 새 정확 SHA의 공식 CI 결과는 별도 기록한다. 실제 390px 브라우저 확인 필요.
