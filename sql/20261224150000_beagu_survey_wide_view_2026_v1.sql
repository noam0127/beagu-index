-- v2.01.60 설문 전면 개편 — DB 카탈로그 문구 동기화, 선택형 직접입력('그 밖의 요인') 허용,
-- 자체설문 가로형 내보내기 뷰(beagu_private.v_survey_answer_wide_2026_v1: 1행=1세션, Q01~Q51).
-- 작성 기준: 실웹 v2.01.59 (6ddeddc3) · 2026-12-24

-- 1) Q27 그리드 행 문구 윤문 (행 라벨이 응답 키이므로 JS 카탈로그·Edge와 함께 바꾼다)
update beagu_private.survey_question_catalog_v1
   set grid_rows = jsonb_set(grid_rows, '{1}', to_jsonb('주간학습안내를 관리자에게 결재받는다'::text))
 where survey_year = 2026 and question_id = 'Q27'
   and grid_rows ->> 1 = '주간학습안내에 관리자 결재를 받는다';

-- 2) 안내문 축약·자연스러운 문구로 정리 (JS 자체설문 카탈로그와 동일)
update beagu_private.survey_question_catalog_v1 q
   set description = v.description
  from (values
    ('Q01', $d$해당 활동이 없거나 판단하기 어려우면 ‘판단하기 어렵다’를 골라 주세요.$d$),
    ('Q02', $d$$d$),
    ('Q03', $d$$d$),
    ('Q04', $d$$d$),
    ('Q05', $d$$d$),
    ('Q06', $d$$d$),
    ('Q07', $d$배정 기준을 모르거나 적용 사례를 알 수 없으면 ‘판단하기 어렵다’를 골라 주세요.$d$),
    ('Q08', $d$$d$),
    ('Q09', $d$$d$),
    ('Q10', $d$대응 사례를 알 수 없으면 ‘판단하기 어렵다’를 골라 주세요.$d$),
    ('Q11', $d$대응 사례를 알 수 없으면 ‘판단하기 어렵다’를 골라 주세요.$d$),
    ('Q12', $d$새학년 준비일, 개인 업무, 수업·연수 참여는 빠집니다.$d$),
    ('Q13', $d$행사 보조, 의자 정리, 제설, 다과 준비, 친목회 역할 등 정식 업무분장 밖의 일입니다.$d$),
    ('Q14', $d$$d$),
    ('Q15', $d$사례마다 다르면 평소 학교의 방식을 기준으로 답해 주세요.$d$),
    ('Q16', $d$$d$),
    ('Q17', $d$$d$),
    ('Q18', $d$2026년 3월 1일 전에 학교가 출근하도록 정한 날입니다. 자율 출근은 빼고 반일 출근은 1일로 셉니다.$d$),
    ('Q19', $d$학교가 정한 통상적인 출근 시각입니다. 실제 도착 시각이나 통근 시간이 아닙니다.$d$),
    ('Q20', $d$학교가 정한 통상적인 퇴근 시각입니다. 실제 퇴근 시각이나 통근 시간이 아닙니다.$d$),
    ('Q21', $d$2026년 현재 학교에서 실제 근무한 기간을 기준으로 답해 주세요. 같은 날 여러 번 받아도 1일이고, 휴직 중 연락은 빠집니다.$d$),
    ('Q22', $d$2026학년도 현재 학교에서 직접 보거나 공식적으로 확인한 사실로 답해 주세요. 판단하기 어려우면 ‘판단하기 어렵다’를 골라 주세요.$d$),
    ('Q23', $d$시간표상 수업 시수입니다. 보결·방과후 수업은 빠집니다.$d$),
    ('Q24', $d$2026학년도에 근무한 달의 평균입니다. 내부결재·대외발송 기안을 포함하고, 단순 열람·결재·자료 입력·제출은 빠집니다.$d$),
    ('Q25', $d$학교가 정한 정기 평가 결과 안내 횟수입니다. 시험지 반환, 수시 상담·연락은 빠집니다.$d$),
    ('Q26', $d$본인이 맡지 않았어도 교사 중 누군가 실제로 맡으면 골라 주세요. 행정실·교육공무직·외부업체만 맡는 업무는 빠집니다. ‘없다’·‘모르겠다’는 다른 항목과 함께 고르지 마세요.$d$),
    ('Q27', $d$토요일 근무는 정기·비정기 모두 포함하고 자율 출근은 뺍니다. 주간학습안내를 쓰지 않으면 결재도 ‘없다’입니다.$d$),
    ('Q28', $d$학부모가 불만이나 문제를 제기했을 때 가장 먼저 대응하는 사람입니다.$d$),
    ('Q29', $d$하이톡은 하이클래스의 교사·학부모 1:1 채팅입니다. 학교 공식 지정과 교사들의 자발적 이용을 나눠서 답해 주세요. 다른 앱을 쓰면 첫 번째 보기를 고르세요.$d$),
    ('Q30', $d$학생 분리가 필요할 때 실제로 어떻게 대응했는지 답해 주세요.$d$),
    ('Q31', $d$2026학년도 현재 학교에서 직접 확인한 범위만 답해 주세요. 소문은 빼 주세요.$d$),
    ('Q32', $d$조직·운영 절차와 IB 등 공모·지정 사업의 현재 운영 여부입니다. 모르면 ‘잘 모르겠다’를 골라 주세요.$d$),
    ('Q33', $d$교사 개인의 지도만 있으면 ‘없다’이고, 대상 학생이 없어도 지원 체계가 있으면 ‘있다’입니다.$d$),
    ('Q34', $d$2026학년도에 실제로 했거나 일정이 확정된 교외 체험학습입니다. 수학여행·숙박 체험을 포함하고 연속 일정은 1회로 셉니다. 정기 교외 수업은 빠집니다.$d$),
    ('Q35', $d$2026학년도에 했거나 일정이 확정된 행사와 실제 운영 중인 단체·활동을 모두 골라 주세요. ‘없다’·‘모르겠다’는 다른 항목과 함께 고르지 마세요.$d$),
    ('Q36', $d$2026학년도에 했거나 일정이 확정된 행사와 실제 운영 중인 모임·단체를 모두 골라 주세요. 친목회 ‘운영’과 친목회 ‘행사’는 따로 봅니다. ‘없다’·‘모르겠다’는 다른 항목과 함께 고르지 마세요.$d$),
    ('Q37', $d$2026학년도에 학교에서 한 스포츠 모임·동아리·행사 중 아는 종목을 모두 골라 주세요. 1회성이어도 실제로 했으면 포함합니다. ‘운영하지 않는다’·‘잘 모르겠다’는 다른 종목과 함께 고르지 마세요.$d$),
    ('Q38', $d$휴게실 유무와 상관없이 실제로 잠시 쉴 수 있는 여건을 묻습니다.$d$),
    ('Q39', $d$자동차로 출근하지 않으면 ‘자동차로 출근하지 않는다’를 골라 주세요.$d$),
    ('Q40', $d$자유롭게 참여하는 공동 구매는 의무 부담에서 뺍니다. 예산 지원과 의무 부담이 함께 있으면 둘 다 ‘있다’입니다.$d$),
    ('Q41', $d$학교가 제공한 물품만 답해 주세요. 듀얼 모니터는 한 컴퓨터에 동시에 쓰는 두 화면이고, 수업용 TV·전자칠판은 빠집니다.$d$),
    ('Q42', $d$주로 근무하는 건물 기준입니다. ‘전용’은 해당 기능만을 위한 독립 공간입니다. 학부모 상담실에는 민원 상담 공간을 포함합니다.$d$),
    ('Q43', $d$주로 수업하는 교실 기준이고 개인 기기는 빠집니다. 비어 있으면 ‘모름’으로 처리합니다.$d$),
    ('Q44', $d$주로 근무하는 공간의 냉방·난방과 화장실 온수 중 실제로 쓸 수 있는 것을 모두 골라 주세요.$d$),
    ('Q45', $d$행마다 실제로 이용할 수 있는 위치를 모두 골라 주세요. 개인 소유 비품·휴대전화는 빠집니다. ‘이용 가능한 비품·통신시설 없음’과 ‘잘 모르겠다’는 같은 행의 다른 위치와 함께 고르지 마세요.$d$),
    ('Q46', $d$2027학년도 공식 안내나 확인된 계획만 답해 주세요. 단순 담당자 교체는 업무분장 개편에서 뺍니다.$d$),
    ('Q47', $d$학급 증설·감축은 학급 수 증감에 포함합니다.$d$),
    ('Q48', $d$IB 관심·후보·인증 단계 변화는 ‘계속 운영’에 포함합니다. ‘기타 사업’은 학교가 공식 지정·운영하는 별도 사업입니다.$d$),
    ('Q49', $d$두 문장은 따로 평가해 주세요. 두 번째 문장은 거주지·가족·통근·의무전보 같은 개인 사정을 빼고 답합니다.$d$),
    ('Q50', $d$좋고 나쁜 방향과 관계없이, 지금 학교를 평가하거나 계속 근무할지 정할 때 가장 크게 작용하는 하나를 골라 주세요.$d$),
    ('Q51', $d$5단계 현장의 목소리 주관식입니다. 비공개로 보관돼요. 30자 이상이면 +30개, 100자 이상 구체적 맥락이면 +70개, 250자 이상 사례·원인·조언이 담기면 최대 +120개. 건너뛰어도 됩니다.$d$)
  ) as v(question_id, description)
 where q.survey_year = 2026 and q.question_id = v.question_id;

