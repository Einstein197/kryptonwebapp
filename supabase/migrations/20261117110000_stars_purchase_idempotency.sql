-- handleSuccessfulPayment had no guard against processing the same
-- Telegram webhook delivery twice (Telegram retries on timeout/non-2xx
-- responses), which could double-credit a reward for one real charge.
-- The fix atomically claims a purchase (pending -> processing) before
-- redeeming it, so a concurrent/retried delivery that loses the claim
-- is a safe no-op instead of a second redemption. Widen the status
-- check constraint to allow the new intermediate value.

alter table public.stars_purchases drop constraint stars_purchases_status_check;
alter table public.stars_purchases add constraint stars_purchases_status_check
  check (status in ('pending', 'processing', 'completed', 'failed'));
