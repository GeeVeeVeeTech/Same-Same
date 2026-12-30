-- Turn-based multiplayer: matches against random opponents.
--
-- A match has 2 to 4 seats, one letter and one set of categories. It waits a
-- short time for players, then everyone in it plays the same round on their own
-- time; when all have played, the server compares the answers. The rules and
-- the deadlines are in src/server/matches.ts.
--
-- Who may do what:
--   - Only the server (the service role, through the app's API routes) reads
--     or writes these tables and runs these functions. Clients have no access
--     at all: the letter and the categories must stay hidden until a player
--     starts, and other players' answers until the match is finished.
--   - join_match seats a player. Finding a waiting match and taking a seat in
--     it happen in one transaction, so two players cannot take the same seat
--     and a match never gets more players than it has seats.
--   - close_match ends a match and stores the scores once. A second call does
--     nothing.

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  size smallint not null check (size between 2 and 4),
  letter text not null check (letter ~ '^[A-Z]$'),
  -- Ids from the category bank, in the order they are shown.
  category_ids jsonb not null check (jsonb_typeof(category_ids) = 'array'),
  -- open: still has seats.  full: every seat taken.  finished: scored.
  -- cancelled: nobody else joined in time.
  status text not null default 'open' check (status in ('open', 'full', 'finished', 'cancelled')),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

-- Finding the oldest waiting match of a size.
create index matches_open_idx on public.matches (size, created_at) where status = 'open';

create table public.match_players (
  match_id uuid not null references public.matches (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  seat smallint not null check (seat between 1 and 4),
  joined_at timestamptz not null default now(),
  -- When the player was shown the round.
  started_at timestamptz,
  submitted_at timestamptz,
  -- [{ categoryId, text, key, accepted }], one per category. Null until submitted.
  answers jsonb,
  -- Set when the match is finished.
  score integer check (score >= 0),
  rank integer check (rank >= 1),
  primary key (match_id, user_id),
  constraint match_players_seat_key unique (match_id, seat)
);

-- A player's matches, newest first.
create index match_players_user_idx on public.match_players (user_id, joined_at desc);

alter table public.matches enable row level security;
alter table public.match_players enable row level security;

-- No policies: with row level security on, that means no client access.
revoke all on public.matches from anon, authenticated;
revoke all on public.match_players from anon, authenticated;

-- Seats p_user in a match of p_size and returns the match id.
--   1. A match of that size they are in and have not played yet: that one.
--   2. Otherwise the oldest waiting match of that size opened after
--      p_fill_after that they are not in.
--   3. Otherwise a new match with p_letter and p_category_ids.
create function public.join_match(p_user uuid, p_size integer, p_letter text, p_category_ids jsonb, p_fill_after timestamptz)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match uuid;
  v_seat integer;
  v_taken integer;
begin
  if p_size not between 2 and 4 then
    raise exception 'size must be 2 to 4';
  end if;

  -- One join at a time for a player, so two requests cannot seat them twice.
  perform pg_advisory_xact_lock(hashtextextended('join_match:' || p_user::text, 0));

  select m.id into v_match
  from public.matches m
  join public.match_players mp on mp.match_id = m.id
  where mp.user_id = p_user
    and mp.submitted_at is null
    and m.status = 'open'
    and m.size = p_size
    and m.created_at > p_fill_after
  order by m.created_at
  limit 1;
  if v_match is not null then
    return v_match;
  end if;

  -- The row lock keeps two players from taking the last seat; a match another
  -- join is working on is skipped.
  select m.id into v_match
  from public.matches m
  where m.status = 'open'
    and m.size = p_size
    and m.created_at > p_fill_after
    and not exists (select 1 from public.match_players mp where mp.match_id = m.id and mp.user_id = p_user)
  order by m.created_at
  limit 1
  for update of m skip locked;

  if v_match is null then
    insert into public.matches (size, letter, category_ids)
    values (p_size, p_letter, p_category_ids)
    returning id into v_match;
    insert into public.match_players (match_id, user_id, seat) values (v_match, p_user, 1);
    return v_match;
  end if;

  -- The lowest free seat. (A seat is free again when its player deleted their account.)
  select min(s) into v_seat
  from generate_series(1, p_size) as s
  where not exists (select 1 from public.match_players mp where mp.match_id = v_match and mp.seat = s);

  insert into public.match_players (match_id, user_id, seat) values (v_match, p_user, v_seat);

  select count(*) into v_taken from public.match_players where match_id = v_match;
  if v_taken >= p_size then
    update public.matches set status = 'full' where id = v_match;
  end if;
  return v_match;
end;
$$;

-- Ends a match. p_rows: [{ "user_id": uuid, "score": int, "rank": int }] (empty when cancelling).
-- True when this call ended it, false when it had already ended.
create function public.close_match(p_match uuid, p_status text, p_rows jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status not in ('finished', 'cancelled') then
    raise exception 'status must be finished or cancelled';
  end if;

  update public.matches
  set status = p_status,
      finished_at = now()
  where id = p_match
    and status in ('open', 'full');
  if not found then
    return false;
  end if;

  update public.match_players as mp
  set score = r.score,
      rank = r.rank
  from jsonb_to_recordset(p_rows) as r(user_id uuid, score integer, rank integer)
  where mp.match_id = p_match
    and mp.user_id = r.user_id;
  return true;
end;
$$;

revoke all on function public.join_match(uuid, integer, text, jsonb, timestamptz) from public, anon, authenticated;
revoke all on function public.close_match(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.join_match(uuid, integer, text, jsonb, timestamptz) to service_role;
grant execute on function public.close_match(uuid, text, jsonb) to service_role;
