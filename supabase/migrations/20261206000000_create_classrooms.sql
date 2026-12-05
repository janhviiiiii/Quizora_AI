-- ============================================================
-- Quizora AI - Phase 2: Classrooms and memberships
-- Requires: 20261205000000 + 20261205010000 (is_teacher, role lock)
--
-- teacher (profiles) 1 ── * classrooms * ── * students (profiles)
--                               via classroom_members
--
-- Security model
-- - Teachers: full control of their own classrooms (RLS).
-- - Teachers see enrolled students only through get_classroom_students().
-- - Students: join only via join_classroom(code); list via get_my_classrooms();
--   may leave (delete their own membership row).
-- - Cross-table checks use SECURITY DEFINER helpers to avoid recursive RLS.
-- ============================================================

begin;

create extension if not exists pgcrypto with schema extensions;

-- ------------------------------------------------------------
-- 1. Tables
-- ------------------------------------------------------------

create table public.classrooms (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null default auth.uid()
                references public.profiles (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 100),
  subject     text check (subject is null or char_length(subject) <= 100),
  batch       text check (batch is null or char_length(batch) <= 100),
  join_code   text not null unique
                check (join_code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index classrooms_teacher_id_created_at_idx
  on public.classrooms (teacher_id, created_at desc);

create trigger classrooms_set_updated_at
  before update on public.classrooms
  for each row execute function public.set_quiz_updated_at();

create table public.classroom_members (
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  student_id   uuid not null references public.profiles (id) on delete cascade,
  joined_at    timestamptz not null default now(),
  primary key (classroom_id, student_id)
);

-- "My classrooms" lookup for students (PK already covers classroom_id).
create index classroom_members_student_id_idx
  on public.classroom_members (student_id);

-- ------------------------------------------------------------
-- 2. Helper functions (SECURITY DEFINER: bypass RLS, no recursion)
-- ------------------------------------------------------------

create or replace function public.is_student()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'student'
  );
$$;

create or replace function public.is_classroom_owner(p_classroom_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.classrooms
    where id = p_classroom_id and teacher_id = (select auth.uid())
  );
$$;

create or replace function public.is_classroom_member(p_classroom_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.classroom_members
    where classroom_id = p_classroom_id and student_id = (select auth.uid())
  );
$$;

create or replace function public.classroom_has_members(p_classroom_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.classroom_members where classroom_id = p_classroom_id
  );
$$;

-- 6 chars from a 32-symbol alphabet (no 0/O/1/I), cryptographically random.
-- 256 is divisible by 32, so byte % 32 has no bias.
create or replace function public.generate_classroom_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes    bytea := extensions.gen_random_bytes(6);
  v_code     text := '';
begin
  for i in 0..5 loop
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;
  return v_code;
end;
$$;

revoke all on function public.is_student()                    from public, anon;
revoke all on function public.is_classroom_owner(uuid)        from public, anon;
revoke all on function public.is_classroom_member(uuid)       from public, anon;
revoke all on function public.classroom_has_members(uuid)     from public, anon;
revoke all on function public.generate_classroom_code()       from public, anon;
grant execute on function public.is_student()                 to authenticated;
grant execute on function public.is_classroom_owner(uuid)     to authenticated;
grant execute on function public.is_classroom_member(uuid)    to authenticated;
grant execute on function public.classroom_has_members(uuid)  to authenticated;
grant execute on function public.generate_classroom_code()    to authenticated;

-- ------------------------------------------------------------
-- 3. Privileges and RLS
-- ------------------------------------------------------------

alter table public.classrooms        enable row level security;
alter table public.classroom_members enable row level security;

revoke all on public.classrooms, public.classroom_members from anon;
grant select, insert, update, delete on public.classrooms to authenticated;
-- No INSERT/UPDATE on memberships: students join only through join_classroom().
revoke all on public.classroom_members from authenticated;
grant select, delete on public.classroom_members to authenticated;

-- classrooms: teacher owns; members may read the classroom row.
create policy "Teachers can view own classrooms"
  on public.classrooms for select to authenticated
  using (teacher_id = (select auth.uid()));

create policy "Students can view joined classrooms"
  on public.classrooms for select to authenticated
  using (public.is_classroom_member(id));

create policy "Teachers can create own classrooms"
  on public.classrooms for insert to authenticated
  with check (teacher_id = (select auth.uid()) and (select public.is_teacher()));

create policy "Teachers can update own classrooms"
  on public.classrooms for update to authenticated
  using (teacher_id = (select auth.uid()) and (select public.is_teacher()))
  with check (teacher_id = (select auth.uid()) and (select public.is_teacher()));

-- Only empty classrooms can be deleted.
create policy "Teachers can delete own empty classrooms"
  on public.classrooms for delete to authenticated
  using (
    teacher_id = (select auth.uid())
    and (select public.is_teacher())
    and not public.classroom_has_members(id)
  );

-- classroom_members: teacher of the classroom, or the student themself.
create policy "Teachers and students can view memberships"
  on public.classroom_members for select to authenticated
  using (
    student_id = (select auth.uid())
    or public.is_classroom_owner(classroom_id)
  );

-- Teacher removes a student, or a student leaves.
create policy "Teachers can remove and students can leave"
  on public.classroom_members for delete to authenticated
  using (
    student_id = (select auth.uid())
    or public.is_classroom_owner(classroom_id)
  );

-- ------------------------------------------------------------
-- 4. RPCs
-- ------------------------------------------------------------

-- Teacher creates a classroom with a unique generated code.
-- SECURITY INVOKER: the INSERT policy above still applies.
create or replace function public.create_classroom(
  p_name    text,
  p_subject text default null,
  p_batch   text default null
)
returns public.classrooms
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.classrooms;
begin
  if (select auth.uid()) is null or not public.is_teacher() then
    raise exception 'Only teachers can create classrooms.' using errcode = '42501';
  end if;

  for attempt in 1..5 loop
    begin
      insert into public.classrooms (teacher_id, name, subject, batch, join_code)
      values (
        (select auth.uid()),
        btrim(p_name),
        nullif(btrim(coalesce(p_subject, '')), ''),
        nullif(btrim(coalesce(p_batch, '')), ''),
        public.generate_classroom_code()
      )
      returning * into v_row;
      return v_row;
    exception
      when unique_violation then
        -- Code collision: retry with a new code.
        if attempt = 5 then
          raise exception 'Could not generate a unique classroom code. Please try again.';
        end if;
    end;
  end loop;

  return v_row;
end;
$$;

-- Student joins a classroom by code. SECURITY DEFINER because students cannot
-- read classrooms they have not joined or insert memberships directly.
create or replace function public.join_classroom(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code         text;
  v_classroom_id uuid;
begin
  if (select auth.uid()) is null or not public.is_student() then
    raise exception 'Only students can join classrooms.' using errcode = '42501';
  end if;

  v_code := upper(regexp_replace(coalesce(p_code, ''), '[\s-]', '', 'g'));

  if v_code !~ '^[A-HJ-NP-Z2-9]{6}$' then
    raise exception 'Invalid classroom code.' using errcode = '22023';
  end if;

  select id into v_classroom_id
  from public.classrooms
  where join_code = v_code;

  if v_classroom_id is null then
    raise exception 'No classroom found with this code.' using errcode = 'P0002';
  end if;

  insert into public.classroom_members (classroom_id, student_id)
  values (v_classroom_id, (select auth.uid()))
  on conflict (classroom_id, student_id) do nothing;

  if not found then
    raise exception 'You have already joined this classroom.' using errcode = '23505';
  end if;

  return v_classroom_id;
end;
$$;

-- Student's classrooms with the teacher's name only (no other profile data).
create or replace function public.get_my_classrooms()
returns table (
  id           uuid,
  name         text,
  subject      text,
  batch        text,
  teacher_name text,
  joined_at    timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name, c.subject, c.batch, p.full_name, m.joined_at
  from public.classroom_members m
  join public.classrooms c on c.id = m.classroom_id
  join public.profiles   p on p.id = c.teacher_id
  where m.student_id = (select auth.uid())
  order by m.joined_at desc;
$$;

-- Teacher's view of enrolled students: id, name and join date only.
create or replace function public.get_classroom_students(p_classroom_id uuid)
returns table (
  student_id uuid,
  full_name  text,
  joined_at  timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_teacher() or not public.is_classroom_owner(p_classroom_id) then
    raise exception 'Classroom not found.' using errcode = 'P0002';
  end if;

  return query
    select m.student_id, p.full_name, m.joined_at
    from public.classroom_members m
    join public.profiles p on p.id = m.student_id
    where m.classroom_id = p_classroom_id
    order by p.full_name;
end;
$$;

revoke all on function public.create_classroom(text, text, text)    from public, anon;
revoke all on function public.join_classroom(text)                  from public, anon;
revoke all on function public.get_my_classrooms()                   from public, anon;
revoke all on function public.get_classroom_students(uuid)          from public, anon;
grant execute on function public.create_classroom(text, text, text) to authenticated;
grant execute on function public.join_classroom(text)               to authenticated;
grant execute on function public.get_my_classrooms()                to authenticated;
grant execute on function public.get_classroom_students(uuid)       to authenticated;

commit;
