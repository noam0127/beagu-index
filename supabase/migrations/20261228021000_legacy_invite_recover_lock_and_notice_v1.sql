-- v2.02.31d — 긴급(2026-12-28) ② `beagu_legacy_invite_recover_v1` AND 잠금 + 공지사항(all) 2번 항목 개정.
--
-- 1) 옛 회원번호 복구 기준 강화(AND):
--    전에는 옛 초대링크만(또는 같은 기기 visitor_id 만) 있어도 기존 회원번호·유효 추천수가 복구됐다.
--    이제 `p_visitor_id IS NOT NULL` AND `v_ref IS NOT NULL` 이고, v_ref 로 찾은
--    beagu_private.challenge_referral_profiles.visitor_id = p_visitor_id 일 때만 복구한다.
--    · 둘 중 하나라도 없으면 `{"ok":false,"error":"REF_REQUIRED"}`,
--    · 링크로 찾은 프로필이 없거나 visitor_id 가 다르면 `{"ok":false,"error":"REF_NOT_FOUND"}`.
--    · 반환 mode 는 항상 'device_link' (기기 기록 + 옛 초대링크 모두 일치).
--    · 그 외(회원번호 발급·계정 등급 올리기만·30일 세션·유효 추천수 반환·멱등)는 그대로.
--
-- 2) 공지사항(public.beagu_notice_audience_v1 audience='all') 2번 항목을 새 기준으로 바꾸고 revision + 1.
--    (이미 바뀐 본문이면 다시 올리지 않는다 — 멱등)
--
-- 되돌리기: work/v202228/legacy_recover_before_20261228.sql 재적용,
--          notice 는 old 문장 복원 + revision - 1.
begin;

-- 2) 옛 초대링크 회원 복구 잠금(AND): 같은 기기 기록(visitor UUID) + 옛 초대링크가 둘 다 있고
--    링크로 찾은 초대 프로필의 visitor_id 가 기기 기록과 같을 때만 복구한다.
create or replace function public.beagu_legacy_invite_recover_v1(p_ref text default null::text, p_visitor_id uuid default null::uuid, p_token_hash text default null::text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_ref text := nullif(btrim(coalesce(p_ref, '')), '');
  v_visitor uuid := p_visitor_id;
  v_profile beagu_private.challenge_referral_profiles%rowtype;
  v_member uuid;
  v_code text;
  v_account integer;
  v_disabled boolean;
  v_level smallint;
  v_expiry timestamptz;
  v_existing beagu_private.member_login_sessions_v2%rowtype;
  v_mode text := 'device_link';
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;

  -- 0) 2026-12-28 잠금: 기기 기록(p_visitor_id UUID)과 옛 초대링크(v_ref)가 둘 다 있어야 한다.
  if p_visitor_id is null or v_ref is null then
    return jsonb_build_object('ok', false, 'error', 'REF_REQUIRED');
  end if;
  -- 1) 옛 초대링크 해석(8자리 short_code · 64hex 추천 토큰 · visitor UUID) → 초대 프로필.
  if v_ref ~ '^[A-Za-z0-9_-]{8}$' then
    select * into v_profile from beagu_private.challenge_referral_profiles
      where campaign = '2026' and short_code = v_ref limit 1;
  elsif v_ref ~* '^[a-f0-9]{64}$' then
    select * into v_profile from beagu_private.challenge_referral_profiles
      where campaign = '2026' and referral_token_sha256 = lower(v_ref) limit 1;
  elsif v_ref ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into v_profile from beagu_private.challenge_referral_profiles
      where campaign = '2026' and visitor_id = lower(v_ref)::uuid limit 1;
  end if;
  -- 링크로 찾은 프로필이 없거나, 그 프로필의 visitor_id 가 이 기기의 visitor_id 와 다르면 복구하지 않는다.
  if v_profile.campaign is null or v_profile.visitor_id is distinct from p_visitor_id then
    return jsonb_build_object('ok', false, 'error', 'REF_NOT_FOUND');
  end if;
  v_visitor := v_profile.visitor_id;

  -- 2) 옛 visitor_id → 회원(개인참여코드 시절 계정)
  select li.member_id into v_member
    from beagu_private.member_legacy_identities_v2 li
   where li.campaign = '2026' and li.visitor_id = v_visitor;
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'REF_NOT_FOUND');
  end if;

  if not public.beagu_consume_login_budget() then
    return jsonb_build_object('ok', false, 'error', 'RATE_LIMITED');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_token_hash, 2604));

  -- 같은 토큰 재전송은 기존 세션을 그대로 돌려준다(멱등).
  select * into v_existing from beagu_private.member_login_sessions_v2 where token_hash = p_token_hash;
  if found then
    if v_existing.member_id <> v_member or v_existing.expires_at <= now() then
      return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
    end if;
    select participation_code, account_level, disabled into v_code, v_account, v_disabled
      from beagu_private.member_short_codes_v2 where member_id = v_member;
    return jsonb_build_object('ok', true, 'memberId', v_member, 'member_number', v_code,
      'level', beagu_private.point_level_for_member_v1(v_member), 'accountLevel', v_account,
      'authKind', 'personal', 'expires_at', v_existing.expires_at, 'mode', v_mode,
      'exp_points', beagu_private.point_exp_v1(v_member), 'total_points', beagu_private.point_total_v1(v_member));
  end if;
  -- 이미 다른 자격으로 쓰인 토큰 해시는 재사용하지 않는다.
  if exists (select 1 from beagu_private.members_v1 where credential_hash = p_token_hash and member_id <> v_member)
     or exists (select 1 from public.beagu_level_sessions where token_sha256 = p_token_hash) then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;
  if exists (select 1 from beagu_private.members_v1 where credential_hash = p_token_hash and member_id = v_member) then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;

  -- 3) 레거시 회원이면 같은 member_id로 members_v1 행을 보장한 뒤 새 10자리 회원번호를 만든다.
  insert into beagu_private.members_v1(member_id, participation_code, credential_hash)
  values (v_member, 'M0-' || upper(encode(extensions.gen_random_bytes(16), 'hex')),
          encode(extensions.gen_random_bytes(32), 'hex'))
  on conflict (member_id) do nothing;

  v_code := beagu_private.member_short_code_v2(v_member);
  v_level := beagu_private.point_level_for_member_v1(v_member);

  select account_level, disabled into v_account, v_disabled
    from beagu_private.member_short_codes_v2 where member_id = v_member;
  if v_disabled is true or v_account = 3 then
    return jsonb_build_object('ok', false, 'error', 'MEMBER_DISABLED');
  end if;
  -- 계정 등급은 레벨에 맞춰 올리기만 한다(내리지 않는다).
  if v_level >= 2 and v_account < 2 then
    update beagu_private.member_short_codes_v2 set account_level = 2 where member_id = v_member and not disabled;
    v_account := 2;
  elsif v_level >= 1 and v_account < 1 then
    update beagu_private.member_short_codes_v2 set account_level = 1 where member_id = v_member and not disabled;
    v_account := 1;
  end if;

  v_expiry := now() + interval '30 days';
  insert into beagu_private.member_login_sessions_v2(token_hash, member_id, account_level, expires_at)
  values (p_token_hash, v_member, v_account, v_expiry);

  return jsonb_build_object('ok', true, 'memberId', v_member, 'member_number', v_code,
    'level', v_level, 'accountLevel', v_account, 'authKind', 'personal',
    'expires_at', v_expiry, 'mode', v_mode,
    'exp_points', beagu_private.point_exp_v1(v_member),
    'total_points', beagu_private.point_total_v1(v_member),
    'valid_referrals', (select coalesce(max(valid_referrals), 0) from beagu_private.challenge_referral_profiles
                          where campaign = '2026' and visitor_id = v_visitor));
