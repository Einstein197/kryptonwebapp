-- Krypton Mini App: users + rewarded ad views
--
-- Access model: this app does not use Supabase Auth. The Next.js backend
-- validates Telegram initData itself and talks to Postgres with the
-- service_role key only (see lib/supabase/service.ts). RLS is enabled on
-- every table with NO policies for anon/authenticated, so the only way in
-- is the service role from trusted server code.

create table public.users (
  id                 uuid primary key default gen_random_uuid(),
  telegram_id        bigint not null unique,
  telegram_username  text,
  first_name         text not null default '',
  last_name          text,
  language_code      text,
  is_premium         boolean not null default false,
  photo_url          text,
  balance_sats       bigint not null default 0,
  created_at         timestamptz not null default now(),
  last_login_at      timestamptz not null default now()
);

comment on table public.users is 'Telegram Mini App users. telegram_id is the only stable identity Telegram provides.';
comment on column public.users.balance_sats is 'Reward balance accrued from watching ads, in satoshis. Payout mechanism/chain is not decided yet.';

alter table public.users enable row level security;

create table public.ad_views (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.users (id) on delete cascade,
  reward_sats bigint not null default 1,
  viewed_at   timestamptz not null default now()
);

comment on table public.ad_views is 'One row per rewarded AdsGram ad a user finished watching. Used for the history tab and the daily watch-limit check.';

create index ad_views_user_id_viewed_at_idx on public.ad_views (user_id, viewed_at desc);

alter table public.ad_views enable row level security;

-- Atomic grant: watch-limit check + ad_views insert + balance credit happen
-- inside one row-locked transaction, so two concurrent AdsGram reward
-- callbacks for the same user can never push the daily count past the
-- limit (the `for update` below serializes them).
create or replace function public.grant_ad_reward(
  p_telegram_id bigint,
  p_reward_sats bigint default 1,
  p_daily_limit integer default 10
)
returns table (ok boolean, reason text, balance_sats bigint, views_today integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_balance bigint;
  v_today_count integer;
begin
  select u.id, u.balance_sats into v_user_id, v_balance
  from public.users u
  where u.telegram_id = p_telegram_id
  for update;

  if v_user_id is null then
    return query select false, 'user_not_found', null::bigint, null::integer;
    return;
  end if;

  select count(*) into v_today_count
  from public.ad_views av
  where av.user_id = v_user_id
    and av.viewed_at >= date_trunc('day', now())
    and av.viewed_at < date_trunc('day', now()) + interval '1 day';

  if v_today_count >= p_daily_limit then
    return query select false, 'daily_limit_reached', v_balance, v_today_count;
    return;
  end if;

  insert into public.ad_views (user_id, reward_sats) values (v_user_id, p_reward_sats);

  update public.users
  set balance_sats = balance_sats + p_reward_sats
  where id = v_user_id
  returning balance_sats into v_balance;

  return query select true, 'ok', v_balance, v_today_count + 1;
end;
$$;

comment on function public.grant_ad_reward is 'Server-only (service_role). Grants the reward for one finished AdsGram view, enforcing the daily watch limit atomically.';

-- This function must only ever run as the service_role Postgres role
-- (called from the Next.js server with the service_role key). Revoke the
-- default PUBLIC execute grant so it is not reachable via the PostgREST
-- RPC endpoint with the anon/authenticated (publishable-key) client.
revoke all on function public.grant_ad_reward(bigint, bigint, integer) from public, anon, authenticated;
