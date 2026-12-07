-- AI quota: don't charge a user's daily allowance when Google fails.
--
-- A Gemini 5xx (e.g. 503 "model overloaded"), a timeout or a network error
-- is not the user's fault, so that attempt is marked "refunded" and no
-- longer counts toward the teacher/student daily limit.
--
-- Free-quota protection is unchanged:
--   * refunded attempts STILL count toward the global daily and per-minute
--     caps (Google may count them), so the 400/day ceiling still holds;
--   * the 30 s per-user cooldown and one-at-a-time rule still apply;
--   * the Edge Function also pauses all AI calls briefly after a Gemini 5xx,
--     so nobody keeps retrying an overloaded model.
-- Attempts stuck "pending" (function crashed) are refunded too.
--
-- Non-destructive: adds one column (default false) and replaces three
-- functions with the same signatures. No existing rows are changed.

alter table public.ai_generation_log
  add column if not exists refunded boolean not null default false;

create or replace function public.ai_reserve_generation(
  p_user_id      uuid,
  p_request_hash text,
  p_count        integer,
  p_allow_reuse  boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg        public.ai_quota_config;
  v_role       text;
  v_day        date := public.ai_quota_day(now());
  v_resets     timestamptz := public.ai_quota_resets_at(now());
  v_limit      integer;
  v_used       integer;
  v_global     integer;
  v_minute     integer;
  v_last       timestamptz;
  v_cached     jsonb;
  v_id         uuid;
  v_base       jsonb;
begin
  -- Serialise all reservations so concurrent requests cannot overshoot a limit.
  perform pg_advisory_xact_lock(hashtext('quizora_ai_generation_quota'));

  select role into v_role from public.profiles where id = p_user_id;
  if v_role is null or v_role not in ('teacher', 'student') then
    return jsonb_build_object('outcome', 'invalid');
  end if;

  select * into v_cfg from public.ai_quota_config where id = 1;
  if not found then
    insert into public.ai_quota_config (id) values (1) on conflict (id) do nothing;
    select * into v_cfg from public.ai_quota_config where id = 1;
  end if;

  -- Calls stuck "pending" (e.g. the function crashed) still count, as failed.
  update public.ai_generation_log
     set status = 'failed', error_code = 'abandoned', refunded = true, finished_at = now()
   where status = 'pending' and created_at < now() - interval '2 minutes';

  v_limit := case when v_role = 'teacher' then v_cfg.teacher_daily_limit
                  else v_cfg.student_daily_limit end;

  select count(*) into v_used
    from public.ai_generation_log
   where user_id = p_user_id and quota_day = v_day and not refunded;

  v_base := jsonb_build_object(
    'used', v_used,
    'limit', v_limit,
    'remaining', greatest(v_limit - v_used, 0),
    'resets_at', v_resets
  );

  if p_count is null or p_count < 1 or p_count > v_cfg.max_questions then
    return v_base || jsonb_build_object('outcome', 'invalid');
  end if;

  -- Reuse an identical successful request from today: no Gemini call, no credit.
  if p_allow_reuse then
    select result into v_cached
      from public.ai_generation_log
     where user_id = p_user_id
       and request_hash = p_request_hash
       and quota_day = v_day
       and status = 'succeeded'
       and result is not null
     order by created_at desc
     limit 1;
    if v_cached is not null then
      return v_base || jsonb_build_object('outcome', 'cached', 'result', v_cached);
    end if;
  end if;

  -- One generation at a time per user (duplicate / concurrent requests).
  if exists (
    select 1 from public.ai_generation_log
     where user_id = p_user_id and status = 'pending'
  ) then
    return v_base || jsonb_build_object('outcome', 'busy');
  end if;

  select max(created_at) into v_last
    from public.ai_generation_log where user_id = p_user_id;
  if v_last is not null and v_last > now() - make_interval(secs => v_cfg.cooldown_seconds) then
    return v_base || jsonb_build_object(
      'outcome', 'cooldown',
      'retry_after_seconds',
      ceil(extract(epoch from (v_last + make_interval(secs => v_cfg.cooldown_seconds) - now())))::int
    );
  end if;

  if v_used >= v_limit then
    return v_base || jsonb_build_object('outcome', 'user_limit');
  end if;

  if v_cfg.blocked_until is not null and v_cfg.blocked_until > now() then
    return v_base || jsonb_build_object(
      'outcome', 'blocked',
      'retry_after_seconds', ceil(extract(epoch from (v_cfg.blocked_until - now())))::int
    );
  end if;

  select count(*) into v_global
    from public.ai_generation_log where quota_day = v_day;

  -- Students may only use the capacity not reserved for teachers.
  if v_global >= v_cfg.global_daily_limit
     or (v_role = 'student'
         and v_global >= greatest(v_cfg.global_daily_limit - v_cfg.teacher_reserved, 0)) then
    return v_base || jsonb_build_object('outcome', 'global_limit');
  end if;

  select count(*) into v_minute
    from public.ai_generation_log where created_at > now() - interval '60 seconds';
  if v_minute >= v_cfg.global_per_minute_limit then
    return v_base || jsonb_build_object('outcome', 'busy_global', 'retry_after_seconds', 60);
  end if;

  insert into public.ai_generation_log (user_id, role, quota_day, request_hash, question_count)
  values (p_user_id, v_role, v_day, p_request_hash, p_count)
  returning id into v_id;

  return jsonb_build_object(
    'outcome', 'reserved',
    'generation_id', v_id,
    'used', v_used + 1,
    'limit', v_limit,
    'remaining', greatest(v_limit - v_used - 1, 0),
    'resets_at', v_resets
  );
end;
$$;

create or replace function public.ai_finish_generation(
  p_generation_id     uuid,
  p_status            text,
  p_error_code        text,
  p_prompt_tokens     integer,
  p_output_tokens     integer,
  p_thought_tokens    integer,
  p_total_tokens      integer,
  p_result            jsonb,
  p_block_seconds     integer,
  p_block_until_reset boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_until timestamptz;
begin
  if p_status not in ('succeeded', 'failed', 'rate_limited') then
    raise exception 'Invalid status' using errcode = '22023';
  end if;

  update public.ai_generation_log
     set status         = p_status,
         error_code     = left(p_error_code, 60),
         prompt_tokens  = p_prompt_tokens,
         output_tokens  = p_output_tokens,
         thought_tokens = p_thought_tokens,
         total_tokens   = p_total_tokens,
         result         = case when p_status = 'succeeded' then p_result end,
         refunded       = p_status = 'failed'
                          and (p_error_code in ('timeout', 'network')
                               or p_error_code ~ '^gemini_5[0-9][0-9]$'),
         finished_at    = now()
   where id = p_generation_id and status = 'pending';

  if coalesce(p_block_until_reset, false) then
    v_until := public.ai_quota_resets_at(now());
  elsif coalesce(p_block_seconds, 0) > 0 then
    v_until := now() + make_interval(secs => least(p_block_seconds, 3600));
  end if;

  if v_until is not null then
    update public.ai_quota_config
       set blocked_until = greatest(coalesce(blocked_until, v_until), v_until),
           updated_at = now()
     where id = 1;
  end if;
end;
$$;

create or replace function public.get_my_ai_quota()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_role   text;
  v_cfg    public.ai_quota_config;
  v_day    date := public.ai_quota_day(now());
  v_limit  integer;
  v_used   integer;
  v_last   timestamptz;
  v_wait   integer := 0;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select role into v_role from public.profiles where id = v_uid;
  select * into v_cfg from public.ai_quota_config where id = 1;

  v_limit := case when v_role = 'teacher' then coalesce(v_cfg.teacher_daily_limit, 5)
                  else coalesce(v_cfg.student_daily_limit, 2) end;

  select count(*) filter (where not refunded), max(created_at) into v_used, v_last
    from public.ai_generation_log
   where user_id = v_uid and quota_day = v_day;

  if v_last is not null then
    v_wait := greatest(
      ceil(extract(epoch from (v_last + make_interval(secs => coalesce(v_cfg.cooldown_seconds, 30)) - now())))::int,
      0
    );
  end if;

  return jsonb_build_object(
    'used', v_used,
    'limit', v_limit,
    'remaining', greatest(v_limit - v_used, 0),
    'resets_at', public.ai_quota_resets_at(now()),
    'cooldown_seconds', v_wait,
    'paused', v_cfg.blocked_until is not null and v_cfg.blocked_until > now()
  );
end;
$$;

