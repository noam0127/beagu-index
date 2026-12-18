# v2.00.42 추천인 수 누적·소급 DB 적용 절차

운영 DB 적용은 사용자 승인 후에만 수행한다. 웹 후보 적용과 DB 적용 순서는 DB 먼저, 웹 확인 뒤로 한다.

## 적용 전 확인
- 현재 운영판 v2.00.41, 후보 마이그레이션 `20261218010000_referral_valid_count_accumulate_backfill.sql`
- 집계만 확인한다. 개인 식별자·해시·토큰을 출력하지 않는다.
- 예상 소급: already_upgraded 704건 중 품질 AUTO_PASS 693건, REVIEW_REQUIRED 11건 제외.

## 백업
마이그레이션 첫 실행 때 비공개 백업 테이블 2개를 만든다.
- `beagu_private.challenge_referral_backfill_v20042_events_backup`
- `beagu_private.challenge_referral_backfill_v20042_profiles_backup`

## 적용
Supabase SQL로 마이그레이션 파일 전체를 한 번 실행한다. 함수 교체, 백업, 소급, 프로필 재계산이 한 트랜잭션이다.

## 검증 쿼리
```sql
select decision,count(*) from beagu_private.challenge_referral_events group by decision order by decision;
select valid_referrals,count(*) from beagu_private.challenge_referral_profiles where campaign='2026' group by valid_referrals order by valid_referrals;
select count(*) as mismatched_profiles
from beagu_private.challenge_referral_profiles p
where p.campaign='2026' and p.valid_referrals <> (
  select count(*) from beagu_private.challenge_referral_events e
  where e.campaign=p.campaign and e.referrer_visitor_id=p.visitor_id and e.decision='credited');
```
기대: mismatched_profiles=0, valid_referrals 2 이상 프로필 존재, 품질 검토 11건은 already_upgraded로 남음.

## 롤백
새 추천이 들어오기 전이면 백업 테이블로 events/profiles를 복원하고 이전 함수 정의를 다시 적용한다. 새 추천이 들어온 뒤에는 단순 복원하면 그 기록이 사라지므로, 적용 시각 이후 이벤트를 보존한 채 별도 역소급을 설계한다.
