-- Official topic + archive curation seed (DRAFT ONLY — do not run automatically).
-- Run once after supabase/candidates/anonymous-tweets-v1.sql is installed and the Edge function is enabled.
-- No member account or ownership row is created: these posts are official (post_kind) and never pretend to be a teacher.
begin;
set local search_path=tweet_private,pg_catalog;
insert into content(number,body,chips,featured,post_kind)
select nextval('post_no'), v.body, v.chips, true, v.kind
from (values
 ('official_topic', '오늘 하루, 아이들과의 수업에서 가장 마음이 오래 머문 장면은 무엇이었나요? 이름이나 학교는 빼고 편하게 적어 주세요.', '[{"type":"topic","name":"수업"},{"type":"topic","name":"학급운영"}]'::jsonb),
 ('official_topic', '새 학기를 준비하는 선생님들께 묻습니다. 전보·발령 준비에서 지금 가장 궁금한 점은 무엇인가요? 경험담도 환영해요.', '[{"type":"topic","name":"전보"},{"type":"topic","name":"발령"},{"type":"topic","name":"진로"}]'::jsonb),
 ('archive_curation', '2023~2026년 연도별 재집계 기준 응답은 모두 20,823건, 네 해 동안 한 번이라도 함께한 학교는 4,277곳이에요. 올해는 1,188곳(운영 명부 6,335곳의 18.8%)이 응답했어요.', '[{"type":"topic","name":"교직문화"},{"type":"topic","name":"연구"}]'::jsonb),
 ('archive_curation', '2026년 전국 3기준은 시간의 보장 38.58(791곳), 존엄과 자율성 34.42(763곳), 공정하고 투명한 운영 41.39(791곳)이에요. 높을수록 교사 부담이 크고, n은 응답자 수가 아닌 유효 학교 수예요.', '[{"type":"topic","name":"교직문화"},{"type":"topic","name":"연구"}]'::jsonb)
) as v(kind, body, chips)
where not exists (select 1 from content where post_kind <> 'user');
commit;
