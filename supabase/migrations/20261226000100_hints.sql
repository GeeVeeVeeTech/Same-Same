-- Hints: a player spends one to have an example answer filled in.
--
-- Who may do what:
--   - hint_balance is still written only by the server (the service role).
--     Clients have no UPDATE right on it and cannot run these functions.
--   - Every new player starts with 3. Players who signed up before this
--     migration get the same 3.
--   - spend_hint takes one hint, and only when there is one to take. The check
--     and the change are one statement, so two requests at once cannot spend
--     the same hint.
--   - grant_hints adds hints (one for each scored Daily Letter), up to 99.

alter table public.profiles alter column hint_balance set default 3;

update public.profiles set hint_balance = hint_balance + 3;

comment on column public.profiles.hint_balance is
  'Hints the player can spend. Starts at 3. Written only server-side (service role), through spend_hint and grant_hints.';

-- The balance after spending, or null when the player has none (or does not exist).
create function public.spend_hint(p_user uuid)
returns integer
language sql
security definer
set search_path = ''
as $$
  update public.profiles
  set hint_balance = hint_balance - 1
  where id = p_user
    and hint_balance > 0
  returning hint_balance;
$$;

-- The balance after adding p_amount (1 to 10 at a time), or null when nothing changed.
create function public.grant_hints(p_user uuid, p_amount integer)
returns integer
language sql
security definer
set search_path = ''
as $$
  update public.profiles
  set hint_balance = least(hint_balance + p_amount, 99)
  where id = p_user
    and p_amount between 1 and 10
  returning hint_balance;
$$;

revoke all on function public.spend_hint(uuid) from public, anon, authenticated;
revoke all on function public.grant_hints(uuid, integer) from public, anon, authenticated;
grant execute on function public.spend_hint(uuid) to service_role;
grant execute on function public.grant_hints(uuid, integer) to service_role;
