-- ============================================================
-- Quizora AI - Phase 1: Quiz management
-- Tables: public.quizzes, public.questions
-- Matches src/types/quiz.types.ts (Quiz, QuizQuestion, MCQQuestion)
-- ============================================================

begin;

-- ------------------------------------------------------------
-- 1. Helper functions
-- ------------------------------------------------------------

-- True when the signed-in user has the teacher role.
-- SECURITY DEFINER so it can read profiles regardless of profiles RLS;
-- it only ever reveals the caller's own role.
create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'teacher'
  );
$$;

revoke all on function public.is_teacher() from public, anon;
grant execute on function public.is_teacher() to authenticated;

-- Four non-empty, distinct (case/whitespace-insensitive) options, max 300 chars each.
create or replace function public.valid_mcq_options(opts text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    cardinality(opts) = 4
    and array_ndims(opts) = 1
    and (
      select count(*) = 4
         and count(distinct lower(btrim(o))) = 4
         and bool_and(char_length(btrim(o)) between 1 and 300)
      from unnest(opts) as o
    ),
    false
  );
$$;

-- Keeps updated_at current on UPDATE.
create or replace function public.set_quiz_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ------------------------------------------------------------
-- 2. Tables
-- ------------------------------------------------------------

create table public.quizzes (
  id                uuid primary key default gen_random_uuid(),
  teacher_id        uuid not null default auth.uid()
                      references auth.users (id) on delete cascade,
  title             text not null
                      check (char_length(btrim(title)) between 1 and 150),
  topic             text not null
                      check (char_length(btrim(topic)) between 1 and 300),
  difficulty        text not null
                      check (difficulty in ('easy', 'medium', 'hard')),
  time_per_question integer not null default 30
                      check (time_per_question between 5 and 300), -- seconds
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table public.questions (
  id             uuid primary key default gen_random_uuid(),
  quiz_id        uuid not null
                   references public.quizzes (id) on delete cascade,
  position       integer not null check (position >= 1),
  question_text  text not null
                   check (char_length(btrim(question_text)) between 1 and 1000),
  options        text[] not null check (public.valid_mcq_options(options)),
  correct_answer smallint not null check (correct_answer between 0 and 3),
  explanation    text not null default ''
                   check (char_length(explanation) <= 2000),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  -- Deferred so questions can be reordered within one transaction.
  constraint questions_quiz_position_key
    unique (quiz_id, position) deferrable initially deferred
);

-- Teacher's quiz list, newest first. (questions.quiz_id is covered by the unique key.)
create index quizzes_teacher_id_created_at_idx
  on public.quizzes (teacher_id, created_at desc);

create trigger quizzes_set_updated_at
  before update on public.quizzes
  for each row execute function public.set_quiz_updated_at();

create trigger questions_set_updated_at
  before update on public.questions
  for each row execute function public.set_quiz_updated_at();

-- ------------------------------------------------------------
-- 3. Privileges and Row Level Security
-- ------------------------------------------------------------

alter table public.quizzes   enable row level security;
alter table public.questions enable row level security;

revoke all on public.quizzes, public.questions from anon;
grant select, insert, update, delete on public.quizzes, public.questions to authenticated;

-- quizzes: a teacher manages only their own rows.
create policy "Teachers can view own quizzes"
  on public.quizzes for select to authenticated
  using (teacher_id = (select auth.uid()) and (select public.is_teacher()));

create policy "Teachers can create own quizzes"
  on public.quizzes for insert to authenticated
  with check (teacher_id = (select auth.uid()) and (select public.is_teacher()));

create policy "Teachers can update own quizzes"
  on public.quizzes for update to authenticated
  using (teacher_id = (select auth.uid()) and (select public.is_teacher()))
  with check (teacher_id = (select auth.uid()) and (select public.is_teacher()));

create policy "Teachers can delete own quizzes"
  on public.quizzes for delete to authenticated
  using (teacher_id = (select auth.uid()) and (select public.is_teacher()));

-- questions: access only through a quiz the teacher owns.
-- No student policy exists, so students cannot read questions or answers.
create policy "Teachers can view own questions"
  on public.questions for select to authenticated
  using (
    (select public.is_teacher())
    and exists (
      select 1 from public.quizzes q
      where q.id = quiz_id and q.teacher_id = (select auth.uid())
    )
  );

create policy "Teachers can create own questions"
  on public.questions for insert to authenticated
  with check (
    (select public.is_teacher())
    and exists (
      select 1 from public.quizzes q
      where q.id = quiz_id and q.teacher_id = (select auth.uid())
    )
  );

create policy "Teachers can update own questions"
  on public.questions for update to authenticated
  using (
    (select public.is_teacher())
    and exists (
      select 1 from public.quizzes q
      where q.id = quiz_id and q.teacher_id = (select auth.uid())
    )
  )
  with check (
    (select public.is_teacher())
    and exists (
      select 1 from public.quizzes q
      where q.id = quiz_id and q.teacher_id = (select auth.uid())
    )
  );

create policy "Teachers can delete own questions"
  on public.questions for delete to authenticated
  using (
    (select public.is_teacher())
    and exists (
      select 1 from public.quizzes q
      where q.id = quiz_id and q.teacher_id = (select auth.uid())
    )
  );

-- ------------------------------------------------------------
-- 4. Atomic save: quiz + all questions in one transaction
-- ------------------------------------------------------------
-- Called from the app via supabase.rpc('create_quiz_with_questions', {...}).
-- SECURITY INVOKER: the RLS policies above still apply to every insert.
-- Any failure raises an error and rolls back the quiz and all its questions.
--
-- p_questions: JSON array of
--   { "question_text": string, "options": [4 strings],
--     "correct_answer": 0-3, "explanation": string | null }
-- Array order becomes question position (1-based).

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
  v_quiz_id  uuid;
  v_count    integer;
  v_question jsonb;
begin
  if (select auth.uid()) is null or not public.is_teacher() then
    raise exception 'Only teachers can create quizzes.'
      using errcode = '42501';
  end if;

  if p_questions is null or jsonb_typeof(p_questions) <> 'array' then
    raise exception 'Questions must be provided as an array.'
      using errcode = '22023';
  end if;

  v_count := jsonb_array_length(p_questions);
  if v_count < 1 or v_count > 50 then
    raise exception 'A quiz must have between 1 and 50 questions.'
      using errcode = '22023';
  end if;

  -- Shape checks; value rules (lengths, distinct options) are enforced
  -- by the table CHECK constraints during insert.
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

  insert into public.quizzes (teacher_id, title, topic, difficulty, time_per_question)
  values (
    (select auth.uid()),
    btrim(p_title),
    btrim(p_topic),
    p_difficulty,
    p_time_per_question
  )
  returning id into v_quiz_id;

  insert into public.questions
    (quiz_id, position, question_text, options, correct_answer, explanation)
  select
    v_quiz_id,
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

  return v_quiz_id;
end;
$$;

revoke all on function public.create_quiz_with_questions(text, text, text, integer, jsonb)
  from public, anon;
grant execute on function public.create_quiz_with_questions(text, text, text, integer, jsonb)
  to authenticated;

commit;
