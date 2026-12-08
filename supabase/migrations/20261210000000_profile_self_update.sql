-- Lets a signed-in user change their own display name (full_name) only.
-- profiles has no UPDATE policy; instead of opening the table to client
-- writes (which could touch other columns), expose one narrow RPC.
-- Non-destructive: adds a function, changes no data or policies.

create or replace function public.update_my_full_name(p_full_name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_name text := btrim(regexp_replace(coalesce(p_full_name, ''), '\s+', ' ', 'g'));
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Name must be between 2 and 80 characters.' using errcode = '22023';
  end if;

  update public.profiles set full_name = v_name where id = v_uid;
  if not found then
    raise exception 'Profile not found.' using errcode = 'P0002';
  end if;

  return v_name;
end;
$$;

revoke all on function public.update_my_full_name(text) from public, anon;
grant execute on function public.update_my_full_name(text) to authenticated;
