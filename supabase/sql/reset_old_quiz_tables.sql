-- ============================================================
-- Quizora AI - ONE-OFF: remove the old, incompatible quiz tables
--
-- Run ONCE in the Supabase SQL Editor, BEFORE:
--   1. migrations/20261205000000_create_quizzes_and_questions.sql
--   2. migrations/20261205010000_quiz_management_hardening.sql
--
-- Safety:
-- - Aborts and drops NOTHING if either table contains any rows.
-- - No CASCADE: aborts if any other table depends on these tables.
-- - Runs in one transaction: on any error, nothing changes.
-- profiles, auth users and the Gemini Edge Function are not touched.
-- ============================================================

begin;

do $$
declare
  v_quizzes   bigint := 0;
  v_questions bigint := 0;
begin
  if to_regclass('public.questions') is not null then
    execute 'select count(*) from public.questions' into v_questions;
  end if;

  if to_regclass('public.quizzes') is not null then
    execute 'select count(*) from public.quizzes' into v_quizzes;
  end if;

  if v_quizzes > 0 or v_questions > 0 then
    raise exception
      'Old tables contain data (quizzes: %, questions: %). Nothing was dropped.',
      v_quizzes, v_questions;
  end if;
end;
$$;

drop table if exists public.questions;
drop table if exists public.quizzes;

commit;
