-- Phase 3: the Daily Letter. One scored entry per player per UTC day.
--
-- Who may do what:
--   - Rows are written only by the server (the service role, through the app's
--     API routes), which works out every score itself. Clients have no INSERT,
--     UPDATE or DELETE right.
--   - A signed-in user can read their own rows. Other players' answers are not
--     readable; the leaderboard comes from the API route.

create table public.daily_scores (
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  -- The score when the entry was submitted, against the players so far.
  provisional_score integer not null check (provisional_score >= 0),
  -- Set by the day-end recompute, against everyone who played that day.
  final_score integer check (final_score >= 0),
  rank integer check (rank >= 1),
  streak_max integer not null default 0 check (streak_max >= 0),
  -- [{ categoryId, text, key, accepted, method, firstTry }], in the order answered.
  answers jsonb not null,
  created_at timestamptz not null default now(),
  constraint daily_scores_user_date_key unique (user_id, date)
);

create index daily_scores_date_idx on public.daily_scores (date);

alter table public.daily_scores enable row level security;

create policy "daily_scores: read own rows"
  on public.daily_scores for select
  to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.daily_scores from anon, authenticated;
grant select on public.daily_scores to authenticated;

-- Stores the day-end results in one statement.
-- p_rows: [{ "user_id": uuid, "final_score": int, "rank": int, "streak_max": int }]
create function public.apply_daily_finals(p_date date, p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed integer;
begin
  update public.daily_scores as d
  set final_score = r.final_score,
      rank = r.rank,
      streak_max = r.streak_max
  from jsonb_to_recordset(p_rows) as r(user_id uuid, final_score integer, rank integer, streak_max integer)
  where d.date = p_date
    and d.user_id = r.user_id;
  get diagnostics changed = row_count;
  return changed;
end;
$$;

revoke all on function public.apply_daily_finals(date, jsonb) from public, anon, authenticated;
grant execute on function public.apply_daily_finals(date, jsonb) to service_role;
