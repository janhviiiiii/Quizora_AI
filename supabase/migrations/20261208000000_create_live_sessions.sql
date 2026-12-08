-- ============================================================
-- Quizora AI - Phase 3: Live quiz sessions
-- Requires: quizzes/questions (20261205*), classrooms (20261206*)
--
-- quiz_sessions 1 ── * session_questions   (immutable snapshot incl. answer key)
--               1 ── * session_participants 1 ── * session_answers
--
-- Security model
-- - No direct INSERT/UPDATE/DELETE for clients on any session table.
--   Every state change goes through SECURITY DEFINER RPCs with explicit
--   role, ownership and state checks.
-- - Students never read session_questions; they get the current question
--   (without correct_answer/explanation) from get_live_session_state().
-- - Answers are checked against the server deadline and scored atomically.
-- - The snapshot keeps history intact when the source quiz is edited/deleted.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- 1. Tables
-- ------------------------------------------------------------

create table public.quiz_sessions (
  id                     uuid primary key default gen_random_uuid(),
  teacher_id             uuid not null default auth.uid()
                           references public.profiles (id) on delete cascade,
  quiz_id                uuid references public.quizzes (id) on delete set null,
  quiz_title             text not null,
  classroom_id           uuid references public.classrooms (id) on delete set null,
  mode                   text not null check (mode in ('open', 'classroom')),
  room_code              text not null check (room_code ~ '^[0-9]{6}$'),
  status                 text not null default 'waiting'
                           check (status in ('waiting', 'active', 'completed', 'cancelled')),
  total_questions        integer not null check (total_questions between 1 and 50),
  time_per_question      integer not null check (time_per_question between 5 and 300),
  current_question_index integer check (current_question_index >= 0),
  question_started_at    timestamptz,
  question_deadline      timestamptz,
  created_at             timestamptz not null default now(),
  started_at             timestamptz,
  ended_at               timestamptz,
  constraint quiz_sessions_index_in_range
    check (current_question_index is null or current_question_index < total_questions)
);

-- A room code is unique among sessions that still accept/run participants.
create unique index quiz_sessions_live_room_code_key
  on public.quiz_sessions (room_code)
  where status in ('waiting', 'active');

create index quiz_sessions_teacher_created_idx
  on public.quiz_sessions (teacher_id, created_at desc);

create table public.session_questions (
  session_id     uuid not null references public.quiz_sessions (id) on delete cascade,
  position       integer not null check (position >= 0),
  question_text  text not null,
  options        text[] not null check (cardinality(options) = 4),
  correct_answer smallint not null check (correct_answer between 0 and 3),
  explanation    text not null default '',
  primary key (session_id, position)
);

create table public.session_participants (
  session_id     uuid not null references public.quiz_sessions (id) on delete cascade,
  student_id     uuid not null references public.profiles (id) on delete cascade,
  display_name   text not null,
  score          integer not null default 0 check (score >= 0),
  correct_count  integer not null default 0 check (correct_count >= 0),
  answered_count integer not null default 0 check (answered_count >= 0),
  joined_at      timestamptz not null default now(),
  primary key (session_id, student_id)
);

create index session_participants_student_idx
  on public.session_participants (student_id);

create table public.session_answers (
  session_id        uuid not null,
  student_id        uuid not null,
  question_position integer not null check (question_position >= 0),
  selected_option   smallint not null check (selected_option between 0 and 3),
  is_correct        boolean not null,
  answered_at       timestamptz not null default now(),
  primary key (session_id, student_id, question_position),
  foreign key (session_id, student_id)
    references public.session_participants (session_id, student_id) on delete cascade
);

create index session_answers_session_question_idx
  on public.session_answers (session_id, question_position);

-- ------------------------------------------------------------
-- 2. Helpers (SECURITY DEFINER: avoid recursive RLS)
-- ------------------------------------------------------------

create or replace function public.is_session_owner(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.quiz_sessions
    where id = p_session_id and teacher_id = (select auth.uid())
  );
$$;

create or replace function public.is_session_participant(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.session_participants
    where session_id = p_session_id and student_id = (select auth.uid())
  );
$$;

