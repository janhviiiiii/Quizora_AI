-- ============================================================
-- Quizora AI - Notifications: "student joined your classroom"
-- Requires: 20261206000000_create_classrooms.sql
--
-- - Notifications are created ONLY by a database trigger when a row is
--   inserted into classroom_members. Clients cannot insert them.
-- - The recipient is always the teacher who owns that classroom.
-- - Each user can read, mark as read and delete only their own notifications.
-- - Added to Supabase Realtime so the bell updates live (RLS still applies).
-- ============================================================

begin;

create table public.notifications (
  id           uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  type         text not null check (type in ('student_joined')),
  title        text not null check (char_length(title) between 1 and 200),
  body         text not null default '' check (char_length(body) <= 500),
  classroom_id uuid references public.classrooms (id) on delete cascade,
  is_read      boolean not null default false,
  created_at   timestamptz not null default now()
);

create index notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc);

create index notifications_recipient_unread_idx
  on public.notifications (recipient_id)
  where not is_read;

-- ------------------------------------------------------------
-- Privileges and RLS
-- ------------------------------------------------------------
alter table public.notifications enable row level security;

revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
-- Clients may only flip is_read; no INSERT and no other column updates.
grant update (is_read) on public.notifications to authenticated;

create policy "Users can view own notifications"
  on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));

create policy "Users can mark own notifications as read"
  on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

create policy "Users can delete own notifications"
  on public.notifications for delete to authenticated
  using (recipient_id = (select auth.uid()));

-- ------------------------------------------------------------
-- Trigger: notify the classroom owner when a student joins
-- ------------------------------------------------------------
create or replace function public.notify_teacher_student_joined()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_teacher_id     uuid;
  v_classroom_name text;
  v_student_name   text;
begin
  select c.teacher_id, c.name
  into v_teacher_id, v_classroom_name
  from public.classrooms c
  where c.id = new.classroom_id;

  if v_teacher_id is null then
    return new;
  end if;

  select p.full_name into v_student_name
  from public.profiles p
  where p.id = new.student_id;

  insert into public.notifications (recipient_id, type, title, body, classroom_id)
  values (
    v_teacher_id,
    'student_joined',
    'New student joined',
    left(
      coalesce(nullif(btrim(v_student_name), ''), 'A student')
        || ' joined your classroom "' || v_classroom_name || '".',
      500
    ),
    new.classroom_id
  );

  return new;
end;
$$;

revoke all on function public.notify_teacher_student_joined() from public, anon, authenticated;

create trigger classroom_members_notify_teacher
  after insert on public.classroom_members
  for each row execute function public.notify_teacher_student_joined();

-- ------------------------------------------------------------
-- Realtime (only if the Supabase publication exists)
-- ------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'notifications'
     )
  then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

commit;
