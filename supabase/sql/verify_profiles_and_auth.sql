-- ============================================================
-- Quizora AI - READ-ONLY verification queries
-- Run each query separately in the Supabase SQL Editor.
-- None of these change data or schema.
-- ============================================================

-- Q1. profiles columns and types
select column_name, data_type, udt_name, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'profiles'
order by ordinal_position;

-- Q2. profiles constraints (expect: primary key on id, FK to auth.users, role check)
select conname, contype, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'public.profiles'::regclass;

-- Q3. Is RLS enabled on profiles?
select relname, relrowsecurity as rls_enabled, relforcerowsecurity as rls_forced
from pg_class
where oid = 'public.profiles'::regclass;

-- Q4. All RLS policies on profiles
select policyname, cmd, roles, permissive, qual as using_expr, with_check
from pg_policies
where schemaname = 'public' and tablename = 'profiles'
order by cmd, policyname;

-- Q5. Triggers on auth.users and their function source (sign-up trigger)
select t.tgname as trigger_name,
       p.proname as function_name,
       p.prosecdef as security_definer,
       pg_get_functiondef(p.oid) as function_source
from pg_trigger t
join pg_proc p on p.oid = t.tgfoid
where t.tgrelid = 'auth.users'::regclass
  and not t.tgisinternal;

-- Q6. Triggers on profiles (e.g. a guard that blocks role changes)
select t.tgname as trigger_name, pg_get_triggerdef(t.oid) as definition
from pg_trigger t
where t.tgrelid = 'public.profiles'::regclass
  and not t.tgisinternal;

-- Q7. CAN USERS CHANGE THEIR OWN ROLE?
-- Role escalation is possible when ALL of these are true:
--   a) authenticated has UPDATE privilege on profiles.role
--   b) an UPDATE (or ALL) policy for authenticated matches the user's own row
--   c) no trigger (Q6) rejects role changes
select
  has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE')
    as a_can_update_role_column,
  exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles'
      and cmd in ('UPDATE', 'ALL')
      and ('authenticated' = any (roles) or 'public' = any (roles))
  ) as b_has_update_policy,
  exists (
    select 1 from pg_trigger
    where tgrelid = 'public.profiles'::regclass and not tgisinternal
  ) as c_has_profiles_trigger_check_q6;

-- Q8. Table privileges on profiles for API roles
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and table_name = 'profiles'
  and grantee in ('anon', 'authenticated')
order by grantee, privilege_type;

-- Q9. Current role values in use (expect only 'teacher' and 'student')
select role, count(*) as users
from public.profiles
group by role;

-- Q10. Pre-flight: these should all be NULL before running the migration
select
  to_regclass('public.quizzes')   as quizzes_table,
  to_regclass('public.questions') as questions_table,
  to_regprocedure('public.is_teacher()') as is_teacher_fn,
  to_regprocedure('public.create_quiz_with_questions(text,text,text,integer,jsonb)')
    as create_quiz_fn;