-- Students may read their own scores/answers only after the session ends
-- (prevents learning correctness mid-quiz and sharing it).
create or replace function public.is_session_finished(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.quiz_sessions
    where id = p_session_id and status in ('completed', 'cancelled')
  );
$$;

-- Uniform 6-digit code from 4 secure random bytes (leading zeros kept as text).
create or replace function public.generate_room_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_bytes bytea := extensions.gen_random_bytes(4);
  v_value bigint;
begin
  v_value := get_byte(v_bytes, 0)::bigint * 16777216
           + get_byte(v_bytes, 1) * 65536
           + get_byte(v_bytes, 2) * 256
           + get_byte(v_bytes, 3);
  return lpad((v_value % 1000000)::text, 6, '0');
end;
$$;

revoke all on function public.is_session_owner(uuid)       from public, anon;
revoke all on function public.is_session_participant(uuid) from public, anon;
revoke all on function public.is_session_finished(uuid)    from public, anon;
revoke all on function public.generate_room_code()         from public, anon, authenticated;
grant execute on function public.is_session_owner(uuid)       to authenticated;
grant execute on function public.is_session_participant(uuid) to authenticated;
grant execute on function public.is_session_finished(uuid)    to authenticated;

-- ------------------------------------------------------------
-- 3. Privileges and RLS (read-only for clients)
-- ------------------------------------------------------------

alter table public.quiz_sessions        enable row level security;
alter table public.session_questions    enable row level security;
alter table public.session_participants enable row level security;
alter table public.session_answers      enable row level security;

revoke all on public.quiz_sessions, public.session_questions,
              public.session_participants, public.session_answers
  from anon, authenticated;

grant select on public.quiz_sessions, public.session_questions,
                public.session_participants, public.session_answers
  to authenticated;

-- Session rows contain no answer data.
create policy "Owners and participants can view sessions"
  on public.quiz_sessions for select to authenticated
  using (
    teacher_id = (select auth.uid())
    or public.is_session_participant(id)
  );

-- Answer keys: session owner only.
create policy "Owners can view session questions"
  on public.session_questions for select to authenticated
  using (public.is_session_owner(session_id));

-- Students: own row only, and only after the session ends. During a live
-- quiz students get their own answer (without correctness) via RPC.
create policy "Owners and the student can view participation"
  on public.session_participants for select to authenticated
  using (
    public.is_session_owner(session_id)
    or (student_id = (select auth.uid()) and public.is_session_finished(session_id))
  );

create policy "Owners and the student can view answers"
  on public.session_answers for select to authenticated
  using (
    public.is_session_owner(session_id)
    or (student_id = (select auth.uid()) and public.is_session_finished(session_id))
  );

-- ------------------------------------------------------------
-- 4. Teacher RPCs
-- ------------------------------------------------------------

