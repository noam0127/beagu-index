-- 20261226234000_beagu_region_compare_v1.sql
-- 작성 2026-12-26 (초안 · 운영 적용 전 검토용 · 이 파일은 아직 어떤 DB에도 적용되지 않았다)
--
-- 【목적】
--   beagu_official_compare · beagu_q_compare 는 현재 anon/authenticated SELECT 권한이 없다.
--   개별 학교 행(group_type='school')과 학교규모 구간(group_type='size_band')을 뺀
--   all / sido / office 행만, 2026 지역표(beagu_region_2026_*_v1)와 같은 region_key 규칙으로
--   정규화해 하나의 공개 뷰로 노출한다.
--   (2026 분야별지수·문항·보기 표는 이미 region_key + anon SELECT를 갖고 있어 이 뷰에 넣지 않는다.)
--
-- 【region_key 규칙】
--   national | <시·도 약칭> | <시·도 약칭>/<기준 교육지원청명>
--   예) national, 부산, 부산/부산광역시동래교육지원청, 경남/창원교육지원청
--   * 기준 교육지원청명: js/beagu-office-roster-v1.js (전국초중등학교위치표준데이터 2026-10-01, 176개)
--   * 별칭 병합: 창원교육지원청(마산센터) · 창원교육지원청(진해센터) → 경남/창원교육지원청
--       official: sum(avg_val*n_schools)/sum(n_schools), n_schools도 합산(교육지원청 단위 가중 평균)
--       question: 지역·문항별 분모 n_schools(그 문항의 학교 수)의 합으로 가중(라벨이 없는 묶음도 분모에 포함)
--   * 세종: office 키 '세종특별자치시교육청' → '세종/세종특별자치시교육청'
--       (값은 시·도 '세종' 행과 같다. 행은 office 단위로 따로 둔다.)
--   * 국내 17개 시·도 밖의 키는 제외: 교육부, 재외한국학교, 재외 국가명
--       (원천 group_key: 필리핀·중국·베트남·일본·대만·캄보디아·파라과이, sido '재외한국학교')
--
-- 【공개 안전성】
--   * school 행(개별 학교 ID = group_key) 없음, size_band 행 없음 → 학교 단위 식별 정보 없음.
--   * 비공개 문항 Q31·Q50·Q51 제외(2026 표 정책과 동일 ID 배제).
--   * 남는 값은 지역 집계(평균·비율)와 그 유효 학교 수 n_schools 뿐이다.
--   * low_sample = (n_schools < 5): 원천에 없는 계산 컬럼, 화면에서 소표본 표시용.
--
-- 【권한】
--   anon, authenticated: SELECT만. public/service_role 외 다른 role 부여 금지.
--   기저 뷰(beagu_official_compare·beagu_q_compare)에 anon 권한이 없으므로
--   security_invoker는 끈다(기본값). 뷰 소유자(postgres) 권한으로 기저 뷰를 읽는다.
--
-- 【적용 전 확인 메모(이 초안에 실행문으로 넣지 않음)】
--   * beagu_q2025_compare 는 anon·authenticated 에게 ALL 권한(arwdDxtm)이 이미 부여되어 있다
--     (information_schema.role_table_grants / pg_class.relacl 확인, 2026-12-26).
--     뷰는 RLS 대상이 아니므로 anon REST로 group_type='school' 행까지 읽을 수 있는 상태다.
--     공개 승인(OWNER_AUTHORIZED_CLOSED_CHOICE) 집계라 값 자체는 기존 공개 범위와 같을 수 있으나
--     권한 범위(쓰기 권한까지 ALL)는 점검이 필요하다.
--     → 별도 결정 후 `REVOKE ALL ON public.beagu_q2025_compare FROM anon, authenticated;`
--       + 필요 시 `GRANT SELECT ...` 또는 이 뷰처럼 별도 공개 뷰로 옮기는 것을 권한다.
--   * 실제 적용은 운영 DB 쓰기이므로 허용된 배포 절차에서 별도로 한다.
--
-- 【성능 메모】
--   * region_map을 VALUES 표로 만들어 group_type/group_key와 조인하면, 플래너가 beagu_q_compare의
--     필터 결과 행 수를 61로 과소 추정해 중첩 루프(스캔 반복)를 고르고 statement timeout에 걸린다.
--     그래서 매핑은 1행 배열 + array_position 스칼라 조회로 두고, q_compare 스캔은
--     MATERIALIZED CTE(qraw) 1회로 고정했다. 읽기 전용 테스트(2026-12-26) 전체 13초대.

