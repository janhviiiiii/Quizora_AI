-- Google sign-in support.
--
-- Email sign-up sends the chosen role (teacher/student) with the account, but
-- Google sign-in cannot. Until now such an account silently became a student.
-- This migration records whether the role was actually chosen and lets the
-- user pick it exactly once.
--
-- Non-destructive:
--   * existing profiles get role_confirmed = true (nothing changes for them);
--   * handle_new_user keeps its current behaviour for email sign-ups;
--   * roles still cannot be changed afterwards (profiles_prevent_role_change
--     is untouched, and choose_my_role only works while the role is unset).

alter table public.profiles
  add column if not exists role_confirmed boolean not null default true;

comment on column public.profiles.role_confirmed is
  'False until the user has chosen Teacher or Student (Google sign-ups choose after their first sign-in).';

-- Sign-up trigger: same as before, plus role_confirmed and the Google name.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := new.raw_user_meta_data ->> 'role';
begin
  insert into public.profiles (id, full_name, role, role_confirmed)
  values (
    new.id,
    -- Email sign-up sends full_name; Google provides full_name or name.
    left(btrim(coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      ''
    )), 80),
    case when v_role = 'teacher' then 'teacher' else 'student' end,
    coalesce(v_role in ('teacher', 'student'), false)
  );

  return new;
end;
$$;

-- Lets a signed-in user choose their role once (Google sign-ups).
create or replace function public.choose_my_role(p_role text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if p_role is null or p_role not in ('teacher', 'student') then
    raise exception 'Please choose Teacher or Student.' using errcode = '22023';
  end if;

  update public.profiles
     set role = p_role,
         role_confirmed = true
   where id = v_uid
     and role_confirmed = false;

  if not found then
    raise exception 'Your account role is already set and cannot be changed.' using errcode = '42501';
  end if;

  return p_role;
end;
$$;

revoke all on function public.choose_my_role(text) from public, anon;
grant execute on function public.choose_my_role(text) to authenticated;
