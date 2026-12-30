-- Push notifications for turn-based matches: "your match has begun" and
-- "results are in". The rules are in src/server/push.ts and src/server/matches.ts.
--
-- Who may do what: only the server (the service role, through the app's API
-- routes) reads or writes push_tokens. Clients have no access at all, so one
-- player cannot read another's token or send to it.

-- One row per install of the app on a phone. A token belongs to one player at a
-- time: registering it again moves it to the new player.
create table public.push_tokens (
  -- An Expo push token: ExponentPushToken[...]
  token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);

create index push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;

-- When each notification of a match was sent. Null until then. The server sets
-- one with "where it is null", so a notification goes out once however many
-- requests notice the match at the same moment.
alter table public.matches
  add column begun_notice_at timestamptz,
  add column finished_notice_at timestamptz;
