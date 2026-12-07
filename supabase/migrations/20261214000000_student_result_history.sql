-- Student result history with context, for the student Results, Home and
-- Classroom screens: topic and difficulty (strengths and focus areas),
-- classroom (per-classroom history) and time taken.
--
-- Same rows, ranking and privacy as get_my_live_results (the caller's own
-- completed sessions only); that function is left unchanged.
-- topic / difficulty are NULL when the teacher has since deleted the quiz;
-- classroom fields are NULL for open sessions or deleted classrooms.
-- Also adds get_my_classroom_live_sessions (see below).
-- Non-destructive: adds two read-only functions. No data or policy changes.

create or replace function public.get_my_result_history()
returns table (
  session_id         uuid,
  quiz_title         text,
  topic              text,
  difficulty         text,
  classroom_id       uuid,
  classroom_name     text,
  ended_at           timestamptz,
  score              integer,
  total_questions    integer,
  time_taken_seconds integer,
  rank               bigint,
  participant_count  bigint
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
    s.id,
    s.quiz_title,
    q.topic,
    q.difficulty,
    s.classroom_id,
    c.name,
    s.ended_at,
    me.score,
    s.total_questions,
    me.time_taken,
    (select count(*) + 1 from timed o
      where o.session_id = me.session_id
        and (o.score > me.score
             or (o.score = me.score
                 and coalesce(o.time_taken, 2147483647) < coalesce(me.time_taken, 2147483647)))),
    (select count(*) from timed o where o.session_id = me.session_id)
  from timed me
  join public.quiz_sessions s on s.id = me.session_id
  left join public.quizzes q on q.id = s.quiz_id
  left join public.classrooms c on c.id = s.classroom_id
  where me.student_id = (select auth.uid())
  order by s.ended_at desc nulls last;
$$;

revoke all on function public.get_my_result_history() from public, anon;
grant execute on function public.get_my_result_history() to authenticated;

-- ------------------------------------------------------------
-- Live quizzes in the caller's classrooms that they have not joined yet,
-- so students can join with one tap instead of asking for the room code.
-- Only classroom-mode sessions (members only) that are waiting or active
-- and not past their deadline. Read-only.
-- ------------------------------------------------------------
create or replace function public.get_my_classroom_live_sessions()
returns table (
  session_id      uuid,
  quiz_title      text,
  classroom_id    uuid,
  classroom_name  text,
  status          text,
  room_code       text,
  total_questions integer,
  ends_at         timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.quiz_title, s.classroom_id, c.name, s.status, s.room_code,
         s.total_questions, s.ends_at
  from public.quiz_sessions s
  join public.classrooms c on c.id = s.classroom_id
  join public.classroom_members m
    on m.classroom_id = s.classroom_id and m.student_id = (select auth.uid())
  where s.mode = 'classroom'
    and s.status in ('waiting', 'active')
    and (s.ends_at is null or s.ends_at > now())
    and not exists (
      select 1 from public.session_participants p
       where p.session_id = s.id and p.student_id = (select auth.uid())
    )
  order by s.created_at desc;
$$;

revoke all on function public.get_my_classroom_live_sessions() from public, anon;
grant execute on function public.get_my_classroom_live_sessions() to authenticated;