-- 3) 선택형 보기의 자유 입력 허용 범위 확장: '기타' + '그 밖의 요인'(Q50)
create or replace function beagu_private.survey_validate_answer_v1(p_survey_year integer, p_question_id text, p_answer jsonb)
returns boolean
language plpgsql
stable security definer
set search_path to ''
as $function$
declare
  q beagu_private.survey_question_catalog_v1%rowtype;
  v text;
  r record;
begin
  if p_answer is null then return false; end if;
  select * into q from beagu_private.survey_question_catalog_v1
    where survey_year = p_survey_year and question_id = p_question_id;
  if not found then return false; end if;

  if q.kind = 'choice' then
    if jsonb_typeof(p_answer) = 'string' then
      v := p_answer #>> '{}';
      return exists (select 1 from jsonb_array_elements_text(q.options) o where o = v);
    end if;
    -- 기타 / 그 밖의 요인 보기 + 선택적 직접입력: {"value":"기타","text":"..."}
    if jsonb_typeof(p_answer) = 'object' then
      if (q.options ? '기타' or q.options ? '그 밖의 요인') and p_answer ? 'value'
         and jsonb_typeof(p_answer -> 'value') = 'string' then
        v := p_answer ->> 'value';
        if not exists (select 1 from jsonb_array_elements_text(q.options) o where o = v) then return false; end if;
        if p_answer ? 'text' then
          if v not in ('기타', '그 밖의 요인') then return false; end if;
          if jsonb_typeof(p_answer -> 'text') <> 'string' then return false; end if;
          if length(p_answer ->> 'text') > 300 then return false; end if;
        end if;
        return true;
      end if;
    end if;
    return false;

  elsif q.kind = 'multi' then
    if jsonb_typeof(p_answer) <> 'array' then return false; end if;
    if jsonb_array_length(p_answer) < 1 or jsonb_array_length(p_answer) > 40 then return false; end if;
    if exists (select 1 from jsonb_array_elements(p_answer) e where jsonb_typeof(e) <> 'string') then return false; end if;
    if (select count(distinct x) from jsonb_array_elements_text(p_answer) x) <> jsonb_array_length(p_answer) then return false; end if;
    if exists (
      select 1 from jsonb_array_elements_text(p_answer) x
      where not exists (select 1 from jsonb_array_elements_text(q.options) o where o = x)
    ) then return false; end if;
    return true;

  elsif q.kind = 'grid' then
    if jsonb_typeof(p_answer) <> 'object' then return false; end if;
    if jsonb_array_length(q.grid_rows) < 1 then return false; end if;
    -- 모든 행이 정확히 한 번씩 있어야 한다
    if (select count(*) from jsonb_object_keys(p_answer)) <> jsonb_array_length(q.grid_rows) then return false; end if;
    if exists (
      select 1 from jsonb_object_keys(p_answer) k
      where not exists (select 1 from jsonb_array_elements_text(q.grid_rows) r0 where r0 = k)
    ) then return false; end if;
    for r in select * from jsonb_each(p_answer) loop
      if q.grid_multiple then
        if jsonb_typeof(r.value) <> 'array' then return false; end if;
        if jsonb_array_length(r.value) < 1 or jsonb_array_length(r.value) > 20 then return false; end if;
        if exists (select 1 from jsonb_array_elements(r.value) e where jsonb_typeof(e) <> 'string') then return false; end if;
        if (select count(distinct x) from jsonb_array_elements_text(r.value) x) <> jsonb_array_length(r.value) then return false; end if;
        if exists (
          select 1 from jsonb_array_elements_text(r.value) x
          where not exists (select 1 from jsonb_array_elements_text(q.grid_columns) c where c = x)
        ) then return false; end if;
      else
        if jsonb_typeof(r.value) <> 'string' then return false; end if;
        if not exists (select 1 from jsonb_array_elements_text(q.grid_columns) c where c = r.value #>> '{}') then return false; end if;
      end if;
    end loop;
    return true;

  elsif q.kind = 'time' then
    if jsonb_typeof(p_answer) <> 'string' then return false; end if;
    return (p_answer #>> '{}') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$';

  elsif q.kind = 'text' then
    if jsonb_typeof(p_answer) <> 'string' then return false; end if;
    return length(p_answer #>> '{}') <= 2000;

  end if;
  return false;
end $function$;

-- 4) 응답 1건을 사람이 읽는 가로형 텍스트로 바꾸는 도우미
create or replace function beagu_private.survey_answer_text_v1(p_survey_year integer, p_question_id text, p_answer jsonb)
returns text
language plpgsql
immutable security definer
set search_path to ''
as $function$
declare
  q beagu_private.survey_question_catalog_v1%rowtype;
  v text;
  row_label text;
  item jsonb;
  parts text[] := '{}';
begin
  if p_answer is null or jsonb_typeof(p_answer) = 'null' then return null; end if;
  select * into q from beagu_private.survey_question_catalog_v1
    where survey_year = p_survey_year and question_id = p_question_id;
  if not found then return p_answer #>> '{}'; end if;

  if q.kind = 'choice' then
    if jsonb_typeof(p_answer) = 'string' then return p_answer #>> '{}'; end if;
    if jsonb_typeof(p_answer) = 'object' then
      v := p_answer ->> 'value';
      if coalesce(p_answer ->> 'text', '') <> '' then
        return coalesce(v, '') || ' — ' || (p_answer ->> 'text');
      end if;
      return v;
    end if;
    return p_answer::text;

  elsif q.kind = 'multi' then
    select array_to_string(array_agg(t.o order by t.ord), ', ') into v
      from jsonb_array_elements_text(q.options) with ordinality as t(o, ord)
     where t.o in (select jsonb_array_elements_text(p_answer));
    return coalesce(v, '');

  elsif q.kind = 'grid' then
    for item in select value from jsonb_array_elements(q.grid_rows) loop
      row_label := item #>> '{}';
      if not (p_answer ? row_label) then continue; end if;
      if jsonb_typeof(p_answer -> row_label) = 'array' then
        select array_to_string(array_agg(t.c order by t.ord), ', ') into v
          from jsonb_array_elements_text(q.grid_columns) with ordinality as t(c, ord)
         where t.c in (select jsonb_array_elements_text(p_answer -> row_label));
      else
        v := p_answer ->> row_label;
      end if;
      parts := array_append(parts, row_label || ': ' || coalesce(v, ''));
    end loop;
    return array_to_string(parts, ' | ');

  elsif q.kind = 'time' then
    return p_answer #>> '{}';

  elsif q.kind = 'text' then
    return p_answer #>> '{}';
  end if;
  return p_answer::text;
end $function$;

revoke all on function beagu_private.survey_answer_text_v1(integer, text, jsonb) from public;
revoke all on function beagu_private.survey_answer_text_v1(integer, text, jsonb) from anon, authenticated;
grant execute on function beagu_private.survey_answer_text_v1(integer, text, jsonb) to service_role;

-- 5) 가로형 내보내기 뷰: 1행 = 1세션(교사 1명 응답), Q01~Q51 컬럼
--    · choice: 고른 보기 문구(직접입력이 있으면 "보기 — 입력")
--    · multi: 카탈로그 보기 순서대로 ", "로 연결
--    · grid(단일): "행: 값 | 행: 값"
--    · grid(복수, Q45): "행: 값1, 값2 | ..."
--    · time: "HH:MM", text(Q51): 비공개 자유서술 원문
create or replace view beagu_private.v_survey_answer_wide_2026_v1 as
select
  s.session_id,
  s.survey_year,
  s.school_id,
  sch.school_name,
  sch.sido,
  sch.support_office,
  s.status,
  s.current_stage,
  s.highest_stage_completed,
  s.started_at,
  s.updated_at,
  s.stage1_completed_at,
  s.stage2_completed_at,
  s.stage3_completed_at,
  s.stage4_completed_at,
  s.stage5_completed_at,
  s.completed_at,
  coalesce(pt.total_points, 0) as total_points,
  coalesce(pt.level, 0) as level,
  beagu_private.survey_answer_text_v1(2026, 'Q01', a.answers -> 'Q01') as "Q01",
  beagu_private.survey_answer_text_v1(2026, 'Q02', a.answers -> 'Q02') as "Q02",
  beagu_private.survey_answer_text_v1(2026, 'Q03', a.answers -> 'Q03') as "Q03",
  beagu_private.survey_answer_text_v1(2026, 'Q04', a.answers -> 'Q04') as "Q04",
  beagu_private.survey_answer_text_v1(2026, 'Q05', a.answers -> 'Q05') as "Q05",
  beagu_private.survey_answer_text_v1(2026, 'Q06', a.answers -> 'Q06') as "Q06",
  beagu_private.survey_answer_text_v1(2026, 'Q07', a.answers -> 'Q07') as "Q07",
  beagu_private.survey_answer_text_v1(2026, 'Q08', a.answers -> 'Q08') as "Q08",
  beagu_private.survey_answer_text_v1(2026, 'Q09', a.answers -> 'Q09') as "Q09",
  beagu_private.survey_answer_text_v1(2026, 'Q10', a.answers -> 'Q10') as "Q10",
  beagu_private.survey_answer_text_v1(2026, 'Q11', a.answers -> 'Q11') as "Q11",
  beagu_private.survey_answer_text_v1(2026, 'Q12', a.answers -> 'Q12') as "Q12",
  beagu_private.survey_answer_text_v1(2026, 'Q13', a.answers -> 'Q13') as "Q13",
  beagu_private.survey_answer_text_v1(2026, 'Q14', a.answers -> 'Q14') as "Q14",
  beagu_private.survey_answer_text_v1(2026, 'Q15', a.answers -> 'Q15') as "Q15",
  beagu_private.survey_answer_text_v1(2026, 'Q16', a.answers -> 'Q16') as "Q16",
  beagu_private.survey_answer_text_v1(2026, 'Q17', a.answers -> 'Q17') as "Q17",
  beagu_private.survey_answer_text_v1(2026, 'Q18', a.answers -> 'Q18') as "Q18",
  beagu_private.survey_answer_text_v1(2026, 'Q19', a.answers -> 'Q19') as "Q19",
  beagu_private.survey_answer_text_v1(2026, 'Q20', a.answers -> 'Q20') as "Q20",
  beagu_private.survey_answer_text_v1(2026, 'Q21', a.answers -> 'Q21') as "Q21",
  beagu_private.survey_answer_text_v1(2026, 'Q22', a.answers -> 'Q22') as "Q22",
  beagu_private.survey_answer_text_v1(2026, 'Q23', a.answers -> 'Q23') as "Q23",
  beagu_private.survey_answer_text_v1(2026, 'Q24', a.answers -> 'Q24') as "Q24",
  beagu_private.survey_answer_text_v1(2026, 'Q25', a.answers -> 'Q25') as "Q25",
  beagu_private.survey_answer_text_v1(2026, 'Q26', a.answers -> 'Q26') as "Q26",
  beagu_private.survey_answer_text_v1(2026, 'Q27', a.answers -> 'Q27') as "Q27",
  beagu_private.survey_answer_text_v1(2026, 'Q28', a.answers -> 'Q28') as "Q28",
  beagu_private.survey_answer_text_v1(2026, 'Q29', a.answers -> 'Q29') as "Q29",
  beagu_private.survey_answer_text_v1(2026, 'Q30', a.answers -> 'Q30') as "Q30",
  beagu_private.survey_answer_text_v1(2026, 'Q31', a.answers -> 'Q31') as "Q31",
  beagu_private.survey_answer_text_v1(2026, 'Q32', a.answers -> 'Q32') as "Q32",
  beagu_private.survey_answer_text_v1(2026, 'Q33', a.answers -> 'Q33') as "Q33",
  beagu_private.survey_answer_text_v1(2026, 'Q34', a.answers -> 'Q34') as "Q34",
  beagu_private.survey_answer_text_v1(2026, 'Q35', a.answers -> 'Q35') as "Q35",
  beagu_private.survey_answer_text_v1(2026, 'Q36', a.answers -> 'Q36') as "Q36",
  beagu_private.survey_answer_text_v1(2026, 'Q37', a.answers -> 'Q37') as "Q37",
  beagu_private.survey_answer_text_v1(2026, 'Q38', a.answers -> 'Q38') as "Q38",
  beagu_private.survey_answer_text_v1(2026, 'Q39', a.answers -> 'Q39') as "Q39",
  beagu_private.survey_answer_text_v1(2026, 'Q40', a.answers -> 'Q40') as "Q40",
  beagu_private.survey_answer_text_v1(2026, 'Q41', a.answers -> 'Q41') as "Q41",
  beagu_private.survey_answer_text_v1(2026, 'Q42', a.answers -> 'Q42') as "Q42",
  beagu_private.survey_answer_text_v1(2026, 'Q43', a.answers -> 'Q43') as "Q43",
  beagu_private.survey_answer_text_v1(2026, 'Q44', a.answers -> 'Q44') as "Q44",
  beagu_private.survey_answer_text_v1(2026, 'Q45', a.answers -> 'Q45') as "Q45",
  beagu_private.survey_answer_text_v1(2026, 'Q46', a.answers -> 'Q46') as "Q46",
  beagu_private.survey_answer_text_v1(2026, 'Q47', a.answers -> 'Q47') as "Q47",
  beagu_private.survey_answer_text_v1(2026, 'Q48', a.answers -> 'Q48') as "Q48",
  beagu_private.survey_answer_text_v1(2026, 'Q49', a.answers -> 'Q49') as "Q49",
  beagu_private.survey_answer_text_v1(2026, 'Q50', a.answers -> 'Q50') as "Q50",
  beagu_private.survey_answer_text_v1(2026, 'Q51', a.answers -> 'Q51') as "Q51"
from beagu_private.survey_sessions_v1 s
left join public.schools sch on sch.school_id = s.school_id
left join beagu_private.v_point_totals_v1 pt on pt.member_id = s.member_id
left join (
  select session_id, jsonb_object_agg(question_id, answer) as answers
    from beagu_private.survey_stage_answers_v1
   where survey_year = 2026
   group by session_id
) a on a.session_id = s.session_id
where s.survey_year = 2026;

comment on view beagu_private.v_survey_answer_wide_2026_v1 is
  'v2.01.60 자체설문 가로형 내보내기(2026): 1행=1세션, Q01~Q51. Q51은 비공개 자유서술 원문. service_role/owner 전용.';

revoke all on beagu_private.v_survey_answer_wide_2026_v1 from public;
revoke all on beagu_private.v_survey_answer_wide_2026_v1 from anon, authenticated;
grant select on beagu_private.v_survey_answer_wide_2026_v1 to service_role;
