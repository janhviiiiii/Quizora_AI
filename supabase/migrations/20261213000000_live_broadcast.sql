-- Live sessions over WebSockets (Supabase Realtime Broadcast).
--
-- Before: every student screen re-fetched the session and leaderboard every
-- 4 s (2 RPCs per student per 4 s), and the teacher used postgres_changes.
-- Now the database pushes small messages on a private channel per session:
--   topic  live:<session_id>
--   event  participant  one leaderboard row (join / answer / submit)
--   event  session      the session started, ended or changed
-- Clients merge "participant" rows locally without any request, and keep a
-- slow fallback refresh only for safety.
--
-- Privacy: same rules as get_live_leaderboard. Scores are sent only after a
-- student submits; rows are identified by an opaque per-session key, never
-- by the student's user id. Only the session's teacher and its participants
-- may listen (RLS on realtime.messages). Clients cannot send on these topics.
--
-- Non-destructive: adds functions, two triggers and one realtime policy, and
-- adds a "key" field to get_live_leaderboard's output. No data changes.

-- ------------------------------------------------------------
-- Opaque leaderboard row key (stable per session and student)
-- ------------------------------------------------------------
create or replace function public.live_participant_key(p_session_id uuid, p_student_id uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select md5(p_session_id::text || ':' || p_student_id::text);
$$;

revoke all on function public.live_participant_key(uuid, uuid) from public, anon;
grant execute on function public.live_participant_key(uuid, uuid) to authenticated;

-- ------------------------------------------------------------
-- Who may listen on live:<session_id>
-- ------------------------------------------------------------
create or replace function public.can_listen_live_channel(p_topic text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null
     or p_topic is null
     or p_topic !~ '^live:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return false;
  end if;
  v_id := substring(p_topic from 6)::uuid;

  return exists (
           select 1 from public.quiz_sessions s
            where s.id = v_id and s.teacher_id = v_uid)
      or exists (
           select 1 from public.session_participants p
            where p.session_id = v_id and p.student_id = v_uid);
end;
$$;

revoke all on function public.can_listen_live_channel(text) from public, anon;
grant execute on function public.can_listen_live_channel(text) to authenticated;

drop policy if exists "live session listeners" on realtime.messages;
create policy "live session listeners"
  on realtime.messages
  for select
  to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and realtime.topic() like 'live:%'
    and public.can_listen_live_channel(realtime.topic())
  );
-- No INSERT policy: clients cannot broadcast on live:* topics; only the
-- triggers below (running as the table owner) send messages.

-- ------------------------------------------------------------
-- Push a leaderboard row when a participant joins / answers / submits
-- ------------------------------------------------------------
create or replace function public.broadcast_live_participant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session   public.quiz_sessions;
  v_submitted boolean := new.submitted_at is not null;
begin
  if tg_op = 'UPDATE'
     and new.answered_count is not distinct from old.answered_count
     and new.score is not distinct from old.score
     and new.submitted_at is not distinct from old.submitted_at
     and new.display_name is not distinct from old.display_name then
    return null;
  end if;

  -- A broadcast failure must never block saving an answer or a submission.
  begin
    select * into v_session from public.quiz_sessions where id = new.session_id;

    perform realtime.send(
      jsonb_build_object(
        'key',                public.live_participant_key(new.session_id, new.student_id),
        'display_name',       new.display_name,
        'answered_count',     new.answered_count,
        'submitted',          v_submitted,
        'score',              case when v_submitted then new.score end,
        'time_taken_seconds', public.live_time_taken_seconds(
                                new.submitted_at, v_session.started_at, v_session.ends_at)
      ),
      'participant',
      'live:' || new.session_id::text,
      true
    );
  exception when others then
    raise warning 'live broadcast failed: %', sqlerrm;
  end;

  return null;
end;
$$;

revoke all on function public.broadcast_live_participant() from public, anon, authenticated;

drop trigger if exists session_participants_broadcast on public.session_participants;
create trigger session_participants_broadcast
  after insert or update on public.session_participants
  for each row execute function public.broadcast_live_participant();

-- ------------------------------------------------------------
-- Push a signal when the session's state changes (start / end / extend)
-- ------------------------------------------------------------
create or replace function public.broadcast_live_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is not distinct from old.status
     and new.started_at is not distinct from old.started_at
     and new.ends_at is not distinct from old.ends_at then
    return null;
  end if;

  begin
    perform realtime.send(
      jsonb_build_object('status', new.status),
      'session',
      'live:' || new.id::text,
      true
    );
  exception when others then
    raise warning 'live broadcast failed: %', sqlerrm;
  end;

  return null;
end;
$$;

revoke all on function public.broadcast_live_session() from public, anon, authenticated;

drop trigger if exists quiz_sessions_broadcast on public.quiz_sessions;
create trigger quiz_sessions_broadcast
  after update on public.quiz_sessions
  for each row execute function public.broadcast_live_session();

-- ------------------------------------------------------------
-- Leaderboard: same as before, plus the row "key" used by broadcasts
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
        'key',                public.live_participant_key(p_session_id, b.student_id),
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
