-- Phase 1: one profile row per signed-in user.
--
-- Who may do what:
--   - A signed-in user can read their own row and change display_name and
--     onboarding_completed_at on it. Nothing else.
--   - hint_balance is changed only by the server (the service role, which
--     bypasses RLS and these grants). Clients have no UPDATE right on it.
--   - Rows are created by a trigger when the auth user is created, and removed
--     with the auth user (on delete cascade). Clients cannot insert or delete.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  created_at timestamptz not null default now(),
  onboarding_completed_at timestamptz,
  hint_balance integer not null default 0 check (hint_balance >= 0)
);

comment on column public.profiles.hint_balance is
  'Hints the player can spend. Written only server-side (service role).';

alter table public.profiles enable row level security;

create policy "profiles: read own row"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy "profiles: update own row"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Column rights. RLS picks the rows; these pick the columns.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, onboarding_completed_at) on public.profiles to authenticated;

-- A profile for every new auth user. The name comes from the sign-in provider
-- when it gives one, otherwise "Player".
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  provided text := btrim(coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    ''
  ));
begin
  insert into public.profiles (id, display_name)
  values (new.id, case when provided = '' then 'Player' else left(provided, 40) end)
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
