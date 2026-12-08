-- ============================================================
-- Quizora AI - Self-paced, timed live assessments
-- Requires: 20261208000000_create_live_sessions.sql
--
-- Changes the live session engine from teacher-advanced questions to an
-- overall server deadline with independent navigation:
-- - quiz_sessions: duration_seconds, ends_at (common server deadline),
--   activity_at (realtime "something changed" signal for participants).
-- - session_participants: question_order (per-student randomized sequence,
--   persisted on join), submitted_at (final submission / auto-finalization).
-- - session_answers: editable until submission; is_correct stays NULL until
--   the participant is finalized, so score changes cannot reveal answers.
--
-- Deadline enforcement does not depend on any client being connected:
-- the server rejects saves after ends_at (+2 s network grace), and every
-- read RPC lazily finalizes an expired session from the saved answers.
-- Finalization is idempotent.
--
-- Existing data is preserved: columns are added, old sessions are back-filled.
-- The teacher-advanced RPCs next_live_question / submit_live_answer are
-- removed (no data is deleted).
-- ============================================================

begin;

-- ------------------------------------------------------------
-- 1. Schema changes (additive)
-- ------------------------------------------------------------

alter table public.quiz_sessions
  add column if not exists duration_seconds integer,
  add column if not exists ends_at          timestamptz,
  add column if not exists activity_at      timestamptz not null default now();

update public.quiz_sessions
set duration_seconds = least(greatest(total_questions * time_per_question, 30), 14400)
where duration_seconds is null;

update public.quiz_sessions
set ends_at = started_at + make_interval(secs => duration_seconds)
where status = 'active' and ends_at is null and started_at is not null;

alter table public.quiz_sessions
  alter column duration_seconds set not null;

alter table public.quiz_sessions
  drop constraint if exists quiz_sessions_duration_range;
alter table public.quiz_sessions
  add constraint quiz_sessions_duration_range
  check (duration_seconds between 30 and 14400);

alter table public.session_participants
  add column if not exists question_order integer[],
  add column if not exists submitted_at   timestamptz;

-- Existing participants keep the original order.
update public.session_participants p
set question_order = (
  select array_agg(g order by g)
  from generate_series(0, s.total_questions - 1) g
)
from public.quiz_sessions s
where s.id = p.session_id and p.question_order is null;

-- Participants of finished sessions are already final.
update public.session_participants p
set submitted_at = coalesce(s.ended_at, now())
from public.quiz_sessions s
where s.id = p.session_id
  and s.status in ('completed', 'cancelled')
  and p.submitted_at is null;

alter table public.session_participants
  alter column question_order set not null;

alter table public.session_answers
  alter column is_correct drop not null;

alter table public.session_answers
  add column if not exists updated_at timestamptz not null default now();

-- ------------------------------------------------------------
-- 2. Remove teacher-advanced RPCs (replaced below)
-- ------------------------------------------------------------

drop function if exists public.next_live_question(uuid, integer);
drop function if exists public.submit_live_answer(uuid, integer, integer);
drop function if exists public.create_live_session(uuid, uuid);

-- ------------------------------------------------------------
-- 3. Internal helpers (not callable by clients)
-- ------------------------------------------------------------