begin;

create or replace view public.beagu_region_compare_summary_v1 as
with om as (
  select
    array[
      '강원특별자치도강릉교육지원청',
      '강원특별자치도고성교육지원청',
      '강원특별자치도동해교육지원청',
      '강원특별자치도삼척교육지원청',
      '강원특별자치도속초양양교육지원청',
      '강원특별자치도양구교육지원청',
      '강원특별자치도영월교육지원청',
      '강원특별자치도원주교육지원청',
      '강원특별자치도인제교육지원청',
      '강원특별자치도정선교육지원청',
      '강원특별자치도철원교육지원청',
      '강원특별자치도춘천교육지원청',
      '강원특별자치도태백교육지원청',
      '강원특별자치도평창교육지원청',
      '강원특별자치도홍천교육지원청',
      '강원특별자치도화천교육지원청',
      '강원특별자치도횡성교육지원청',
      '거제교육지원청',
      '거창교육지원청',
      '경기도가평교육지원청',
      '경기도고양교육지원청',
      '경기도광명교육지원청',
      '경기도광주하남교육지원청',
      '경기도구리남양주교육지원청',
      '경기도군포의왕교육지원청',
      '경기도김포교육지원청',
      '경기도동두천양주교육지원청',
      '경기도부천교육지원청',
      '경기도성남교육지원청',
      '경기도수원교육지원청',
      '경기도시흥교육지원청',
      '경기도안산교육지원청',
      '경기도안성교육지원청',
      '경기도안양과천교육지원청',
      '경기도양평교육지원청',
      '경기도여주교육지원청',
      '경기도연천교육지원청',
      '경기도용인교육지원청',
      '경기도의정부교육지원청',
      '경기도이천교육지원청',
      '경기도파주교육지원청',
      '경기도평택교육지원청',
      '경기도포천교육지원청',
      '경기도화성오산교육지원청',
      '경상남도거제교육지원청',
      '경상남도거창교육지원청',
      '경상남도고성교육지원청',
      '경상남도김해교육지원청',
      '경상남도남해교육지원청',
      '경상남도밀양교육지원청',
      '경상남도사천교육지원청',
      '경상남도산청교육지원청',
      '경상남도양산교육지원청',
      '경상남도의령교육지원청',
      '경상남도진주교육지원청',
      '경상남도창녕교육지원청',
      '경상남도창원교육지원청',
      '경상남도통영교육지원청',
      '경상남도하동교육지원청',
      '경상남도함안교육지원청',
      '경상남도함양교육지원청',
      '경상남도합천교육지원청',
      '경상북도경산교육지원청',
      '경상북도경주교육지원청',
      '경상북도고령교육지원청',
      '경상북도구미교육지원청',
      '경상북도김천교육지원청',
      '경상북도문경교육지원청',
      '경상북도봉화교육지원청',
      '경상북도상주교육지원청',
      '경상북도성주교육지원청',
      '경상북도안동교육지원청',
      '경상북도영덕교육지원청',
      '경상북도영양교육지원청',
      '경상북도영주교육지원청',
      '경상북도영천교육지원청',
      '경상북도예천교육지원청',
      '경상북도울릉교육지원청',
      '경상북도울진교육지원청',
      '경상북도의성교육지원청',
      '경상북도청도교육지원청',
      '경상북도청송교육지원청',
      '경상북도칠곡교육지원청',
      '경상북도포항교육지원청',
      '고성교육지원청',
      '김해교육지원청',
      '남해교육지원청',
      '대구광역시군위교육지원청',
      '대구광역시남부교육지원청',
      '대구광역시달성교육지원청',
      '대구광역시동부교육지원청',
      '대구광역시서부교육지원청',
      '대전광역시동부교육지원청',
      '대전광역시서부교육지원청',
      '밀양교육지원청',
      '부산광역시남부교육지원청',
      '부산광역시동래교육지원청',
      '부산광역시북부교육지원청',
      '부산광역시서부교육지원청',
      '부산광역시해운대교육지원청',
      '사천교육지원청',
      '산청교육지원청',
      '서귀포시교육지원청',
      '서울특별시강남서초교육지원청',
      '서울특별시강동송파교육지원청',
      '서울특별시강서양천교육지원청',
      '서울특별시남부교육지원청',
      '서울특별시동부교육지원청',
      '서울특별시동작관악교육지원청',
      '서울특별시북부교육지원청',
      '서울특별시서부교육지원청',
      '서울특별시성동광진교육지원청',
      '서울특별시성북강북교육지원청',
      '서울특별시중부교육지원청',
      '세종특별자치시교육청',
      '양산교육지원청',
      '울산광역시강남교육지원청',
      '울산광역시강북교육지원청',
      '의령교육지원청',
      '인천광역시강화교육지원청',
      '인천광역시남부교육지원청',
      '인천광역시동부교육지원청',
      '인천광역시북부교육지원청',
      '인천광역시서부교육지원청',
      '전남광주통합특별시강진교육지원청',
      '전남광주통합특별시고흥교육지원청',
      '전남광주통합특별시곡성교육지원청',
      '전남광주통합특별시광양교육지원청',
      '전남광주통합특별시광주동부교육지원청',
      '전남광주통합특별시광주서부교육지원청',
      '전남광주통합특별시구례교육지원청',
      '전남광주통합특별시나주교육지원청',
      '전남광주통합특별시담양교육지원청',
      '전남광주통합특별시동부교육지원청',
      '전남광주통합특별시목포교육지원청',
      '전남광주통합특별시무안교육지원청',
      '전남광주통합특별시보성교육지원청',
      '전남광주통합특별시서부교육지원청',
      '전남광주통합특별시순천교육지원청',
      '전남광주통합특별시신안교육지원청',
      '전남광주통합특별시여수교육지원청',
      '전남광주통합특별시영광교육지원청',
      '전남광주통합특별시영암교육지원청',
      '전남광주통합특별시완도교육지원청',
      '전남광주통합특별시장성교육지원청',
      '전남광주통합특별시장흥교육지원청',
      '전남광주통합특별시진도교육지원청',
      '전남광주통합특별시함평교육지원청',
      '전남광주통합특별시해남교육지원청',
      '전남광주통합특별시화순교육지원청',
      '전북특별자치도고창교육지원청',
      '전북특별자치도군산교육지원청',
      '전북특별자치도김제교육지원청',
      '전북특별자치도남원교육지원청',
      '전북특별자치도무주교육지원청',
      '전북특별자치도부안교육지원청',
      '전북특별자치도순창교육지원청',
      '전북특별자치도완주교육지원청',
      '전북특별자치도익산교육지원청',
      '전북특별자치도임실교육지원청',
      '전북특별자치도장수교육지원청',
      '전북특별자치도전주교육지원청',
      '전북특별자치도정읍교육지원청',
      '전북특별자치도진안교육지원청',
      '제주시교육지원청',
      '제주특별자치도서귀포시교육지원청',
      '제주특별자치도제주시교육지원청',
      '진주교육지원청',
      '창녕교육지원청',
      '창원교육지원청',
      '창원교육지원청(마산센터)',
      '창원교육지원청(진해센터)',
      '충청남도공주교육지원청',
      '충청남도금산교육지원청',
      '충청남도논산계룡교육지원청',
      '충청남도당진교육지원청',
      '충청남도보령교육지원청',
      '충청남도부여교육지원청',
      '충청남도서산교육지원청',
      '충청남도서천교육지원청',
      '충청남도아산교육지원청',
      '충청남도예산교육지원청',
      '충청남도천안교육지원청',
      '충청남도청양교육지원청',
      '충청남도태안교육지원청',
      '충청남도홍성교육지원청',
      '충청북도괴산증평교육지원청',
      '충청북도단양교육지원청',
      '충청북도보은교육지원청',
      '충청북도영동교육지원청',
      '충청북도옥천교육지원청',
      '충청북도음성교육지원청',
      '충청북도제천교육지원청',
      '충청북도진천교육지원청',
      '충청북도청주교육지원청',
      '충청북도충주교육지원청',
      '통영교육지원청',
      '하동교육지원청',
      '함안교육지원청',
      '함양교육지원청',
      '합천교육지원청'
    ]::text[] as office_names,
    array[
      '강원/강원특별자치도강릉교육지원청',
      '강원/강원특별자치도고성교육지원청',
      '강원/강원특별자치도동해교육지원청',
      '강원/강원특별자치도삼척교육지원청',
      '강원/강원특별자치도속초양양교육지원청',
      '강원/강원특별자치도양구교육지원청',
      '강원/강원특별자치도영월교육지원청',
      '강원/강원특별자치도원주교육지원청',
      '강원/강원특별자치도인제교육지원청',
      '강원/강원특별자치도정선교육지원청',
      '강원/강원특별자치도철원교육지원청',
      '강원/강원특별자치도춘천교육지원청',
      '강원/강원특별자치도태백교육지원청',
      '강원/강원특별자치도평창교육지원청',
      '강원/강원특별자치도홍천교육지원청',
      '강원/강원특별자치도화천교육지원청',
      '강원/강원특별자치도횡성교육지원청',
      '경남/거제교육지원청',
      '경남/거창교육지원청',
      '경기/경기도가평교육지원청',
      '경기/경기도고양교육지원청',
      '경기/경기도광명교육지원청',
      '경기/경기도광주하남교육지원청',
      '경기/경기도구리남양주교육지원청',
      '경기/경기도군포의왕교육지원청',
      '경기/경기도김포교육지원청',
      '경기/경기도동두천양주교육지원청',
      '경기/경기도부천교육지원청',
      '경기/경기도성남교육지원청',
      '경기/경기도수원교육지원청',
      '경기/경기도시흥교육지원청',
      '경기/경기도안산교육지원청',
      '경기/경기도안성교육지원청',
      '경기/경기도안양과천교육지원청',
      '경기/경기도양평교육지원청',
      '경기/경기도여주교육지원청',
      '경기/경기도연천교육지원청',
      '경기/경기도용인교육지원청',
      '경기/경기도의정부교육지원청',
      '경기/경기도이천교육지원청',
      '경기/경기도파주교육지원청',
      '경기/경기도평택교육지원청',
      '경기/경기도포천교육지원청',
      '경기/경기도화성오산교육지원청',
      '경남/거제교육지원청',
      '경남/거창교육지원청',
      '경남/고성교육지원청',
      '경남/김해교육지원청',
      '경남/남해교육지원청',
      '경남/밀양교육지원청',
      '경남/사천교육지원청',
      '경남/산청교육지원청',
      '경남/양산교육지원청',
      '경남/의령교육지원청',
      '경남/진주교육지원청',
      '경남/창녕교육지원청',
      '경남/창원교육지원청',
      '경남/통영교육지원청',
      '경남/하동교육지원청',
      '경남/함안교육지원청',
      '경남/함양교육지원청',
      '경남/합천교육지원청',
      '경북/경상북도경산교육지원청',
      '경북/경상북도경주교육지원청',
      '경북/경상북도고령교육지원청',
      '경북/경상북도구미교육지원청',
      '경북/경상북도김천교육지원청',
      '경북/경상북도문경교육지원청',
      '경북/경상북도봉화교육지원청',
      '경북/경상북도상주교육지원청',
      '경북/경상북도성주교육지원청',
      '경북/경상북도안동교육지원청',
      '경북/경상북도영덕교육지원청',
      '경북/경상북도영양교육지원청',
      '경북/경상북도영주교육지원청',
      '경북/경상북도영천교육지원청',
      '경북/경상북도예천교육지원청',
      '경북/경상북도울릉교육지원청',
      '경북/경상북도울진교육지원청',
      '경북/경상북도의성교육지원청',
      '경북/경상북도청도교육지원청',
      '경북/경상북도청송교육지원청',
      '경북/경상북도칠곡교육지원청',
      '경북/경상북도포항교육지원청',
      '경남/고성교육지원청',
      '경남/김해교육지원청',
      '경남/남해교육지원청',
      '대구/대구광역시군위교육지원청',
      '대구/대구광역시남부교육지원청',
      '대구/대구광역시달성교육지원청',
      '대구/대구광역시동부교육지원청',
      '대구/대구광역시서부교육지원청',
      '대전/대전광역시동부교육지원청',
      '대전/대전광역시서부교육지원청',
      '경남/밀양교육지원청',
      '부산/부산광역시남부교육지원청',
      '부산/부산광역시동래교육지원청',
      '부산/부산광역시북부교육지원청',
      '부산/부산광역시서부교육지원청',
      '부산/부산광역시해운대교육지원청',
      '경남/사천교육지원청',
      '경남/산청교육지원청',
      '제주/서귀포시교육지원청',
      '서울/서울특별시강남서초교육지원청',
      '서울/서울특별시강동송파교육지원청',
      '서울/서울특별시강서양천교육지원청',
      '서울/서울특별시남부교육지원청',
      '서울/서울특별시동부교육지원청',
      '서울/서울특별시동작관악교육지원청',
      '서울/서울특별시북부교육지원청',
      '서울/서울특별시서부교육지원청',
      '서울/서울특별시성동광진교육지원청',
      '서울/서울특별시성북강북교육지원청',
      '서울/서울특별시중부교육지원청',
      '세종/세종특별자치시교육청',
      '경남/양산교육지원청',
      '울산/울산광역시강남교육지원청',
      '울산/울산광역시강북교육지원청',
      '경남/의령교육지원청',
      '인천/인천광역시강화교육지원청',
      '인천/인천광역시남부교육지원청',
      '인천/인천광역시동부교육지원청',
      '인천/인천광역시북부교육지원청',
      '인천/인천광역시서부교육지원청',
      '전남/전남광주통합특별시강진교육지원청',
      '전남/전남광주통합특별시고흥교육지원청',
      '전남/전남광주통합특별시곡성교육지원청',
      '전남/전남광주통합특별시광양교육지원청',
      '광주/전남광주통합특별시광주동부교육지원청',
      '광주/전남광주통합특별시광주서부교육지원청',
      '전남/전남광주통합특별시구례교육지원청',
      '전남/전남광주통합특별시나주교육지원청',
      '전남/전남광주통합특별시담양교육지원청',
      '광주/전남광주통합특별시광주동부교육지원청',
      '전남/전남광주통합특별시목포교육지원청',
      '전남/전남광주통합특별시무안교육지원청',
      '전남/전남광주통합특별시보성교육지원청',
      '광주/전남광주통합특별시광주서부교육지원청',
      '전남/전남광주통합특별시순천교육지원청',
      '전남/전남광주통합특별시신안교육지원청',
      '전남/전남광주통합특별시여수교육지원청',
      '전남/전남광주통합특별시영광교육지원청',
      '전남/전남광주통합특별시영암교육지원청',
      '전남/전남광주통합특별시완도교육지원청',
      '전남/전남광주통합특별시장성교육지원청',
      '전남/전남광주통합특별시장흥교육지원청',
      '전남/전남광주통합특별시진도교육지원청',
      '전남/전남광주통합특별시함평교육지원청',
      '전남/전남광주통합특별시해남교육지원청',
      '전남/전남광주통합특별시화순교육지원청',
      '전북/전북특별자치도고창교육지원청',
      '전북/전북특별자치도군산교육지원청',
      '전북/전북특별자치도김제교육지원청',
      '전북/전북특별자치도남원교육지원청',
      '전북/전북특별자치도무주교육지원청',
      '전북/전북특별자치도부안교육지원청',
      '전북/전북특별자치도순창교육지원청',
      '전북/전북특별자치도완주교육지원청',
      '전북/전북특별자치도익산교육지원청',
      '전북/전북특별자치도임실교육지원청',
      '전북/전북특별자치도장수교육지원청',
      '전북/전북특별자치도전주교육지원청',
      '전북/전북특별자치도정읍교육지원청',
      '전북/전북특별자치도진안교육지원청',
      '제주/제주시교육지원청',
      '제주/서귀포시교육지원청',
      '제주/제주시교육지원청',
      '경남/진주교육지원청',
      '경남/창녕교육지원청',
      '경남/창원교육지원청',
      '경남/창원교육지원청',
      '경남/창원교육지원청',
      '충남/충청남도공주교육지원청',
      '충남/충청남도금산교육지원청',
      '충남/충청남도논산계룡교육지원청',
      '충남/충청남도당진교육지원청',
      '충남/충청남도보령교육지원청',
      '충남/충청남도부여교육지원청',
      '충남/충청남도서산교육지원청',
      '충남/충청남도서천교육지원청',
      '충남/충청남도아산교육지원청',
      '충남/충청남도예산교육지원청',
      '충남/충청남도천안교육지원청',
      '충남/충청남도청양교육지원청',
      '충남/충청남도태안교육지원청',
      '충남/충청남도홍성교육지원청',
      '충북/충청북도괴산증평교육지원청',
      '충북/충청북도단양교육지원청',
      '충북/충청북도보은교육지원청',
      '충북/충청북도영동교육지원청',
      '충북/충청북도옥천교육지원청',
      '충북/충청북도음성교육지원청',
      '충북/충청북도제천교육지원청',
      '충북/충청북도진천교육지원청',
      '충북/충청북도청주교육지원청',
      '충북/충청북도충주교육지원청',
      '경남/통영교육지원청',
      '경남/하동교육지원청',
      '경남/함안교육지원청',
      '경남/함양교육지원청',
      '경남/합천교육지원청'
    ]::text[] as office_region_keys,
    array[
      '서울',
      '부산',
      '대구',
      '인천',
      '광주',
      '대전',
      '울산',
      '세종',
      '경기',
      '강원',
      '충북',
      '충남',
      '전북',
      '전남',
      '경북',
      '경남',
      '제주'
    ]::text[] as sido_names
),
qraw as materialized (
  -- beagu_q_compare(all/sido/office, 2023~2025)를 한 번만 읽고 region_key를 붙인다.
  select m.survey_year,
         m.question_id,
         m.label,
         m.avg_pct,
         m.n_schools,
         m.group_type,
         m.group_key,
         case
           when m.group_type = 'all' and m.group_key = '전국' then 'national'
           when m.group_type = 'sido' and m.group_key = any (om.sido_names) then m.group_key
           when m.group_type = 'office' then om.office_region_keys[array_position(om.office_names, m.group_key)]
           else null
         end as region_key
  from public.beagu_q_compare m
  cross join om
  where m.group_type in ('all', 'sido', 'office')
    and m.survey_year in (2023, 2024, 2025)
    and m.question_id not in ('Q31', 'Q50', 'Q51')
),
qraw_mapped as materialized (
  select *
  from qraw
  where region_key is not null
),
qlvl1 as materialized (
  -- (연도, 문항, 지역, 보기, 원천 묶음) 단위: 분자(avg_pct*n_schools 합)와 묶음 분모 n_g
  select survey_year,
         question_id,
         region_key,
         label,
         group_type,
         group_key,
         sum(avg_pct * n_schools) as numer,
         max(n_schools) as n_g
  from qraw_mapped
  group by survey_year, question_id, region_key, label, group_type, group_key
),
qlvl2 as (
  -- (연도, 문항, 지역, 보기) 단위 분자 합(별칭 묶음 병합)
  select survey_year,
         question_id,
         region_key,
         label,
         sum(numer) as numer
  from qlvl1
  group by survey_year, question_id, region_key, label
),
qden as (
  -- (연도, 문항, 지역) 분모 = 묶음별 n_schools 합(창원 3개 센터 등 별칭 병합 시 합산)
  select survey_year,
         question_id,
         region_key,
         sum(n_g)::integer as n_schools
  from (
    select distinct survey_year, question_id, region_key, group_type, group_key, n_g
    from qlvl1
  ) d
  group by survey_year, question_id, region_key
),
question_rows as (
  select 'question'::text as source,
         l.survey_year::integer as survey_year,
         l.question_id as metric_key,
         l.label as option_label,
         l.region_key,
         case when l.region_key = 'national' then 'national'
              when position('/' in l.region_key) > 0 then 'office'
              else 'sido' end as scope,
         case when l.region_key = 'national' then ''
              when position('/' in l.region_key) > 0 then split_part(l.region_key, '/', 1)
              else l.region_key end as sido,
         case when position('/' in l.region_key) > 0 then split_part(l.region_key, '/', 2)
              else '' end as office,
         dn.n_schools,
         round(l.numer / nullif(dn.n_schools, 0), 1) as value
  from qlvl2 l
  join qden dn
    on dn.survey_year = l.survey_year and dn.question_id = l.question_id and dn.region_key = l.region_key
),
official_rows as (
  select 'official'::text as source,
         null::integer as survey_year,
         m.fact_key as metric_key,
         null::text as option_label,
         rk.region_key,
         case when rk.region_key = 'national' then 'national'
              when position('/' in rk.region_key) > 0 then 'office'
              else 'sido' end as scope,
         case when rk.region_key = 'national' then ''
              when position('/' in rk.region_key) > 0 then split_part(rk.region_key, '/', 1)
              else rk.region_key end as sido,
         case when position('/' in rk.region_key) > 0 then split_part(rk.region_key, '/', 2)
              else '' end as office,
         sum(m.n_schools)::integer as n_schools,
         round(sum(m.avg_val * m.n_schools) / nullif(sum(m.n_schools), 0), 1) as value
  from public.beagu_official_compare m
  cross join om
  cross join lateral (
    select case
      when m.group_type = 'all' and m.group_key = '전국' then 'national'
      when m.group_type = 'sido' and m.group_key = any (om.sido_names) then m.group_key
      when m.group_type = 'office' then om.office_region_keys[array_position(om.office_names, m.group_key)]
      else null
    end as region_key
  ) rk
  where m.group_type in ('all', 'sido', 'office')
    and rk.region_key is not null
  group by rk.region_key, m.fact_key
)
select source,
       survey_year,
       metric_key,
       option_label,
       region_key,
       scope,
       sido,
       office,
       n_schools,
       value,
       (n_schools < 5) as low_sample
