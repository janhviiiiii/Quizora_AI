-- ============================================================
-- Quizora AI - Quiz module verification (run AFTER both migrations)
-- Run each block separately in the Supabase SQL Editor.
-- Blocks V1-V4 are read-only. Blocks T1-T3 run inside a transaction
-- that is always ROLLED BACK, so they leave no changes.
-- ============================================================

-- V1. Tables and RLS status (expect 2 rows, rls_enabled = true)
select relname as table_name, relrowsecurity as rls_enabled
from pg_class
where oid in ('public.quizzes'::regclass, 'public.questions'::regclass);

-- V2. Functions present (expect no NULLs)
select
  to_regprocedure('public.is_teacher()')                                           as is_teacher,
  to_regprocedure('public.create_quiz_with_questions(text,text,text,integer,jsonb)') as create_rpc,
  to_regprocedure('public.update_quiz_with_questions(uuid,text,text,text,integer,jsonb)') as update_rpc,
  to_regprocedure('public.prevent_profile_role_change()')                           as role_guard;

-- V3. Policies on quizzes/questions (expect 4 per table, all for 'authenticated')
select tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public' and tablename in ('quizzes', 'questions')
order by tablename, cmd;

-- V4. Role guard trigger on profiles (expect 1 row)
select tgname, pg_get_triggerdef(oid) as definition
from pg_trigger
where tgrelid = 'public.profiles'::regclass
  and tgname = 'profiles_prevent_role_change';

-- Find test users for T1-T3:
select id, full_name, role from public.profiles order by role limit 10;

-- T1. A STUDENT cannot change their role (expect ERROR: "Changing the account role is not allowed.")
--     Replace <STUDENT_ID> with a student id from the query above.
begin;
  set local role authenticated;
  select set_config('request.jwt.claims',
    json_build_object('sub', '<STUDENT_ID>', 'role', 'authenticated')::text, true);
  update public.profiles set role = 'teacher' where id = '<STUDENT_ID>';
rollback;

-- T2. A STUDENT sees no quizzes or questions (expect 0 and 0)
begin;
  set local role authenticated;
  select set_config('request.jwt.claims',
    json_build_object('sub', '<STUDENT_ID>', 'role', 'authenticated')::text, true);
  select
    (select count(*) from public.quizzes)   as visible_quizzes,
    (select count(*) from public.questions) as visible_questions;
rollback;

-- T3. A STUDENT cannot create a quiz via the RPC (expect ERROR: "Only teachers can create quizzes.")
begin;
  set local role authenticated;
  select set_config('request.jwt.claims',
    json_build_object('sub', '<STUDENT_ID>', 'role', 'authenticated')::text, true);
  select public.create_quiz_with_questions(
    'Test', 'Test', 'easy', 30,
    '[{"question_text":"Q?","options":["a","b","c","d"],"correct_answer":0,"explanation":""}]'::jsonb
  );
rollback;
