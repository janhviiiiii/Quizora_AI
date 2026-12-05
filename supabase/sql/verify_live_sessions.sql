-- ============================================================
-- Quizora AI - Live session verification (run AFTER 20261208000000)
-- L1-L3 are read-only. S1-S4 run in transactions that are always
-- ROLLED BACK, so they leave no changes.
-- ============================================================

-- L1. RLS enabled on all 4 tables (expect 4 rows, true)
select relname, relrowsecurity
from pg_class
where oid in ('public.quiz_sessions'::regclass, 'public.session_questions'::regclass,
              'public.session_participants'::regclass, 'public.session_answers'::regclass);

-- L2. Clients have NO write privileges (expect all false)
select t.table_name,
       has_table_privilege('authenticated', 'public.' || t.table_name, 'INSERT') as can_insert,
       has_table_privilege('authenticated', 'public.' || t.table_name, 'UPDATE') as can_update,
       has_table_privilege('authenticated', 'public.' || t.table_name, 'DELETE') as can_delete
from (values ('quiz_sessions'), ('session_questions'),
             ('session_participants'), ('session_answers')) as t(table_name);

-- L3. Realtime: sessions/participants/answers published, questions NOT published
select tablename from pg_publication_tables
where pubname = 'supabase_realtime'
  and tablename in ('quiz_sessions', 'session_participants', 'session_answers', 'session_questions');

-- Test users:
select id, full_name, role from public.profiles order by role limit 10;

-- S1. A student cannot read answer keys (expect 0)
begin;
  set local role authenticated;
  select set_config('request.jwt.claims',
    json_build_object('sub', '<STUDENT_ID>', 'role', 'authenticated')::text, true);
  select count(*) as visible_answer_keys from public.session_questions;
rollback;

-- S2. A student cannot create or start sessions (expect ERROR 'Only teachers ...')
begin;
  set local role authenticated;
  select set_config('request.jwt.claims',
    json_build_object('sub', '<STUDENT_ID>', 'role', 'authenticated')::text, true);
  select public.create_live_session(gen_random_uuid(), null);
rollback;

-- S3. A student cannot change their score directly (expect ERROR: permission denied)
begin;
  set local role authenticated;
  select set_config('request.jwt.claims',
    json_build_object('sub', '<STUDENT_ID>', 'role', 'authenticated')::text, true);
  update public.session_participants set score = 999 where student_id = '<STUDENT_ID>';
rollback;

-- S4. Invalid room code is rejected (expect ERROR 'Room codes have 6 digits.')
begin;
  set local role authenticated;
  select set_config('request.jwt.claims',
    json_build_object('sub', '<STUDENT_ID>', 'role', 'authenticated')::text, true);
  select public.join_live_session('12ab');
rollback;