-- Scores one participant from their saved answers and locks their attempt.
-- Idempotent: an already submitted participant is left unchanged.
-- Callers must hold a lock on the session row.
create or replace function public.finalize_live_participant(
  p_session_id uuid,
  p_student_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1
  from public.session_participants
  where session_id = p_session_id
    and student_id = p_student_id
    and submitted_at is null
  for update;

  if not found then
    return;
  end if;

  update public.session_answers a
  set is_correct = (a.selected_option = q.correct_answer)
  from public.session_questions q
  where a.session_id = p_session_id
    and a.student_id = p_student_id
    and q.session_id = a.session_id
    and q.position   = a.question_position;

  update public.session_participants p
  set answered_count = c.answered,
      correct_count  = c.correct,
      score          = c.correct,
      submitted_at   = clock_timestamp()
  from (
    select count(*)::integer                                as answered,
           count(*) filter (where is_correct)::integer      as correct
    from public.session_answers
    where session_id = p_session_id and student_id = p_student_id
  ) c
  where p.session_id = p_session_id and p.student_id = p_student_id;
end;
$$;

-- Finalizes every remaining participant and completes the session.
-- Idempotent. Callers must hold a FOR UPDATE lock on the session row.
create or replace function public.finalize_live_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student uuid;
begin
  for v_student in
    select student_id
    from public.session_participants
    where session_id = p_session_id and submitted_at is null
  loop
    perform public.finalize_live_participant(p_session_id, v_student);
  end loop;

  update public.quiz_sessions
  set status      = 'completed',
      ended_at    = least(clock_timestamp(), coalesce(ends_at, clock_timestamp())),
      ends_at     = least(coalesce(ends_at, clock_timestamp()), clock_timestamp()),
      activity_at = clock_timestamp()
  where id = p_session_id and status = 'active';
end;
$$;

-- Completes an active session whose deadline (+2 s grace) has passed.
create or replace function public.complete_live_session_if_expired(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.quiz_sessions
    where id = p_session_id
      and status = 'active'
      and ends_at + interval '2 seconds' < clock_timestamp()
  ) then
    perform 1 from public.quiz_sessions where id = p_session_id for update;
    -- Re-check under the lock (another request may have completed it).
    if exists (
      select 1 from public.quiz_sessions
      where id = p_session_id and status = 'active'
    ) then
      perform public.finalize_live_session(p_session_id);
    end if;
  end if;
end;
$$;

revoke all on function public.finalize_live_participant(uuid, uuid)     from public, anon, authenticated;
revoke all on function public.finalize_live_session(uuid)               from public, anon, authenticated;
revoke all on function public.complete_live_session_if_expired(uuid)    from public, anon, authenticated;

-- ------------------------------------------------------------
-- 4. Teacher RPCs
-- ------------------------------------------------------------

-- Creates a session with a question snapshot and an overall duration
-- (default: questions x time per question). Reuses an existing WAITING
-- session for the same quiz + classroom (updating its duration).
create or replace function public.create_live_session(
  p_quiz_id          uuid,
  p_classroom_id     uuid default null,
  p_duration_seconds integer default null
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
  v_duration   integer;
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

  v_duration := coalesce(
    p_duration_seconds,
    least(greatest(v_count * v_time, 30), 14400)
  );
  if v_duration < 30 or v_duration > 14400 then
    raise exception 'Duration must be between 30 seconds and 4 hours.' using errcode = '22023';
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
    update public.quiz_sessions
    set duration_seconds = v_duration
    where id = v_session_id;
    return v_session_id;
  end if;

  for attempt in 1..10 loop
    begin
      insert into public.quiz_sessions
        (teacher_id, quiz_id, quiz_title, classroom_id, mode, room_code,
         total_questions, time_per_question, duration_seconds)
      values
        (v_uid, p_quiz_id, v_title, p_classroom_id,
         case when p_classroom_id is null then 'open' else 'classroom' end,
         public.generate_room_code(), v_count, v_time, v_duration)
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

-- waiting -> active with one common server deadline for every participant.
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
  set status      = 'active',
      started_at  = now(),
      ends_at     = now() + make_interval(secs => duration_seconds),
      activity_at = now()
  where id = p_session_id
    and teacher_id = auth.uid()
    and status = 'waiting';

  if not found then
    raise exception 'This session has already started or ended.' using errcode = '22023';
  end if;
end;
$$;

-- waiting -> cancelled; active -> every remaining participant is finalized
-- from their latest saved answers and the session completes.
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
    set status = 'cancelled', ended_at = now(), activity_at = now()
    where id = p_session_id;
    return 'cancelled';
  elsif v_session.status = 'active' then
    perform public.finalize_live_session(p_session_id);
    return 'completed';
  end if;

  return v_session.status;
end;
$$;

-- ------------------------------------------------------------
-- 5. Student RPCs
-- ------------------------------------------------------------

-- Join by room code; rejoining resumes. A randomized question order is
-- generated once on the server and persisted for this participant.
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

  insert into public.session_participants
    (session_id, student_id, display_name, question_order)
  values (
    v_session.id,
    v_uid,
    coalesce(nullif(btrim(v_name), ''), 'Student'),
    (select array_agg(q.position order by random())
     from public.session_questions q
     where q.session_id = v_session.id)
  )
  on conflict (session_id, student_id) do nothing;

  return v_session.id;
end;
$$;

-- Saves (or clears, when p_selected is NULL) the answer to one question.
-- Allowed only while the session is active, before the deadline, and before
-- the participant's final submission. Correctness is NOT evaluated here.
-- Returns the participant's answered-question count.
create or replace function public.save_live_answer(
  p_session_id uuid,
  p_position   integer,
  p_selected   integer
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_session public.quiz_sessions;
  v_part    public.session_participants;
  v_count   integer;
begin
  if v_uid is null or not public.is_student() then
    raise exception 'Only students can answer questions.' using errcode = '42501';
  end if;

  -- Share lock: waits for a concurrent end/finalize to finish.
  select * into v_session
  from public.quiz_sessions
  where id = p_session_id
  for share;

  if not found then
    raise exception 'You have not joined this quiz.' using errcode = '42501';
  end if;

  -- Row lock serializes this student's concurrent saves and submission.
  select * into v_part
  from public.session_participants
  where session_id = p_session_id and student_id = v_uid
  for update;

  if not found then
    raise exception 'You have not joined this quiz.' using errcode = '42501';
  end if;

  if v_session.status <> 'active' then
    raise exception 'This assessment is not accepting answers.' using errcode = '22023';
  end if;

  if v_part.submitted_at is not null then
    raise exception 'You have already submitted this assessment.' using errcode = '22023';
  end if;

  if clock_timestamp() > v_session.ends_at + interval '2 seconds' then
    raise exception 'Time is up. Your answers have been locked.' using errcode = '22023';
  end if;

  if p_position is null or not (p_position = any (v_part.question_order)) then
    raise exception 'Invalid question.' using errcode = '22023';
  end if;

  if p_selected is null then
    delete from public.session_answers
    where session_id = p_session_id
      and student_id = v_uid
      and question_position = p_position;
  else
    if p_selected < 0 or p_selected > 3 then
      raise exception 'Invalid option.' using errcode = '22023';
    end if;

    insert into public.session_answers
      (session_id, student_id, question_position, selected_option, is_correct, updated_at)
    values
      (p_session_id, v_uid, p_position, p_selected, null, clock_timestamp())
    on conflict (session_id, student_id, question_position)
    do update set selected_option = excluded.selected_option,
                  is_correct      = null,
                  updated_at      = excluded.updated_at;
  end if;

  select count(*)::integer into v_count
  from public.session_answers
  where session_id = p_session_id and student_id = v_uid;

  if v_count <> v_part.answered_count then
    update public.session_participants
    set answered_count = v_count
    where session_id = p_session_id and student_id = v_uid;
  end if;

  return v_count;
end;
$$;

-- Final submission: locks every answer and scores the attempt. Idempotent.
-- Completes the session once every participant has submitted.
create or replace function public.submit_live_assessment(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_session public.quiz_sessions;
  v_part    public.session_participants;
begin
  if v_uid is null or not public.is_student() then
    raise exception 'Only students can submit assessments.' using errcode = '42501';
  end if;

  select * into v_session
  from public.quiz_sessions
  where id = p_session_id
  for update;

  if not found or not exists (
    select 1 from public.session_participants
    where session_id = p_session_id and student_id = v_uid
  ) then
    raise exception 'You have not joined this quiz.' using errcode = '42501';
  end if;

  if v_session.status = 'waiting' then
    raise exception 'The assessment has not started yet.' using errcode = '22023';
  elsif v_session.status = 'cancelled' then
    raise exception 'This session was cancelled.' using errcode = '22023';
  end if;

  if v_session.status = 'active' then
    perform public.finalize_live_participant(p_session_id, v_uid);

    update public.quiz_sessions
    set activity_at = clock_timestamp()
    where id = p_session_id;

    if not exists (
      select 1 from public.session_participants
      where session_id = p_session_id and submitted_at is null
    ) then
      perform public.finalize_live_session(p_session_id);
    end if;
  end if;

  select * into v_part
  from public.session_participants
  where session_id = p_session_id and student_id = v_uid;

  return jsonb_build_object(
    'score',           v_part.score,
    'answered_count',  v_part.answered_count,
    'total_questions', v_session.total_questions,
    'submitted_at',    v_part.submitted_at
  );
end;
$$;

-- The participant's questions in their own randomized order (no answer key)
-- plus their saved answers.
create or replace function public.get_live_assessment(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_session public.quiz_sessions;
  v_part    public.session_participants;
begin
  if v_uid is null or not public.is_student() then
    raise exception 'Only students can take assessments.' using errcode = '42501';
  end if;

  perform public.complete_live_session_if_expired(p_session_id);

  select * into v_session from public.quiz_sessions where id = p_session_id;

  select * into v_part
  from public.session_participants
  where session_id = p_session_id and student_id = v_uid;

  if v_session.id is null or v_part.student_id is null then
    raise exception 'Session not found.' using errcode = 'P0002';
  end if;

  if v_session.status = 'waiting' then
    raise exception 'The assessment has not started yet.' using errcode = '22023';
  end if;

  return jsonb_build_object(
    'questions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'position',      q.position,
          'number',        o.ord,
          'question_text', q.question_text,
          'options',       to_jsonb(q.options)
        )
        order by o.ord
      )
      from unnest(v_part.question_order) with ordinality as o(pos, ord)
      join public.session_questions q
        on q.session_id = p_session_id and q.position = o.pos
    ), '[]'::jsonb),
    'answers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'position', a.question_position,
        'selected_option', a.selected_option))
      from public.session_answers a
      where a.session_id = p_session_id and a.student_id = v_uid
    ), '[]'::jsonb),
    'submitted', v_part.submitted_at is not null
  );
