-- Audit log for every Stars purchase attempt - created "pending" the
-- moment an invoice is requested, flipped to "completed"/"failed" when
-- the webhook processes the successful_payment. Two real problems this
-- fixes:
-- 1. The player has no record of what they bought - this becomes a
--    visible purchase history (Profile > Purchase History).
-- 2. If the webhook's effect-application step fails for any reason (a
--    player hit this during this exact migration's rollout: Telegram
--    charged them, but the tables/functions it needed weren't live
--    yet), there was previously no trace of it anywhere - a charge
--    that silently never got applied. Now it lands here as "failed"
--    with the error, so it can be found and manually credited instead
--    of just being lost.

create table public.stars_purchases (
  id                  bigint generated always as identity primary key,
  user_id             uuid not null references public.users (id) on delete cascade,
  product             text not null check (product in ('battle_pass', 'buy_coins', 'ad_boost')),
  action              text,
  stars_amount        integer not null,
  status              text not null default 'pending' check (status in ('pending', 'completed', 'failed')),
  payload             jsonb not null default '{}'::jsonb,
  telegram_charge_id  text,
  error               text,
  created_at          timestamptz not null default now(),
  completed_at        timestamptz
);
alter table public.stars_purchases enable row level security;
create index stars_purchases_user_idx on public.stars_purchases (user_id, created_at desc);