from official_rows
union all
select source,
       survey_year,
       metric_key,
       option_label,
       region_key,
       scope,
       sido,
       office,
       n_schools,
       value,
       (n_schools < 5) as low_sample
from question_rows;

comment on view public.beagu_region_compare_summary_v1 is
  '지역 비교 공개 요약 뷰(v1): beagu_official_compare·beagu_q_compare의 all/sido/office 행만 region_key(national|시도|시도/교육지원청)로 정규화. 학교 행·규모구간 행·비공개 문항(Q31,Q50,Q51) 제외. official=fact_key별 지역 평균(avg_val), question=2023~2025 문항 보기별 학교 평균 비율(avg_pct). low_sample=n_schools<5.';

revoke all on public.beagu_region_compare_summary_v1 from public;
revoke all on public.beagu_region_compare_summary_v1 from anon, authenticated;
grant select on public.beagu_region_compare_summary_v1 to anon, authenticated;
grant all on public.beagu_region_compare_summary_v1 to service_role;

commit;

-- 적용 후 점검(읽기 전용):
--   select source, scope, count(*) rows, count(distinct region_key) regions from public.beagu_region_compare_summary_v1 group by 1,2 order by 1,2;
--   select count(*) from public.beagu_region_compare_summary_v1 where metric_key in ('Q31','Q50','Q51');  -- 0
--   select count(*) from public.beagu_region_compare_summary_v1 where source='official' and scope='office' and region_key = '경남/창원교육지원청';  -- 18 (3개 센터 병합)
--   select has_table_privilege('anon','public.beagu_region_compare_summary_v1','select'), has_table_privilege('anon','public.beagu_region_compare_summary_v1','insert');  -- t, f