end;
$$;

-- ------------------------------------------------------------
-- 6. Shared read RPCs (lazily finalize expired sessions)
-- ------------------------------------------------------------

create or replace function public.get_live_session_state(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_session  public.quiz_sessions;
  v_is_owner boolean;
  v_part     public.session_participants;
  v_result   jsonb;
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
    select * into v_part
    from public.session_participants
    where session_id = p_session_id and student_id = v_uid;
    if not found then
      raise exception 'Session not found.' using errcode = 'P0002';
    end if;
  end if;

  if v_session.status = 'active' then
    perform public.complete_live_session_if_expired(p_session_id);
    select * into v_session from public.quiz_sessions where id = p_session_id;
    if not v_is_owner then
      select * into v_part
      from public.session_participants
      where session_id = p_session_id and student_id = v_uid;
    end if;
  end if;

  v_result := jsonb_build_object(
    'id',                v_session.id,
    'quiz_title',        v_session.quiz_title,
    'teacher_name',      (select full_name from public.profiles where id = v_session.teacher_id),
    'mode',              v_session.mode,
    'classroom_name',    (select name from public.classrooms where id = v_session.classroom_id),
    'room_code',         v_session.room_code,
    'status',            v_session.status,
    'total_questions',   v_session.total_questions,
    'time_per_question', v_session.time_per_question,
    'duration_seconds',  v_session.duration_seconds,
    'started_at',        v_session.started_at,
    'ends_at',           v_session.ends_at,
    'server_now',        clock_timestamp(),
    'participant_count', (select count(*) from public.session_participants
                          where session_id = p_session_id),
    'submitted_count',   (select count(*) from public.session_participants
                          where session_id = p_session_id and submitted_at is not null),
    'is_owner',          v_is_owner
  );

  if not v_is_owner then
    v_result := v_result || jsonb_build_object(
      'my_submitted',      v_part.submitted_at is not null,
      'my_answered_count', v_part.answered_count,
      'my_score',          case when v_part.submitted_at is not null then v_part.score end
    );
  end if;

  return v_result;
end;
$$;

-- Live leaderboard. Scores appear only for finalized participants (no
-- per-answer correctness is ever exposed during the assessment); everyone
-- else shows answered-question progress. Equal scores share a rank.
create or replace function public.get_live_leaderboard(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_session  public.quiz_sessions;
  v_is_owner boolean;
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

  perform public.complete_live_session_if_expired(p_session_id);

  return coalesce((
    with board as (
      select
        p.student_id,
        p.display_name,
        p.answered_count,
        p.submitted_at is not null as submitted,
        case when p.submitted_at is not null then p.score end as score,
        case when p.submitted_at is not null
          then rank() over (
            partition by (p.submitted_at is not null)
            order by p.score desc)
        end as rank
      from public.session_participants p
      where p.session_id = p_session_id
    )
    select jsonb_agg(
      jsonb_build_object(
        'rank',           b.rank,
        'display_name',   b.display_name,
        'score',          b.score,
        'answered_count', b.answered_count,
        'submitted',      b.submitted,
        'is_me',          b.student_id = v_uid
      )
      order by b.submitted desc, b.score desc nulls last,
               b.answered_count desc, b.display_name
    )
    from board b
  ), '[]'::jsonb);
end;
$$;

-- Final results. Students: only after completion; others' names/scores/ranks
-- only, plus their own answer review (with explanations) after the session.
create or replace function public.get_session_results(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_session  public.quiz_sessions;
  v_is_owner boolean;
  v_board    jsonb;
  v_me       jsonb;
  v_review   jsonb;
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

  perform public.complete_live_session_if_expired(p_session_id);
  select * into v_session from public.quiz_sessions where id = p_session_id;

  if not v_is_owner and v_session.status <> 'completed' then
    raise exception 'Results will be available when the quiz ends.' using errcode = '22023';
  end if;

  with ranked as (
    select
      p.student_id,
      p.display_name,
      p.score,
      p.correct_count,
      p.answered_count - p.correct_count           as incorrect_count,
      v_session.total_questions - p.answered_count as unanswered_count,
      rank() over (order by p.score desc)          as rank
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

  -- Answer review for the student, in their own question order.
  if not v_is_owner and v_session.status = 'completed' then
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'number',          o.ord,
        'question_text',   q.question_text,
        'options',         to_jsonb(q.options),
        'correct_answer',  q.correct_answer,
        'explanation',     q.explanation,
        'selected_option', a.selected_option
      )
      order by o.ord
    ), '[]'::jsonb)
    into v_review
    from public.session_participants p
    cross join lateral unnest(p.question_order) with ordinality as o(pos, ord)
    join public.session_questions q
      on q.session_id = p_session_id and q.position = o.pos
    left join public.session_answers a
      on a.session_id = p_session_id
     and a.student_id = v_uid
     and a.question_position = o.pos
    where p.session_id = p_session_id and p.student_id = v_uid;
  end if;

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
    'me',                v_me,
    'review',            v_review
  );
end;
$$;

-- ------------------------------------------------------------
-- 7. Permissions
-- ------------------------------------------------------------

revoke all on function public.create_live_session(uuid, uuid, integer) from public, anon;
revoke all on function public.save_live_answer(uuid, integer, integer) from public, anon;
revoke all on function public.submit_live_assessment(uuid)             from public, anon;
revoke all on function public.get_live_assessment(uuid)                from public, anon;
revoke all on function public.get_live_leaderboard(uuid)               from public, anon;

grant execute on function public.create_live_session(uuid, uuid, integer) to authenticated;
grant execute on function public.save_live_answer(uuid, integer, integer) to authenticated;
grant execute on function public.submit_live_assessment(uuid)             to authenticated;
grant execute on function public.get_live_assessment(uuid)                to authenticated;
grant execute on function public.get_live_leaderboard(uuid)               to authenticated;

-- Existing grants on start/end/join/get_live_session_state/get_session_results
-- are kept by CREATE OR REPLACE.

commit;
