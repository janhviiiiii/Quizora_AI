-- ============================================================
-- Quizora AI - Classroom module verification (run AFTER 20261206000000)
-- C1-C3 are read-only. T1-T5 run inside transactions that are
-- always ROLLED BACK, so they leave no changes.
-- ============================================================

-- C1. Tables with RLS (expect 2 rows, rls_enabled = true)
select relname, relrowsecurity as rls_enabled
from pg_class
where oid in ('public.classrooms'::regclass, 'public.classroom_members'::regclass);

-- C2. Policies (expect 5 on classrooms, 2 on classroom_members)
select tablename, policyname, cmd
from pg_policies
where schemaname = 'public' and tablename in ('classrooms', 'classroom_members')
order by tablename, cmd;

-- C3. Functions present (expect no NULLs)
select
  to_regprocedure('public.create_classroom(text,text,text)')  as create_classroom,
  to_regprocedure('public.join_classroom(text)')              as join_classroom,
  to_regprocedure('public.get_my_classrooms()')               as get_my_classrooms,
  to_regprocedure('public.get_classroom_students(uuid)')      as get_classroom_students,
  has_table_privilege('authenticated', 'public.classroom_members', 'INSERT')
    as members_insert_allowed_should_be_false;

-- Test users:
select id, full_name, role from public.profiles order by role limit 10;

-- T1. Teacher creates a classroom (expect 1 row with a 6-char join_code)
begin;
  set local role authenticated;
  select set_config('request.jwt.claims',
    json_build_object('sub', '<TEACHER_ID>', 'role', 'authenticated')::text, true);
  select id, name, join_code from public.create_classroom('Test Class', 'Java', null);
rollback;

-- T2. Student cannot create a classroom (expect ERROR: Only teachers can create classrooms.)
begin;
  set local role authenticated;
  select set_config('request.jwt.claims',
    json_build_object('sub', '<STUDENT_ID>', 'role', 'authenticated')::text, true);
  select * from public.create_classroom('Hack', null, null);
rollback;

-- T3. Student cannot list classrooms they have not joined (expect 0)
begin;
  set local role authenticated;
  select set_config('request.jwt.claims',
    json_build_object('sub', '<STUDENT_ID>', 'role', 'authenticated')::text, true);
  select count(*) as visible_classrooms
  from public.classrooms
  where not public.is_classroom_member(id);
rollback;

-- T4. Student cannot insert a membership directly (expect ERROR: permission denied)
begin;
  set local role authenticated;
  select set_config('request.jwt.claims',
    json_build_object('sub', '<STUDENT_ID>', 'role', 'authenticated')::text, true);
  insert into public.classroom_members (classroom_id, student_id)
  select id, '<STUDENT_ID>' from public.classrooms limit 1;
rollback;

-- T5. Invalid code is rejected (expect ERROR: Invalid classroom code.)
begin;
  set local role authenticated;
  select set_config('request.jwt.claims',
    json_build_object('sub', '<STUDENT_ID>', 'role', 'authenticated')::text, true);
  select public.join_classroom('bad');
rollback;
