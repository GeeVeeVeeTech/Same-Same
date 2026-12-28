-- Bought hints: one row per store transaction, and the functions that credit
-- and refund them.
--
-- Who may do what:
--   - Only the server (the service role) reads or writes hint_purchases and
--     runs these functions. Clients have no access at all.
--   - A purchase is credited once. The (store, transaction_id) primary key is
--     what makes a repeated webhook harmless: the second insert does nothing
--     and no hints are added.
--   - The insert and the balance change are one transaction, so a purchase is
--     never recorded without its hints, or the other way round.

create table public.hint_purchases (
  store text not null,
  transaction_id text not null,
  -- Kept when the account is deleted, without the player.
  user_id uuid references public.profiles (id) on delete set null,
  product_id text not null,
  hints integer not null check (hints > 0),
  -- 'PRODUCTION' or 'SANDBOX' (TestFlight and test accounts).
  environment text not null,
  -- The id of the webhook event that reported it.
  event_id text,
  created_at timestamptz not null default now(),
  refunded_at timestamptz,
  primary key (store, transaction_id)
);

create index hint_purchases_user_id_idx on public.hint_purchases (user_id);

alter table public.hint_purchases enable row level security;
-- No policies: with RLS on, that is no access for anon and authenticated.
revoke all on public.hint_purchases from anon, authenticated;

-- Records a purchase and adds its hints.
--   'credited'   the hints were added
--   'duplicate'  this transaction was credited before; nothing changed
--   'no_user'    there is no such player; nothing changed
create function public.credit_hint_purchase(
  p_user uuid,
  p_store text,
  p_transaction text,
  p_product text,
  p_hints integer,
  p_environment text,
  p_event text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_hints is null or p_hints < 1 or p_hints > 1000 then
    raise exception 'hints out of range';
  end if;
  -- Lock the player's row, so two purchases at once add up.
  perform 1 from public.profiles where id = p_user for update;
  if not found then
    return 'no_user';
  end if;

  insert into public.hint_purchases (store, transaction_id, user_id, product_id, hints, environment, event_id)
  values (p_store, p_transaction, p_user, p_product, p_hints, p_environment, p_event)
  on conflict (store, transaction_id) do nothing;
  if not found then
    return 'duplicate';
  end if;

  update public.profiles set hint_balance = hint_balance + p_hints where id = p_user;
  return 'credited';
end;
$$;

-- Takes back the hints of a refunded purchase, once. The balance stops at zero
-- when some were already spent.
--   'refunded'  the purchase was marked and the hints taken back
--   'unknown'   no such purchase, or it was refunded before; nothing changed
create function public.refund_hint_purchase(p_store text, p_transaction text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  who uuid;
  amount integer;
begin
  update public.hint_purchases
  set refunded_at = now()
  where store = p_store
    and transaction_id = p_transaction
    and refunded_at is null
  returning user_id, hints into who, amount;
  if not found then
    return 'unknown';
  end if;
  if who is not null then
    update public.profiles set hint_balance = greatest(hint_balance - amount, 0) where id = who;
  end if;
  return 'refunded';
end;
$$;

-- Earned hints stop at 99, but must never lower a balance that buying took above 99.
create or replace function public.grant_hints(p_user uuid, p_amount integer)
returns integer
language sql
security definer
set search_path = ''
as $$
  update public.profiles
  set hint_balance = greatest(hint_balance, least(hint_balance + p_amount, 99))
  where id = p_user
    and p_amount between 1 and 10
  returning hint_balance;
$$;

revoke all on function public.credit_hint_purchase(uuid, text, text, text, integer, text, text) from public, anon, authenticated;
revoke all on function public.refund_hint_purchase(text, text) from public, anon, authenticated;
grant execute on function public.credit_hint_purchase(uuid, text, text, text, integer, text, text) to service_role;
grant execute on function public.refund_hint_purchase(text, text) to service_role;
