-- Verification for 20261209000000_self_paced_live_assessment.sql
-- Run each block separately in the Supabase SQL Editor. All are read-only.

-- V1. New columns exist (expect 6 rows)
select table_name, column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and (table_name, column_name) in (
    ('quiz_sessions', 'duration_seconds'), ('quiz_sessions', 'ends_at'),
    ('quiz_sessions', 'activity_at'), ('session_participants', 'question_order'),
    ('session_participants', 'submitted_at'), ('session_answers', 'updated_at'))
order by 1, 2;

-- V2. Old teacher-advanced RPCs are gone (expect 0 rows)
select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and proname in ('next_live_question', 'submit_live_answer');

-- V3. Client RPCs: SECURITY DEFINER, search_path set, not executable by anon,
--     executable by authenticated. Internal finalize helpers: NOT executable
--     by authenticated (expect client_exec = false for the 3 internal ones).
select p.proname,
       p.prosecdef                                           as definer,
       p.proconfig                                           as config,
       has_function_privilege('anon', p.oid, 'execute')          as anon_exec,
       has_function_privilege('authenticated', p.oid, 'execute') as client_exec
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('create_live_session', 'start_live_session', 'end_live_session',
                    'join_live_session', 'save_live_answer', 'submit_live_assessment',
                    'get_live_assessment', 'get_live_session_state', 'get_live_leaderboard',
                    'get_session_results', 'finalize_live_participant',
                    'finalize_live_session', 'complete_live_session_if_expired')
order by 1;

-- V4. Clients still have no write privileges on session tables (expect 0 rows)
select table_name, privilege_type, grantee
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('quiz_sessions', 'session_questions', 'session_participants', 'session_answers')
  and grantee in ('anon', 'authenticated')
  and privilege_type <> 'SELECT';

-- V5. Every participant has a complete question order matching the session
--     (expect 0 rows)
select p.session_id, p.student_id
from public.session_participants p
join public.quiz_sessions s on s.id = p.session_id
where cardinality(p.question_order) <> s.total_questions;

-- V6. Data preserved: session, participant and answer counts
select (select count(*) from public.quiz_sessions)        as sessions,
       (select count(*) from public.session_participants) as participants,
       (select count(*) from public.session_answers)      as answers;