-- Creates a session with a question snapshot. Reuses an existing WAITING
-- session for the same quiz + classroom to prevent accidental duplicates.
create or replace function public.create_live_session(
  p_quiz_id      uuid,
  p_classroom_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid        uuid := auth.uid();
  v_title      text;
  v_time       integer;
  v_count      integer;
  v_session_id uuid;
begin
  if v_uid is null or not public.is_teacher() then
    raise exception 'Only teachers can start live quizzes.' using errcode = '42501';
  end if;

  select q.title, q.time_per_question into v_title, v_time
  from public.quizzes q
  where q.id = p_quiz_id and q.teacher_id = v_uid;

  if not found then
    raise exception 'Quiz not found.' using errcode = 'P0002';
  end if;

  select count(*) into v_count from public.questions where quiz_id = p_quiz_id;
  if v_count = 0 then
    raise exception 'This quiz has no questions.' using errcode = '22023';
  end if;

  if p_classroom_id is not null and not exists (
    select 1 from public.classrooms
    where id = p_classroom_id and teacher_id = v_uid
  ) then
    raise exception 'Classroom not found.' using errcode = 'P0002';
  end if;

  -- Serialize concurrent create requests from the same teacher for this quiz.
  perform pg_advisory_xact_lock(hashtext(v_uid::text || ':' || p_quiz_id::text));

  select s.id into v_session_id
  from public.quiz_sessions s
  where s.teacher_id = v_uid
    and s.quiz_id = p_quiz_id
    and s.classroom_id is not distinct from p_classroom_id
    and s.status = 'waiting'
  order by s.created_at desc
  limit 1;

  if v_session_id is not null then
    return v_session_id;
  end if;

  for attempt in 1..10 loop
    begin
      insert into public.quiz_sessions
        (teacher_id, quiz_id, quiz_title, classroom_id, mode, room_code,
         total_questions, time_per_question)
      values
        (v_uid, p_quiz_id, v_title, p_classroom_id,
         case when p_classroom_id is null then 'open' else 'classroom' end,
         public.generate_room_code(), v_count, v_time)
      returning id into v_session_id;
      exit;
    exception
      when unique_violation then
        if attempt = 10 then
          raise exception 'Could not generate a unique room code. Please try again.';
        end if;
    end;
  end loop;

  insert into public.session_questions
    (session_id, position, question_text, options, correct_answer, explanation)
  select
    v_session_id,
    (row_number() over (order by q.position) - 1)::integer,
    q.question_text, q.options, q.correct_answer, q.explanation
  from public.questions q
  where q.quiz_id = p_quiz_id;

  return v_session_id;
end;
$$;

-- waiting -> active, first question opens with a server deadline.
create or replace function public.start_live_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_teacher() then
    raise exception 'Only teachers can start live quizzes.' using errcode = '42501';
  end if;

  if not public.is_session_owner(p_session_id) then
    raise exception 'Session not found.' using errcode = 'P0002';
  end if;

  if not exists (select 1 from public.session_participants where session_id = p_session_id) then
    raise exception 'Wait for at least one student to join before starting.' using errcode = '22023';
  end if;

  update public.quiz_sessions
  set status                 = 'active',
      started_at             = now(),
      current_question_index = 0,
      question_started_at    = now(),
      question_deadline      = now() + make_interval(secs => time_per_question)
  where id = p_session_id
    and teacher_id = auth.uid()
    and status = 'waiting';

  if not found then
    raise exception 'This session has already started or ended.' using errcode = '22023';
  end if;
end;
$$;

-- Advances from p_expected_index (guards against double clicks). Finishing
-- the last question completes the session. Returns the resulting status.
create or replace function public.next_live_question(
  p_session_id     uuid,
  p_expected_index integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.quiz_sessions;
begin
  if auth.uid() is null or not public.is_teacher() then
    raise exception 'Only teachers can control live quizzes.' using errcode = '42501';
  end if;

  select * into v_session
  from public.quiz_sessions
  where id = p_session_id and teacher_id = auth.uid()
  for update;

  if not found then
    raise exception 'Session not found.' using errcode = 'P0002';
  end if;

  if v_session.status <> 'active'
     or v_session.current_question_index is distinct from p_expected_index then
    return v_session.status;  -- already moved on: no-op
  end if;

  if v_session.current_question_index + 1 >= v_session.total_questions then
    update public.quiz_sessions
    set status            = 'completed',
        ended_at          = now(),
        question_deadline = least(question_deadline, now())
    where id = p_session_id;
    return 'completed';
  end if;

  update public.quiz_sessions
  set current_question_index = current_question_index + 1,
      question_started_at    = now(),
      question_deadline      = now() + make_interval(secs => time_per_question)
  where id = p_session_id;

  return 'active';
end;
$$;

-- waiting -> cancelled, active -> completed. Returns the resulting status.
create or replace function public.end_live_session(p_session_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.quiz_sessions;
begin
  if auth.uid() is null or not public.is_teacher() then
    raise exception 'Only teachers can control live quizzes.' using errcode = '42501';
  end if;

  select * into v_session
  from public.quiz_sessions
  where id = p_session_id and teacher_id = auth.uid()
  for update;

  if not found then
    raise exception 'Session not found.' using errcode = 'P0002';
  end if;

  if v_session.status = 'waiting' then
    update public.quiz_sessions
    set status = 'cancelled', ended_at = now()
    where id = p_session_id;
    return 'cancelled';
  elsif v_session.status = 'active' then
    update public.quiz_sessions
    set status            = 'completed',
        ended_at          = now(),
        question_deadline = least(question_deadline, now())
    where id = p_session_id;
    return 'completed';
  end if;

  return v_session.status;
end;
$$;

-- ------------------------------------------------------------
-- 5. Student RPCs
-- ------------------------------------------------------------

-- Join by room code. Rejoining an existing participation resumes it.
create or replace function public.join_live_session(p_room_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_code    text;
  v_session public.quiz_sessions;
  v_name    text;
begin
  if v_uid is null or not public.is_student() then
    raise exception 'Only students can join live quizzes.' using errcode = '42501';
  end if;

  v_code := regexp_replace(coalesce(p_room_code, ''), '\D', '', 'g');
  if v_code !~ '^[0-9]{6}$' then
    raise exception 'Room codes have 6 digits.' using errcode = '22023';
  end if;

  select * into v_session
  from public.quiz_sessions
  where room_code = v_code and status in ('waiting', 'active')
  limit 1;

  if not found then
    raise exception 'No live quiz found with this code. It may have ended or been cancelled.'
      using errcode = 'P0002';
  end if;

  -- Resume (refresh / reconnect).
  if exists (
    select 1 from public.session_participants
    where session_id = v_session.id and student_id = v_uid
  ) then
    return v_session.id;
  end if;

  if v_session.status <> 'waiting' then
    raise exception 'This quiz has already started. New students can no longer join.'
      using errcode = '22023';
  end if;

  if v_session.mode = 'classroom' and (
    v_session.classroom_id is null or not exists (
      select 1 from public.classroom_members
      where classroom_id = v_session.classroom_id and student_id = v_uid
    )
  ) then
    raise exception 'This quiz is only for students enrolled in its classroom.'
      using errcode = '42501';
  end if;

  select full_name into v_name from public.profiles where id = v_uid;

  insert into public.session_participants (session_id, student_id, display_name)
  values (v_session.id, v_uid, coalesce(nullif(btrim(v_name), ''), 'Student'))
  on conflict (session_id, student_id) do nothing;

  return v_session.id;
end;
$$;

-- One answer per question, only for the open question before its deadline
-- (1 second network grace). Scoring is atomic with the insert.
create or replace function public.submit_live_answer(
  p_session_id     uuid,
  p_question_index integer,
  p_selected       integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_session public.quiz_sessions;
  v_correct boolean;
begin
  if v_uid is null or not public.is_student() then
    raise exception 'Only students can submit answers.' using errcode = '42501';
  end if;

  -- Share lock: waits for a concurrent next/end transition to finish.
  select * into v_session
  from public.quiz_sessions
  where id = p_session_id
  for share;

  if not found or not exists (
    select 1 from public.session_participants
    where session_id = p_session_id and student_id = v_uid
  ) then
    raise exception 'You have not joined this quiz.' using errcode = '42501';
  end if;

  if v_session.status <> 'active' then
    raise exception 'This quiz is not accepting answers right now.' using errcode = '22023';
  end if;

  if v_session.current_question_index is distinct from p_question_index then
    raise exception 'This question is closed.' using errcode = '22023';
  end if;

  if clock_timestamp() > v_session.question_deadline + interval '1 second' then
    raise exception 'Time is up for this question.' using errcode = '22023';
  end if;

  if p_selected is null or p_selected < 0 or p_selected > 3 then
    raise exception 'Invalid option.' using errcode = '22023';
  end if;

  select (q.correct_answer = p_selected) into v_correct
  from public.session_questions q
  where q.session_id = p_session_id and q.position = p_question_index;

  insert into public.session_answers
    (session_id, student_id, question_position, selected_option, is_correct)
  values
    (p_session_id, v_uid, p_question_index, p_selected, coalesce(v_correct, false))
  on conflict (session_id, student_id, question_position) do nothing;

  if not found then
    raise exception 'You have already answered this question.' using errcode = '23505';
  end if;

  update public.session_participants
  set answered_count = answered_count + 1,
      correct_count  = correct_count + case when v_correct then 1 else 0 end,
      score          = score + case when v_correct then 1 else 0 end
  where session_id = p_session_id and student_id = v_uid;
end;
$$;

-- ------------------------------------------------------------
-- 6. Shared read RPCs
-- ------------------------------------------------------------

-- Authoritative live state for the owner or a participant.
-- Students receive the current question WITHOUT correct_answer/explanation.
-- Lazily completes the session once the final question's deadline passes.
create or replace function public.get_live_session_state(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid            uuid := auth.uid();
  v_session        public.quiz_sessions;
  v_is_owner       boolean;
  v_question       public.session_questions;
  v_result         jsonb;
  v_my_answer      smallint;
begin
  if v_uid is null then
    raise exception 'Please sign in again.' using errcode = '42501';
  end if;

  select * into v_session from public.quiz_sessions where id = p_session_id;
  if not found then
    raise exception 'Session not found.' using errcode = 'P0002';
  end if;

  v_is_owner := v_session.teacher_id = v_uid;

  if not v_is_owner and not exists (
    select 1 from public.session_participants
    where session_id = p_session_id and student_id = v_uid
  ) then
    raise exception 'Session not found.' using errcode = 'P0002';
  end if;

  -- Automatic completion after the final question closes.
  if v_session.status = 'active'
     and v_session.current_question_index = v_session.total_questions - 1
     and v_session.question_deadline < now() then
    update public.quiz_sessions
    set status = 'completed', ended_at = now()
    where id = p_session_id and status = 'active'
    returning * into v_session;

    if not found then
      select * into v_session from public.quiz_sessions where id = p_session_id;
    end if;
  end if;

  v_result := jsonb_build_object(
    'id',                     v_session.id,
    'quiz_title',             v_session.quiz_title,
    'teacher_name',           (select full_name from public.profiles where id = v_session.teacher_id),
    'mode',                   v_session.mode,
    'classroom_name',         (select name from public.classrooms where id = v_session.classroom_id),
    'room_code',              v_session.room_code,
    'status',                 v_session.status,
    'total_questions',        v_session.total_questions,
    'time_per_question',      v_session.time_per_question,
    'current_question_index', v_session.current_question_index,
    'question_started_at',    v_session.question_started_at,
    'question_deadline',      v_session.question_deadline,
    'server_now',             clock_timestamp(),
    'participant_count',      (select count(*) from public.session_participants
                               where session_id = p_session_id),
    'is_owner',               v_is_owner
  );

  if v_session.status = 'active' and v_session.current_question_index is not null then
    select * into v_question
    from public.session_questions
    where session_id = p_session_id
      and position = v_session.current_question_index;

    v_result := v_result || jsonb_build_object(
      'question', jsonb_build_object(
        'position',      v_question.position,
        'question_text', v_question.question_text,
        'options',       to_jsonb(v_question.options)
      )
    );

    if v_is_owner then
      v_result := v_result || jsonb_build_object(
        'answer_count', (select count(*) from public.session_answers
                         where session_id = p_session_id
                           and question_position = v_session.current_question_index),
        'correct_answer', v_question.correct_answer
      );
    else
      select selected_option into v_my_answer
      from public.session_answers
      where session_id = p_session_id
        and student_id = v_uid
        and question_position = v_session.current_question_index;

      v_result := v_result || jsonb_build_object('my_answer', v_my_answer);
    end if;
  end if;

  return v_result;
end;
$$;

-- Leaderboard and summary. Students: only after completion, and only
-- display names, scores and ranks of others (full counts for themselves).
create or replace function public.get_session_results(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_session  public.quiz_sessions;
  v_is_owner boolean;
  v_board    jsonb;
  v_me       jsonb;
begin
  if v_uid is null then
    raise exception 'Please sign in again.' using errcode = '42501';
  end if;

  select * into v_session from public.quiz_sessions where id = p_session_id;
  if not found then
    raise exception 'Session not found.' using errcode = 'P0002';
  end if;

  v_is_owner := v_session.teacher_id = v_uid;

  if not v_is_owner then
    if not exists (
      select 1 from public.session_participants
      where session_id = p_session_id and student_id = v_uid
    ) then
      raise exception 'Session not found.' using errcode = 'P0002';
    end if;

    if v_session.status <> 'completed' then
      raise exception 'Results will be available when the quiz ends.' using errcode = '22023';
    end if;
  end if;

  with ranked as (
    select
      p.student_id,
      p.display_name,
      p.score,
      p.correct_count,
      p.answered_count - p.correct_count                 as incorrect_count,
      v_session.total_questions - p.answered_count       as unanswered_count,
      rank() over (order by p.score desc)                as rank
    from public.session_participants p
    where p.session_id = p_session_id
  )
  select
    coalesce(jsonb_agg(
      case when v_is_owner then
        jsonb_build_object(
          'rank', r.rank, 'display_name', r.display_name, 'score', r.score,
          'correct_count', r.correct_count, 'incorrect_count', r.incorrect_count,
          'unanswered_count', r.unanswered_count, 'is_me', false)
      else
        jsonb_build_object(
          'rank', r.rank, 'display_name', r.display_name, 'score', r.score,
          'is_me', r.student_id = v_uid)
      end
      order by r.rank, r.display_name
    ), '[]'::jsonb),
    (select jsonb_build_object(
       'rank', m.rank, 'score', m.score, 'correct_count', m.correct_count,
       'incorrect_count', m.incorrect_count, 'unanswered_count', m.unanswered_count)
     from ranked m where m.student_id = v_uid)
  into v_board, v_me
  from ranked r;

  return jsonb_build_object(
    'session_id',        v_session.id,
    'quiz_title',        v_session.quiz_title,
    'status',            v_session.status,
    'mode',              v_session.mode,
    'classroom_name',    (select name from public.classrooms where id = v_session.classroom_id),
    'ended_at',          v_session.ended_at,
    'total_questions',   v_session.total_questions,
    'participant_count', (select count(*) from public.session_participants where session_id = p_session_id),
    'average_score',     (select round(avg(score)::numeric, 2) from public.session_participants where session_id = p_session_id),
    'leaderboard',       coalesce(v_board, '[]'::jsonb),
    'me',                v_me
  );
end;
$$;

-- Student's completed live quizzes with score and rank.
create or replace function public.get_my_live_results()
returns table (
  session_id        uuid,
  quiz_title        text,
  ended_at          timestamptz,
  score             integer,
  total_questions   integer,
  rank              bigint,
  participant_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id, s.quiz_title, s.ended_at, me.score, s.total_questions,
    (select count(*) + 1 from public.session_participants o
      where o.session_id = s.id and o.score > me.score),
    (select count(*) from public.session_participants o where o.session_id = s.id)
  from public.session_participants me
  join public.quiz_sessions s on s.id = me.session_id
  where me.student_id = (select auth.uid())
    and s.status = 'completed'
  order by s.ended_at desc nulls last;
$$;

revoke all on function public.create_live_session(uuid, uuid)            from public, anon;
revoke all on function public.start_live_session(uuid)                   from public, anon;
revoke all on function public.next_live_question(uuid, integer)          from public, anon;
revoke all on function public.end_live_session(uuid)                     from public, anon;
revoke all on function public.join_live_session(text)                    from public, anon;
revoke all on function public.submit_live_answer(uuid, integer, integer) from public, anon;
revoke all on function public.get_live_session_state(uuid)               from public, anon;
revoke all on function public.get_session_results(uuid)                  from public, anon;
revoke all on function public.get_my_live_results()                      from public, anon;

grant execute on function public.create_live_session(uuid, uuid)            to authenticated;
grant execute on function public.start_live_session(uuid)                   to authenticated;
grant execute on function public.next_live_question(uuid, integer)          to authenticated;
grant execute on function public.end_live_session(uuid)                     to authenticated;
grant execute on function public.join_live_session(text)                    to authenticated;
grant execute on function public.submit_live_answer(uuid, integer, integer) to authenticated;
grant execute on function public.get_live_session_state(uuid)               to authenticated;
grant execute on function public.get_session_results(uuid)                  to authenticated;
grant execute on function public.get_my_live_results()                      to authenticated;

-- ------------------------------------------------------------
-- 7. Realtime (change signals; RLS applies per subscriber)
-- ------------------------------------------------------------
-- quiz_sessions: owner + participants (no answer data in this table)
-- session_participants / session_answers: owner sees all, students only own rows
-- session_questions is NOT published.
do $$
declare
  v_table text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_table in array array['quiz_sessions', 'session_participants', 'session_answers']
    loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = v_table
      ) then
        execute format('alter publication supabase_realtime add table public.%I', v_table);
      end if;
    end loop;
  end if;
end;
$$;

commit;
