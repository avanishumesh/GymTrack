-- GymTrack v1 schema
-- Tables: allowed_emails, exercises, sets
-- Every table has RLS enabled. The app only ever uses the authenticated role
-- through Supabase Auth; no service-role key is used by the application.

-- ---------------------------------------------------------------------------
-- Allowlist (managed by the owner in the Supabase dashboard / SQL editor)
-- ---------------------------------------------------------------------------

create table public.allowed_emails (
  email text primary key,
  created_at timestamptz not null default now(),
  constraint allowed_emails_email_normalized
    check (email = lower(btrim(email)) and char_length(email) > 0)
);

comment on table public.allowed_emails is
  'Emails allowed to sign up for GymTrack. Managed by the owner in Supabase only.';

-- ---------------------------------------------------------------------------
-- Exercises
-- ---------------------------------------------------------------------------

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  muscle_group text not null,
  name text not null,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  constraint exercises_muscle_group_check check (
    muscle_group in (
      'Back', 'Chest', 'Shoulders', 'Arms', 'Abs',
      'Quads', 'Hamstrings', 'Glutes', 'Calves'
    )
  ),
  constraint exercises_name_check check (
    name = btrim(name) and char_length(name) between 1 and 60
  ),
  constraint exercises_id_user_unique unique (id, user_id)
);

comment on table public.exercises is
  'Per-user exercises. Removal archives an exercise; history is never silently deleted.';

create unique index exercises_user_active_name_unique
  on public.exercises (user_id, lower(name))
  where archived = false;

create index exercises_user_archived_idx
  on public.exercises (user_id, archived);

-- ---------------------------------------------------------------------------
-- Sets
-- ---------------------------------------------------------------------------

create table public.sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  exercise_id uuid not null,
  weight numeric not null,
  reps integer not null,
  logged_at timestamptz not null default clock_timestamp(),
  constraint sets_user_exercise_fk
    foreign key (exercise_id, user_id)
    references public.exercises (id, user_id)
    on delete restrict
    on update restrict,
  constraint sets_weight_check check (
    weight >= 0 and weight <= 99999.99 and weight = round(weight, 2)
  ),
  constraint sets_reps_check check (
    reps > 0 and reps <= 100000
  )
);

comment on table public.sets is
  'One row per set. Set numbers and volume are derived, never stored. logged_at is assigned by the database.';

create index sets_exercise_logged_at_idx
  on public.sets (exercise_id, logged_at, id);

create index sets_user_logged_at_idx
  on public.sets (user_id, logged_at);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.allowed_emails enable row level security;
alter table public.exercises enable row level security;
alter table public.sets enable row level security;

-- Start from no privileges for API roles, then grant only what the app needs.
revoke all on table public.allowed_emails from public, anon, authenticated;
revoke all on table public.exercises from public, anon, authenticated;
revoke all on table public.sets from public, anon, authenticated;

grant select, insert, update, delete on table public.exercises to authenticated;
grant select, insert, update, delete on table public.sets to authenticated;

-- The allowlist hook runs as supabase_auth_admin and needs read-only access to
-- allowed_emails. The app roles (anon, authenticated) have neither table grants
-- nor any policy, so they cannot read or edit the allowlist.
grant usage on schema public to supabase_auth_admin;
grant select on table public.allowed_emails to supabase_auth_admin;

create policy "allowed_emails_select_for_auth_hook"
  on public.allowed_emails
  for select
  to supabase_auth_admin
  using (true);

create policy "exercises_select_own"
  on public.exercises
  for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "exercises_insert_own"
  on public.exercises
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "exercises_update_own"
  on public.exercises
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "exercises_delete_own"
  on public.exercises
  for delete
  to authenticated
  using (user_id = (select auth.uid()));

create policy "sets_select_own"
  on public.sets
  for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "sets_insert_own"
  on public.sets
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "sets_update_own"
  on public.sets
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "sets_delete_own"
  on public.sets
  for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Before User Created auth hook: allowlist enforcement
-- ---------------------------------------------------------------------------

create or replace function public.hook_restrict_signup_to_allowlist(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  signup_email text;
begin
  signup_email := lower(btrim(coalesce(event -> 'user' ->> 'email', '')));

  if signup_email <> '' and exists (
    select 1
    from public.allowed_emails ae
    where ae.email = signup_email
  ) then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'This email is not on the GymTrack allowlist.'
    )
  );
end;
$$;

comment on function public.hook_restrict_signup_to_allowlist(jsonb) is
  'Supabase Auth Before User Created hook. Only emails in public.allowed_emails may create an account.';

revoke all on function public.hook_restrict_signup_to_allowlist(jsonb)
  from public, anon, authenticated;

grant execute on function public.hook_restrict_signup_to_allowlist(jsonb)
  to supabase_auth_admin;
