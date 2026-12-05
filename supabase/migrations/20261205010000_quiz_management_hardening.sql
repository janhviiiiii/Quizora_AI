-- ============================================================
-- Quizora AI - Phase 1 (part 2): hardening + atomic quiz edits
-- Requires: 20261205000000_create_quizzes_and_questions.sql
--
-- 1. Users cannot change their own profile role (or id) via the API.
-- 2. profiles.role limited to 'teacher' / 'student' for new writes.
-- 3. Shared question validation for create + update RPCs.
-- 4. update_quiz_with_questions: atomic quiz edit.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- 1. Lock profiles.role against client-side changes
-- ------------------------------------------------------------
-- API requests run as the 'authenticated' / 'anon' database roles.
-- The SQL Editor, service_role and SECURITY DEFINER server code are unaffected.
create or replace function public.prevent_profile_role_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.role is distinct from old.role or new.id is distinct from old.id)
  then
    raise exception 'Changing the account role is not allowed.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_prevent_role_change on public.profiles;

create trigger profiles_prevent_role_change
  before update on public.profiles
  for each row execute function public.prevent_profile_role_change();

-- ------------------------------------------------------------
-- 2. Restrict role values (only if role is text and no role CHECK exists)
-- ------------------------------------------------------------
-- NOT VALID: enforced for new inserts/updates, existing rows are not re-checked.
do $$
begin
  if exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'profiles'
         and column_name = 'role'
         and data_type in ('text', 'character varying')
     )
     and not exists (
       select 1 from pg_constraint
       where conrelid = 'public.profiles'::regclass
         and contype = 'c'
         and pg_get_constraintdef(oid) ilike '%role%'
     )
  then
    alter table public.profiles
      add constraint profiles_role_valid
      check (role in ('teacher', 'student')) not valid;
  end if;
end;
$$;

-- ------------------------------------------------------------
-- 3. Shared question-shape validation
-- ------------------------------------------------------------
-- Value rules (lengths, 4 distinct non-empty options) are enforced by the
-- questions table CHECK constraints during insert.
create or replace function public.assert_valid_quiz_questions(p_questions jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_question jsonb;
  v_count    integer;
begin
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' then
    raise exception 'Questions must be provided as an array.'
      using errcode = '22023';
  end if;

  v_count := jsonb_array_length(p_questions);
  if v_count < 1 or v_count > 50 then
    raise exception 'A quiz must have between 1 and 50 questions.'
      using errcode = '22023';
  end if;

  for v_question in select value from jsonb_array_elements(p_questions)
  loop
    if jsonb_typeof(v_question) is distinct from 'object'
       or jsonb_typeof(v_question -> 'question_text') is distinct from 'string'
       or jsonb_typeof(v_question -> 'options') is distinct from 'array'
       or jsonb_array_length(v_question -> 'options') <> 4
       or exists (
            select 1
            from jsonb_array_elements(v_question -> 'options') as o
            where jsonb_typeof(o) <> 'string'
          )
       or jsonb_typeof(v_question -> 'correct_answer') is distinct from 'number'
       or (v_question ->> 'correct_answer') not in ('0', '1', '2', '3')
       or coalesce(jsonb_typeof(v_question -> 'explanation'), 'null')
            not in ('string', 'null')
    then
      raise exception 'Invalid question data.'
        using errcode = '22023';
    end if;
  end loop;
end;
$$;

revoke all on function public.assert_valid_quiz_questions(jsonb) from public, anon;
grant execute on function public.assert_valid_quiz_questions(jsonb) to authenticated;

-- Inserts the question rows for a quiz (array order = position).
-- SECURITY INVOKER: questions RLS still applies.
create or replace function public.insert_quiz_questions(p_quiz_id uuid, p_questions jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.questions
    (quiz_id, position, question_text, options, correct_answer, explanation)
  select
    p_quiz_id,
    e.idx::integer,
    btrim(e.value ->> 'question_text'),
    array(
      select btrim(o.opt)
      from jsonb_array_elements_text(e.value -> 'options')
             with ordinality as o(opt, n)
      order by o.n
    ),
    (e.value ->> 'correct_answer')::smallint,
    btrim(coalesce(e.value ->> 'explanation', ''))
  from jsonb_array_elements(p_questions) with ordinality as e(value, idx);
$$;

revoke all on function public.insert_quiz_questions(uuid, jsonb) from public, anon;
grant execute on function public.insert_quiz_questions(uuid, jsonb) to authenticated;

-- ------------------------------------------------------------
-- 4a. create_quiz_with_questions (same signature, now uses shared helpers)
-- ------------------------------------------------------------
create or replace function public.create_quiz_with_questions(
  p_title             text,
  p_topic             text,
  p_difficulty        text,
  p_time_per_question integer,
  p_questions         jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_quiz_id uuid;
begin
  if (select auth.uid()) is null or not public.is_teacher() then
    raise exception 'Only teachers can create quizzes.'
      using errcode = '42501';
  end if;

  perform public.assert_valid_quiz_questions(p_questions);

  insert into public.quizzes (teacher_id, title, topic, difficulty, time_per_question)
  values (
    (select auth.uid()),
    btrim(p_title),
    btrim(p_topic),
    p_difficulty,
    p_time_per_question
  )
  returning id into v_quiz_id;

  perform public.insert_quiz_questions(v_quiz_id, p_questions);

  return v_quiz_id;
end;
$$;

revoke all on function public.create_quiz_with_questions(text, text, text, integer, jsonb)
  from public, anon;
grant execute on function public.create_quiz_with_questions(text, text, text, integer, jsonb)
  to authenticated;

-- ------------------------------------------------------------
-- 4b. update_quiz_with_questions: replace quiz details + all questions atomically
-- ------------------------------------------------------------
-- Note: question ids are regenerated on every edit. When live sessions are
-- added, edits must be blocked for quizzes that already have session answers.
create or replace function public.update_quiz_with_questions(
  p_quiz_id           uuid,
  p_title             text,
  p_topic             text,
  p_difficulty        text,
  p_time_per_question integer,
  p_questions         jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.is_teacher() then
    raise exception 'Only teachers can edit quizzes.'
      using errcode = '42501';
  end if;

  perform public.assert_valid_quiz_questions(p_questions);

  update public.quizzes
  set title             = btrim(p_title),
      topic             = btrim(p_topic),
      difficulty        = p_difficulty,
      time_per_question = p_time_per_question
  where id = p_quiz_id
    and teacher_id = (select auth.uid());

  if not found then
    raise exception 'Quiz not found.'
      using errcode = 'P0002';
  end if;

  delete from public.questions where quiz_id = p_quiz_id;

  perform public.insert_quiz_questions(p_quiz_id, p_questions);

  return p_quiz_id;
end;
$$;

revoke all on function public.update_quiz_with_questions(uuid, text, text, text, integer, jsonb)
  from public, anon;
grant execute on function public.update_quiz_with_questions(uuid, text, text, text, integer, jsonb)
  to authenticated;

commit;
