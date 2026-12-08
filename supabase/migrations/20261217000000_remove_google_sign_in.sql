-- Remove Google sign-in support (added in 20261216000000_google_sign_in.sql).
--
-- The app signs in with email and password only, so the one-time role chooser
-- for Google accounts is no longer needed.
--
-- Non-destructive for accounts: no users or profiles are deleted. Only the
-- role_confirmed flag (which nothing reads any more) is dropped.

-- Sign-up trigger without role_confirmed. Email sign-up sends full_name and
-- role (teacher/student) with the account, exactly as before.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 80),
    case when new.raw_user_meta_data ->> 'role' = 'teacher' then 'teacher' else 'student' end
  );

  return new;
end;
$$;

drop function if exists public.choose_my_role(text);

alter table public.profiles
  drop column if exists role_confirmed;
