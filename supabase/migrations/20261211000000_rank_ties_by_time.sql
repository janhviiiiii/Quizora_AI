-- Rank ties by time taken.
--
-- Ranking was by score only, so equal scores shared a rank. Now:
--   1. higher score first;
--   2. then less time taken (whole seconds, from the session start to the
--      student's submission, capped at the session deadline).
-- Students finalized automatically (deadline reached or teacher ended the
-- assessment) therefore count as having used the full available time.
-- Exactly equal score AND time still share a rank.
--
-- Also returns time_taken_seconds in the leaderboard and results.
-- Non-destructive: replaces three read functions; no data or policy changes.

-- Whole seconds a participant took. NULL when not submitted yet.
create or replace function public.live_time_taken_seconds(
  p_submitted_at timestamptz,
  p_started_at   timestamptz,
  p_ends_at      timestamptz
)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_submitted_at is null or p_started_at is null then null
    else greatest(0, floor(extract(epoch from (
      least(p_submitted_at, coalesce(p_ends_at, p_submitted_at)) - p_started_at
    )))::integer)
  end;
$$;

revoke all on function public.live_time_taken_seconds(timestamptz, timestamptz, timestamptz)
  from public, anon;
grant execute on function public.live_time_taken_seconds(timestamptz, timestamptz, timestamptz)
  to authenticated;

-- ------------------------------------------------------------
-- Live leaderboard
-- ------------------------------------------------------------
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
  -- Re-read: finalization may have changed ends_at.
  select * into v_session from public.quiz_sessions where id = p_session_id;

  return coalesce((
    with base as (
      select
        p.student_id,
        p.display_name,
        p.answered_count,
        p.submitted_at is not null as submitted,
        case when p.submitted_at is not null then p.score end as score,
        public.live_time_taken_seconds(p.submitted_at, v_session.started_at, v_session.ends_at)
          as time_taken
      from public.session_participants p
      where p.session_id = p_session_id
    ),
    board as (
      select b.*,
        case when b.submitted
          then rank() over (
            partition by b.submitted
            order by b.score desc, b.time_taken asc)
        end as rank
      from base b
    )
    select jsonb_agg(
      jsonb_build_object(
        'rank',               b.rank,
        'display_name',       b.display_name,
        'score',              b.score,
        'answered_count',     b.answered_count,
        'submitted',          b.submitted,
        'time_taken_seconds', b.time_taken,
        'is_me',              b.student_id = v_uid
      )
      order by b.submitted desc, b.rank nulls last,
               b.answered_count desc, b.display_name
    )
    from board b
  ), '[]'::jsonb);
end;
$$;

-- ------------------------------------------------------------
-- Final results
-- ------------------------------------------------------------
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

  with base as (
    select
      p.student_id,
      p.display_name,
      p.score,
      p.correct_count,
      p.answered_count - p.correct_count           as incorrect_count,
      v_session.total_questions - p.answered_count as unanswered_count,
      public.live_time_taken_seconds(p.submitted_at, v_session.started_at, v_session.ends_at)
        as time_taken
    from public.session_participants p
    where p.session_id = p_session_id
  ),
  ranked as (
    select b.*,
      rank() over (order by b.score desc, b.time_taken asc nulls last) as rank
    from base b
  )
  select
    coalesce(jsonb_agg(
      case when v_is_owner then
        jsonb_build_object(
          'rank', r.rank, 'display_name', r.display_name, 'score', r.score,
          'correct_count', r.correct_count, 'incorrect_count', r.incorrect_count,
          'unanswered_count', r.unanswered_count,
          'time_taken_seconds', r.time_taken, 'is_me', false)
      else
        jsonb_build_object(
          'rank', r.rank, 'display_name', r.display_name, 'score', r.score,
          'time_taken_seconds', r.time_taken, 'is_me', r.student_id = v_uid)
      end
      order by r.rank, r.display_name
    ), '[]'::jsonb),
    (select jsonb_build_object(
       'rank', m.rank, 'score', m.score, 'correct_count', m.correct_count,
       'incorrect_count', m.incorrect_count, 'unanswered_count', m.unanswered_count,
       'time_taken_seconds', m.time_taken)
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
-- Student's own results list (same ranking rule)
-- ------------------------------------------------------------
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
  with timed as (
    select
      p.session_id,
      p.student_id,
      p.score,
      public.live_time_taken_seconds(p.submitted_at, s.started_at, s.ends_at) as time_taken
    from public.session_participants p
    join public.quiz_sessions s on s.id = p.session_id
    where s.status = 'completed'
      and p.session_id in (
        select x.session_id from public.session_participants x
        where x.student_id = (select auth.uid())
      )
  )
  select
    s.id, s.quiz_title, s.ended_at, me.score, s.total_questions,
    (select count(*) + 1 from timed o
      where o.session_id = me.session_id
        and (o.score > me.score
             or (o.score = me.score
                 and coalesce(o.time_taken, 2147483647) < coalesce(me.time_taken, 2147483647)))),
    (select count(*) from timed o where o.session_id = me.session_id)
  from timed me
  join public.quiz_sessions s on s.id = me.session_id
  where me.student_id = (select auth.uid())
  order by s.ended_at desc nulls last;
$$;

revoke all on function public.get_live_leaderboard(uuid) from public, anon;
revoke all on function public.get_session_results(uuid)  from public, anon;
revoke all on function public.get_my_live_results()      from public, anon;
grant execute on function public.get_live_leaderboard(uuid) to authenticated;
grant execute on function public.get_session_results(uuid)  to authenticated;
grant execute on function public.get_my_live_results()      to authenticated;
