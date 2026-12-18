-- v2.00.46 안내 팝업: 기존 공지 시스템에 'popup' 대상을 추가한다.
-- DO NOT APPLY without separate owner approval (see reconstruction README).
-- Additive only: existing notice rows, RLS and grants are untouched.
-- The popup row starts unpublished; the owner publishes/edits it from the
-- admin screen (owner + MFA re-checked by the edge function on every call).

alter table public.beagu_notice_audience_v1
  drop constraint if exists beagu_notice_audience_v1_audience_check;

alter table public.beagu_notice_audience_v1
  add constraint beagu_notice_audience_v1_audience_check
  check (audience in ('all','0','1','2','popup'));

insert into public.beagu_notice_audience_v1 (audience, body, published)
values (
  'popup',
  '다른 선생님께 배구지수를 알려주세요! 많은 선생님께서 오실수록 자료의 신뢰도가 올라갑니다.',
  false
)
on conflict (audience) do nothing;
