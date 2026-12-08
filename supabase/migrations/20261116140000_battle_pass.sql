-- Battle Pass: a 30-day Telegram Stars subscription (currency XTR,
-- subscription_period=2592000 - the only value Telegram currently
-- accepts) layered on top of a free+premium tier track. Tier progress
-- is a separate xp counter from the permanent farm `xp` - earned at the
-- same rate from the same actions, but never resets farm level/content
-- unlocks if a season is ever redefined later.

alter table public.farm_states add column battle_pass_xp bigint not null default 0;
alter table public.farm_states add column battle_pass_season smallint not null default 1;

create table public.battle_pass_subscriptions (
  user_id             uuid primary key references public.users (id) on delete cascade,
  status              text not null default 'none' check (status in ('none', 'active', 'cancelled', 'expired')),
  current_period_end  timestamptz,
  telegram_charge_id  text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
alter table public.battle_pass_subscriptions enable row level security;

create or replace function public.is_battle_pass_active(p_user_id uuid)
returns boolean
language sql security invoker set search_path = '' stable as $$
  select exists(
    select 1 from public.battle_pass_subscriptions
    where user_id = p_user_id and status = 'active' and current_period_end > now()
  );
$$;
revoke all on function public.is_battle_pass_active(uuid) from public, anon, authenticated;

create table public.battle_pass_tiers (
  tier                  integer primary key check (tier > 0),
  xp_required           bigint not null,
  free_reward_coins     bigint not null,
  premium_reward_coins  bigint not null
);
alter table public.battle_pass_tiers enable row level security;

-- v1: 60 tiers, flat 2,000 xp apart (cumulative battle_pass_xp, same
-- "sustainable forever" reasoning as the farm xp plateau), rewards
-- ramping gently and premium always exactly 2x free - first-draft
-- numbers, tunable after real play data like every other catalog here.
insert into public.battle_pass_tiers (tier, xp_required, free_reward_coins, premium_reward_coins)
select tier, tier * 2000, 50 + tier * 10, (50 + tier * 10) * 2
from generate_series(1, 60) as tier;

create table public.farm_battle_pass_claims (
  user_id          uuid not null references public.users (id) on delete cascade,
  tier             integer not null references public.battle_pass_tiers (tier),
  claimed_free     boolean not null default false,
  claimed_premium  boolean not null default false,
  primary key (user_id, tier)
);
alter table public.farm_battle_pass_claims enable row level security;

-- Claims whatever's newly available for this tier: the free reward if
-- not claimed yet, and the premium reward if subscribed *and* not
-- claimed yet - so claiming the free reward before subscribing doesn't
-- forfeit the premium one once you do subscribe later.
create or replace function public.claim_battle_pass_tier(p_user_id uuid, p_tier integer)
returns table (ok boolean, reason text, coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_tier public.battle_pass_tiers;
  v_claim public.farm_battle_pass_claims;
  v_is_subscribed boolean;
  v_reward bigint := 0;
  v_claimed_something boolean := false;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint; return;
  end if;

  select * into v_tier from public.battle_pass_tiers where tier = p_tier;
  if v_tier.tier is null then
    return query select false, 'unknown_tier', null::bigint; return;
  end if;

  if v_farm.battle_pass_xp < v_tier.xp_required then
    return query select false, 'not_ready', null::bigint; return;
  end if;

  v_is_subscribed := public.is_battle_pass_active(p_user_id);

  select * into v_claim from public.farm_battle_pass_claims where user_id = p_user_id and tier = p_tier for update;
  if v_claim.user_id is null then
    insert into public.farm_battle_pass_claims (user_id, tier) values (p_user_id, p_tier);
    v_claim.claimed_free := false;
    v_claim.claimed_premium := false;
  end if;

  if not v_claim.claimed_free then
    v_reward := v_reward + v_tier.free_reward_coins;
    v_claimed_something := true;
    update public.farm_battle_pass_claims set claimed_free = true where user_id = p_user_id and tier = p_tier;
  end if;

  if v_is_subscribed and not v_claim.claimed_premium then
    v_reward := v_reward + v_tier.premium_reward_coins;
    v_claimed_something := true;
    update public.farm_battle_pass_claims set claimed_premium = true where user_id = p_user_id and tier = p_tier;
  end if;

  if not v_claimed_something then
    return query select false, 'already_claimed', null::bigint; return;
  end if;

  update public.farm_states set coins = coins + v_reward, updated_at = now() where user_id = p_user_id;

  return query select true, 'ok', v_reward;
end;
$$;
revoke all on function public.claim_battle_pass_tier(uuid, integer) from public, anon, authenticated;

-- Wire battle_pass_xp into every action that already grants farm xp -
-- same amount, same moment, one extra column bump each.

create or replace function public.harvest_tile(p_user_id uuid, p_tile_index smallint)
returns table (ok boolean, reason text, quality text, coins bigint, xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_tile public.farm_tiles;
  v_crop public.crop_types;
  v_elapsed double precision;
  v_quality text;
  v_roll double precision;
  v_xp_gain bigint;
  v_new_xp bigint;
  v_new_level smallint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::text, null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_tile from public.farm_tiles where user_id = p_user_id and tile_index = p_tile_index for update;
  if v_tile.id is null or v_tile.crop_id is null then
    return query select false, 'tile_empty', null::text, null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_crop from public.crop_types where id = v_tile.crop_id;
  v_elapsed := greatest(0, extract(epoch from (now() - v_tile.planted_at)));

  if v_elapsed < v_crop.grow_seconds then
    return query select false, 'not_ready', null::text, null::bigint, null::bigint, null::smallint; return;
  end if;
  if v_tile.watered_at is null then
    return query select false, 'tile_dead', null::text, null::bigint, null::bigint, null::smallint; return;
  end if;

  -- Quality roll: normal 60% / good 25% / excellent 12% / golden 3%.
  -- Mirrors lib/farm/quality-roll.ts's weights (kept in sync manually -
  -- that module exists to unit-test the *shape* of this roll with an
  -- injectable RNG; this is the actual server-authoritative roll).
  v_roll := random();
  if v_roll < 0.60 then
    v_quality := 'normal'; v_xp_gain := v_crop.xp_reward;
  elsif v_roll < 0.85 then
    v_quality := 'good'; v_xp_gain := round(v_crop.xp_reward * 1.2);
  elsif v_roll < 0.97 then
    v_quality := 'excellent'; v_xp_gain := round(v_crop.xp_reward * 1.5);
  else
    v_quality := 'golden'; v_xp_gain := round(v_crop.xp_reward * 2.5);
  end if;

  delete from public.farm_tiles where id = v_tile.id;

  insert into public.farm_silo (user_id, crop_id, quality, quantity)
  values (p_user_id, v_crop.id, v_quality, 1)
  on conflict on constraint farm_silo_pkey do update set quantity = public.farm_silo.quantity + 1;

  v_new_xp := v_farm.xp + v_xp_gain;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;

  update public.farm_states
  set xp = v_new_xp,
      level = v_new_level,
      battle_pass_xp = battle_pass_xp + v_xp_gain,
      lifetime_harvests = lifetime_harvests + 1,
      has_golden_harvest = has_golden_harvest or (v_quality = 'golden'),
      updated_at = now()
  where user_id = p_user_id;

  perform public.bump_daily_challenge_progress(p_user_id, 'harvest');

  return query select true, 'ok', v_quality, v_farm.coins, v_new_xp, v_new_level;
end;
$$;
revoke all on function public.harvest_tile(uuid, smallint) from public, anon, authenticated;

create or replace function public.collect_animal(p_user_id uuid, p_animal_id bigint, p_keep boolean default false)
returns table (ok boolean, reason text, coins bigint, xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_animal public.farm_animals;
  v_animal_type public.animal_types;
  v_new_xp bigint;
  v_new_level smallint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_animal from public.farm_animals where id = p_animal_id and user_id = p_user_id for update;
  if v_animal.id is null then
    return query select false, 'animal_not_found', null::bigint, null::bigint, null::smallint; return;
  end if;
  if v_animal.ready_at is null or v_animal.ready_at > now() then
    return query select false, 'not_ready', null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_animal_type from public.animal_types where id = v_animal.animal_type_id;

  update public.farm_animals set fed_at = null, ready_at = null where id = p_animal_id;

  v_new_xp := v_farm.xp + v_animal_type.xp_reward;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;
  update public.farm_states
  set xp = v_new_xp,
      level = v_new_level,
      battle_pass_xp = battle_pass_xp + v_animal_type.xp_reward,
      lifetime_animal_collects = lifetime_animal_collects + 1,
      updated_at = now()
  where user_id = p_user_id;

  perform public.bump_daily_challenge_progress(p_user_id, 'animal_collect');

  if p_keep then
    insert into public.farm_animal_products (user_id, animal_type_id, quantity)
    values (p_user_id, v_animal.animal_type_id, 1)
    on conflict on constraint farm_animal_products_pkey
    do update set quantity = public.farm_animal_products.quantity + 1;
    return query select true, 'kept', v_farm.coins, v_new_xp, v_new_level; return;
  end if;

  update public.farm_states set coins = public.farm_states.coins + v_animal_type.product_sell_coins, updated_at = now() where user_id = p_user_id;
  return query select true, 'ok', v_farm.coins + v_animal_type.product_sell_coins, v_new_xp, v_new_level;
end;
$$;
revoke all on function public.collect_animal(uuid, bigint, boolean) from public, anon, authenticated;

create or replace function public.collect_product_craft(p_user_id uuid, p_animal_type_id text)
returns table (ok boolean, reason text, xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_craft public.farm_product_crafts;
  v_animal_type public.animal_types;
  v_new_xp bigint;
  v_new_level smallint;
  v_input_quantity constant integer := 3;
  v_xp_gain bigint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint, null::smallint; return;
  end if;

  select * into v_craft from public.farm_product_crafts
  where user_id = p_user_id and animal_type_id = p_animal_type_id for update;
  if v_craft.user_id is null then
    return query select false, 'no_craft_in_progress', null::bigint, null::smallint; return;
  end if;
  if v_craft.ready_at > now() then
    return query select false, 'not_ready', null::bigint, null::smallint; return;
  end if;

  select * into v_animal_type from public.animal_types where id = p_animal_type_id;

  delete from public.farm_product_crafts where user_id = p_user_id and animal_type_id = p_animal_type_id;

  insert into public.farm_crafted_products (user_id, animal_type_id, quantity)
  values (p_user_id, p_animal_type_id, 1)
  on conflict on constraint farm_crafted_products_pkey
  do update set quantity = public.farm_crafted_products.quantity + 1;

  v_xp_gain := v_animal_type.xp_reward * v_input_quantity;
  v_new_xp := v_farm.xp + v_xp_gain;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;
  update public.farm_states
  set xp = v_new_xp,
      level = v_new_level,
      battle_pass_xp = battle_pass_xp + v_xp_gain,
      lifetime_crafts_collected = lifetime_crafts_collected + 1,
      updated_at = now()
  where user_id = p_user_id;

  perform public.bump_daily_challenge_progress(p_user_id, 'craft_collect');

  return query select true, 'ok', v_new_xp, v_new_level;
end;
$$;
revoke all on function public.collect_product_craft(uuid, text) from public, anon, authenticated;

create or replace function public.claim_daily_challenge(p_user_id uuid, p_challenge_id text, p_multiplier integer default 1)
returns table (ok boolean, reason text, coins bigint, xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_challenge public.daily_challenge_types;
  v_row public.farm_daily_challenge_progress;
  v_reward_coins bigint;
  v_reward_xp bigint;
  v_new_xp bigint;
  v_new_level smallint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_challenge from public.daily_challenge_types where id = p_challenge_id;
  if v_challenge.id is null then
    return query select false, 'unknown_challenge', null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_row from public.farm_daily_challenge_progress
  where user_id = p_user_id and challenge_id = p_challenge_id and challenge_day = current_date
  for update;
  if v_row.user_id is null or v_row.progress < v_challenge.target_value then
    return query select false, 'not_ready', null::bigint, null::bigint, null::smallint; return;
  end if;
  if v_row.claimed then
    return query select false, 'already_claimed', null::bigint, null::bigint, null::smallint; return;
  end if;

  update public.farm_daily_challenge_progress set claimed = true
  where user_id = p_user_id and challenge_id = p_challenge_id and challenge_day = current_date;

  v_reward_coins := v_challenge.reward_coins * p_multiplier;
  v_reward_xp := v_challenge.reward_xp * p_multiplier;

  v_new_xp := v_farm.xp + v_reward_xp;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;

  update public.farm_states
  set coins = public.farm_states.coins + v_reward_coins,
      xp = v_new_xp,
      level = v_new_level,
      battle_pass_xp = battle_pass_xp + v_reward_xp,
      updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_farm.coins + v_reward_coins, v_new_xp, v_new_level;
end;
$$;
revoke all on function public.claim_daily_challenge(uuid, text, integer) from public, anon, authenticated;