end $function$;
revoke all on function public.beagu_legacy_invite_recover_v1(text,uuid,text) from public,anon,authenticated;
grant execute on function public.beagu_legacy_invite_recover_v1(text,uuid,text) to service_role;

-- 공지사항(all) 2번 항목: 같은 기기 기록 + 옛 초대링크 모두 일치 시 복구, 기기 변경/기록 삭제 시 학교·설문 시기로 새 발급 안내.
update public.beagu_notice_audience_v1
   set body = replace(body, '2. 예전에 동료에게 보냈던 초대링크로 회원번호를 되찾을 수 있습니다. 볼리 채팅창(또는 우측 하단 비서 볼리)에 그 초대링크 주소를 그대로 붙여 넣어 보내시거나, 「회원번호가 기억나지 않아요」라고 물은 뒤 「🔗 옛 초대링크로 찾기」를 고르시면 자동으로 로그인되고 회원번호와 보유 배구공·경험치를 안내해 드립니다.  ', '2. 예전 회원번호는 같은 기기에 남아 있는 참여 기록과 그때 동료에게 보냈던 옛 초대링크가 모두 일치할 때만 되찾을 수 있습니다. 볼리 채팅창(또는 우측 하단 비서 볼리)에서 「🔗 옛 초대링크로 찾기」를 골라 옛 초대링크 주소(또는 8자리 코드)를 입력하시면 자동으로 로그인되고 기존 회원번호와 추천 실적, 보유 배구공·경험치를 안내해 드립니다. 다른 기기로 바꾸셨거나 브라우저 기록을 지워 기기 기록이 남아 있지 않으면 예전 회원번호는 되찾을 수 없고, 설문에 참여한 학교와 대략적인 설문 시기를 알려 주시면 새 회원번호를 발급해 드립니다.'),
       revision = revision + 1,
       updated_at = now()
 where audience = 'all'
   and body like '%' || '2. 예전에 동료에게 보냈던 초대링크로 회원번호를 되찾을 수 있습니다. 볼리 채팅창(또는 우측 하단 비서 볼' || '%'
   and body not like '%' || '2. 예전 회원번호는 같은 기기에 남아 있는 참여 기록과 그때 동료에게 보냈던 옛 초대링크가 모두 일치할 때' || '%';
commit;
