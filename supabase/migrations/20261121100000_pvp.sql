-- PVP: 10 flat rating tiers, tier-direction-only matchmaking, fully
-- synchronous combat resolved inside one RPC call (no background worker,
-- no async battle state), lazy daily bot-farm rotation using the exact
-- claim-table idiom close_export_daily_leaderboard_if_due() already uses,
-- and a linear per-item upgrade tree bought one tier at a time (same
-- shape as the well's buy-next-tier flow).

create table public.pvp_tiers (
  tier       smallint primary key,
  name       text not null,
  emoji      text not null,
  min_rating integer not null
);
alter table public.pvp_tiers enable row level security;

insert into public.pvp_tiers (tier, name, emoji, min_rating) values
  (1,  'Wood',        '🪵', 0),
  (2,  'Bronze',      '🥉', 400),
  (3,  'Silver',      '🥈', 800),
  (4,  'Gold',        '🥇', 1200),
  (5,  'Platinum',    '💍', 1600),
  (6,  'Diamond',     '💎', 2000),
  (7,  'Master',      '🔮', 2400),
  (8,  'Grandmaster', '🏅', 2800),
  (9,  'Champion',    '🏆', 3200),
  (10, 'Legend',      '👑', 3600);

create or replace function public.pvp_tier_for_rating(p_rating integer)
returns smallint
language sql stable security invoker set search_path = '' as $$
  select tier from public.pvp_tiers where min_rating <= p_rating order by min_rating desc limit 1;
$$;
revoke all on function public.pvp_tier_for_rating(integer) from public, anon, authenticated;

create table public.pvp_profiles (
  user_id                       uuid primary key references public.users (id) on delete cascade,
  pvp_rating                    integer not null default 0,
  pvp_attack_energy             smallint not null default 5,
  pvp_attack_energy_updated_at  timestamptz not null default now(),
  pvp_shielded_until            timestamptz,
  pvp_insurance_active          boolean not null default false,
  -- Assigned once, on first creation (see accrue_pvp_attack_energy's
  -- find-or-create insert below), never regenerated - a stable map
  -- position, same idea as pvp_bots.map_x/map_y.
  pvp_map_x                     numeric not null default 0,
  pvp_map_y                     numeric not null default 0,
  created_at                    timestamptz not null default now(),
  updated_at                    timestamptz not null default now()
);
alter table public.pvp_profiles enable row level security;
create index pvp_profiles_rating_idx on public.pvp_profiles (pvp_rating);

-- Lazy +1-per-2h energy regen, capped at 5, advancing the timestamp only
-- by whole consumed units (same idiom as the well's water regen) so a
-- player who reads mid-interval never loses partial progress. Also
-- doubles as find-or-create: any caller without an existing row gets one
-- inserted here first.
create or replace function public.accrue_pvp_attack_energy(p_user_id uuid)
returns public.pvp_profiles
language plpgsql security invoker set search_path = '' as $$
declare
  v_profile public.pvp_profiles;
  v_elapsed_units integer;
  v_new_energy smallint;
begin
  select * into v_profile from public.pvp_profiles where user_id = p_user_id for update;
  if v_profile.user_id is null then
    insert into public.pvp_profiles (user_id, pvp_map_x, pvp_map_y)
    values (p_user_id, round((random() * 100)::numeric, 2), round((random() * 100)::numeric, 2))
    on conflict (user_id) do nothing;
    select * into v_profile from public.pvp_profiles where user_id = p_user_id for update;
  end if;

  v_elapsed_units := floor(extract(epoch from (now() - v_profile.pvp_attack_energy_updated_at)) / 7200)::integer;
  if v_elapsed_units > 0 and v_profile.pvp_attack_energy < 5 then
    v_new_energy := least(5, v_profile.pvp_attack_energy + v_elapsed_units);
    update public.pvp_profiles
    set pvp_attack_energy = v_new_energy,
        pvp_attack_energy_updated_at = pvp_attack_energy_updated_at + (v_elapsed_units * interval '2 hours')
    where user_id = p_user_id
    returning * into v_profile;
  end if;

  return v_profile;
end;
$$;
revoke all on function public.accrue_pvp_attack_energy(uuid) from public, anon, authenticated;

-- Raid lock on farm_tiles. No stored status column exists on farm_tiles
-- on purpose (see its table comment) - this follows the same rule: a
-- "raided" tile is still derived from pvp_locked_until > now(), never
-- stored as a status string. Mirrored in lib/farm/tile-status.ts.
alter table public.farm_tiles add column pvp_locked_until timestamptz;
comment on table public.farm_tiles is 'No stored status column on purpose: empty/growing/ready/dead/raided is always derived from crop_id/planted_at/watered_at/pvp_locked_until (see lib/farm/tile-status.ts), so stored state can never drift from the truth.';

create table public.pvp_upgrades (
  id                      text primary key,
  category                text not null check (category in ('attack', 'defense')),
  name                    text not null,
  emoji                   text not null,
  tier                    smallint not null,
  cost_coins              bigint not null,
  bonus_type              text not null check (bonus_type in ('flat', 'percent')),
  bonus_value             numeric not null,
  prerequisite_upgrade_id text references public.pvp_upgrades (id)
);
alter table public.pvp_upgrades enable row level security;

-- bonus_value for 'percent' rows is a fraction (0.08 = +8%). scout_drone_1
-- and siege_kit_1/2 carry bonus_value = 0: they have no power bonus at
-- all, they unlock special-cased behavior inside attack_pvp_target()
-- instead (see its comments) - do not "simplify" them into flat bonuses.
insert into public.pvp_upgrades (id, category, name, emoji, tier, cost_coins, bonus_type, bonus_value, prerequisite_upgrade_id) values
  ('fence_1',             'defense', 'Fence I',             '🧱', 1, 300,   'flat',    5,    null),
  ('fence_2',             'defense', 'Fence II',            '🧱', 2, 1200,  'flat',    15,   'fence_1'),
  ('fence_3',             'defense', 'Fence III',           '🧱', 3, 4000,  'flat',    35,   'fence_2'),
  ('guard_dog_1',         'defense', 'Guard Dog',           '🐕', 1, 150,   'flat',    8,    null),
  ('wild_boars_1',        'defense', 'Wild Boars I',        '🐗', 1, 500,   'flat',    10,   null),
  ('wild_boars_2',        'defense', 'Wild Boars II',       '🐗', 2, 2000,  'flat',    25,   'wild_boars_1'),
  ('wild_boars_3',        'defense', 'Wild Boars III',      '🐗', 3, 7000,  'flat',    60,   'wild_boars_2'),
  ('camera_1',            'defense', 'Camera System I',     '📷', 1, 800,   'percent', 0.08, null),
  ('camera_2',            'defense', 'Camera System II',    '📷', 2, 3000,  'percent', 0.15, 'camera_1'),
  ('camera_3',            'defense', 'Camera System III',   '📷', 3, 10000, 'percent', 0.25, 'camera_2'),
  ('caretaker_1',         'defense', 'Caretaker I',         '🧑‍🌾', 1, 1000,  'flat',    12,   null),
  ('caretaker_2',         'defense', 'Caretaker II',        '🧑‍🌾', 2, 4000,  'flat',    30,   'caretaker_1'),
  ('mercenary_guard_1',   'defense', 'Mercenary Guard I',   '🛡️', 1, 1500,  'flat',    15,   null),
  ('mercenary_guard_2',   'defense', 'Mercenary Guard II',  '🛡️', 2, 6000,  'flat',    40,   'mercenary_guard_1'),
  ('mercenary_guard_3',   'defense', 'Mercenary Guard III', '🛡️', 3, 20000, 'flat',    90,   'mercenary_guard_2'),
  ('jammer_1',            'attack',  'Jammer I',            '📡', 1, 800,   'percent', 0.08, null),
  ('jammer_2',            'attack',  'Jammer II',           '📡', 2, 3000,  'percent', 0.15, 'jammer_1'),
  ('jammer_3',            'attack',  'Jammer III',          '📡', 3, 10000, 'percent', 0.25, 'jammer_2'),
  ('arsenal_1',           'attack',  'Arsenal I',           '⚔️', 1, 500,   'flat',    10,   null),
  ('arsenal_2',           'attack',  'Arsenal II',          '⚔️', 2, 2000,  'flat',    25,   'arsenal_1'),
  ('arsenal_3',           'attack',  'Arsenal III',         '⚔️', 3, 7000,  'flat',    60,   'arsenal_2'),
  ('raider_mercenary_1',  'attack',  'Raider Mercenary I',  '🏹', 1, 1500,  'flat',    15,   null),
  ('raider_mercenary_2',  'attack',  'Raider Mercenary II', '🏹', 2, 6000,  'flat',    40,   'raider_mercenary_1'),
  ('raider_mercenary_3',  'attack',  'Raider Mercenary III','🏹', 3, 20000, 'flat',    90,   'raider_mercenary_2'),
  ('trained_wolves_1',    'attack',  'Trained Wolves I',    '🐺', 1, 400,   'flat',    8,    null),
  ('trained_wolves_2',    'attack',  'Trained Wolves II',   '🐺', 2, 1600,  'flat',    20,   'trained_wolves_1'),
  ('scout_drone_1',       'attack',  'Scout Drone',         '🎯', 1, 600,   'flat',    0,    null),
  ('siege_kit_1',         'attack',  'Siege Kit I',         '💣', 1, 2000,  'flat',    0,    null),
  ('siege_kit_2',         'attack',  'Siege Kit II',        '💣', 2, 8000,  'flat',    0,    'siege_kit_1');

create table public.farm_pvp_upgrades_owned (
  user_id      uuid not null references public.users (id) on delete cascade,
  upgrade_id   text not null references public.pvp_upgrades (id),
  purchased_at timestamptz not null default now(),
  primary key (user_id, upgrade_id)
);
alter table public.farm_pvp_upgrades_owned enable row level security;

create or replace function public.buy_pvp_upgrade(p_user_id uuid, p_upgrade_id text)
returns table (ok boolean, reason text, coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_upgrade public.pvp_upgrades;
  v_already public.farm_pvp_upgrades_owned;
  v_prereq_owned public.farm_pvp_upgrades_owned;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint; return;
  end if;

  select * into v_upgrade from public.pvp_upgrades where id = p_upgrade_id;
  if v_upgrade.id is null then
    return query select false, 'unknown_upgrade', null::bigint; return;
  end if;

  select * into v_already from public.farm_pvp_upgrades_owned
  where user_id = p_user_id and upgrade_id = p_upgrade_id for update;
  if v_already.user_id is not null then
    return query select false, 'already_owned', null::bigint; return;
  end if;

  if v_upgrade.prerequisite_upgrade_id is not null then
    select * into v_prereq_owned from public.farm_pvp_upgrades_owned
    where user_id = p_user_id and upgrade_id = v_upgrade.prerequisite_upgrade_id;
    if v_prereq_owned.user_id is null then
      return query select false, 'prerequisite_not_owned', null::bigint; return;
    end if;
  end if;

  if v_farm.coins < v_upgrade.cost_coins then
    return query select false, 'insufficient_coins', null::bigint; return;
  end if;

  insert into public.farm_pvp_upgrades_owned (user_id, upgrade_id) values (p_user_id, p_upgrade_id);
  update public.farm_states set coins = coins - v_upgrade.cost_coins, updated_at = now() where user_id = p_user_id;

  return query select true, 'ok', v_farm.coins - v_upgrade.cost_coins;
end;
$$;
revoke all on function public.buy_pvp_upgrade(uuid, text) from public, anon, authenticated;

create table public.pvp_bots (
  id              bigint generated always as identity primary key,
  name            text not null,
  avatar_emoji    text not null,
  tier            smallint not null references public.pvp_tiers (tier),
  rating          integer not null,
  map_x           numeric not null,
  map_y           numeric not null,
  defense_power   integer not null,
  loot_coins      bigint not null,
  rotation_day    date not null,
  shielded_until  timestamptz
);
alter table public.pvp_bots enable row level security;
create index pvp_bots_tier_idx on public.pvp_bots (tier);

create table public.pvp_bot_rotations (
  rotation_day date primary key
);
alter table public.pvp_bot_rotations enable row level security;

create or replace function public.refresh_pvp_bots_if_due()
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_rotation_day date := current_date;
  v_claimed_rows integer;
  v_tier smallint;
  v_slot integer;
  v_tier_row public.pvp_tiers;
  v_next_min_rating integer;
  v_band integer;
  v_names constant text[] := array[
    'Rancho Selvagem', 'Granja do Zé', 'Sítio Fantasma', 'Fazenda Encantada', 'Chácara Perdida',
    'Curral do Trovão', 'Vale Verde', 'Terra Bruta', 'Estância Lunar', 'Rancho do Vento'
  ];
  v_avatars constant text[] := array['🤖', '🐗', '🦝', '🐺', '🦂', '🐍', '🦍', '🦁', '🐻', '🐯'];
begin
  insert into public.pvp_bot_rotations (rotation_day) values (v_rotation_day) on conflict (rotation_day) do nothing;
  get diagnostics v_claimed_rows = row_count;
  if v_claimed_rows = 0 then
    return;
  end if;

  delete from public.pvp_bots;

  for v_tier in 1..10 loop
    select * into v_tier_row from public.pvp_tiers where tier = v_tier;
    select min_rating into v_next_min_rating from public.pvp_tiers where tier = v_tier + 1;
    v_band := coalesce(v_next_min_rating, v_tier_row.min_rating + 400) - v_tier_row.min_rating;

    for v_slot in 1..2 loop
      insert into public.pvp_bots (name, avatar_emoji, tier, rating, map_x, map_y, defense_power, loot_coins, rotation_day)
      values (
        v_names[1 + floor(random() * array_length(v_names, 1))::integer],
        v_avatars[1 + floor(random() * array_length(v_avatars, 1))::integer],
        v_tier,
        v_tier_row.min_rating + floor(random() * v_band)::integer,
        round((random() * 100)::numeric, 2),
        round((random() * 100)::numeric, 2),
        round((10 + v_tier * 15) * (0.85 + random() * 0.3))::integer,
        round(50 * v_tier * v_tier),
        v_rotation_day
      );
    end loop;
  end loop;
end;
$$;
revoke all on function public.refresh_pvp_bots_if_due() from public, anon, authenticated;

create table public.pvp_battle_log (
  id                 bigint generated always as identity primary key,
  attacker_user_id   uuid not null references public.users (id) on delete cascade,
  defender_user_id   uuid references public.users (id) on delete cascade,
  defender_bot_id    bigint references public.pvp_bots (id) on delete set null,
  attacker_won       boolean not null,
  rating_delta       integer not null,
  coins_looted       bigint not null default 0,
  tiles_raided       smallint not null default 0,
  animal_killed      boolean not null default false,
  created_at         timestamptz not null default now(),
  constraint pvp_battle_log_exactly_one_defender check (
    (defender_user_id is not null and defender_bot_id is null) or
    (defender_user_id is null and defender_bot_id is not null)
  )
);
alter table public.pvp_battle_log enable row level security;
create index pvp_battle_log_attacker_idx on public.pvp_battle_log (attacker_user_id, created_at desc);
create index pvp_battle_log_defender_idx on public.pvp_battle_log (defender_user_id, created_at desc);

-- The attack: fully synchronous, resolved inside this one call. See
-- lib/farm/pvp.ts for the pure mirrors of every formula below (kept in
-- sync manually, same "exists to unit-test the shape" convention as
-- quality-roll.ts).
create or replace function public.attack_pvp_target(
  p_attacker_user_id uuid,
  p_defender_user_id uuid default null,
  p_defender_bot_id bigint default null
)
returns table (
  ok boolean, reason text, attacker_won boolean, rating_delta integer, new_rating integer,
  coins_looted bigint, xp_gained bigint, new_level smallint, tiles_raided smallint,
  animal_killed boolean, attacker_energy smallint
)
language plpgsql security invoker set search_path = '' as $$
declare
  v_attacker_profile public.pvp_profiles;
  v_defender_profile public.pvp_profiles;
  v_attacker_farm public.farm_states;
  v_defender_farm public.farm_states;
  v_defender_bot public.pvp_bots;
  v_attacker_tier smallint;
  v_defender_tier smallint;
  v_defender_rating integer;
  v_attacker_flat numeric;
  v_attacker_percent numeric;
  v_defender_flat numeric;
  v_defender_percent numeric;
  v_attacker_power numeric;
  v_defender_power numeric;
  v_p_attacker_win numeric;
  v_attacker_won boolean;
  v_expected_attacker numeric;
  v_delta integer;
  v_new_attacker_rating integer;
  v_new_defender_rating integer;
  v_loot_pct numeric;
  v_loot_coins bigint := 0;
  v_tiles_raided smallint := 0;
  v_animal_killed boolean := false;
  v_xp_gain bigint := 0;
  v_new_xp bigint;
  v_new_level smallint;
  v_has_siege_kit_1 boolean;
  v_has_siege_kit_2 boolean;
  v_has_caretaker_1 boolean;
  v_has_caretaker_2 boolean;
  v_raid_pct numeric;
  v_raid_lock_hours numeric;
  v_occupied_count integer;
  v_owned_animal_count integer;
  v_kill_chance numeric;
  v_defender_had_insurance boolean;
begin
  if (p_defender_user_id is null) = (p_defender_bot_id is null) then
    return query select false, 'invalid_target', null::boolean, null::integer, null::integer,
      null::bigint, null::bigint, null::smallint, null::smallint, null::boolean, null::smallint; return;
  end if;
  if p_defender_user_id = p_attacker_user_id then
    return query select false, 'cannot_attack_self', null::boolean, null::integer, null::integer,
      null::bigint, null::bigint, null::smallint, null::smallint, null::boolean, null::smallint; return;
  end if;

  v_attacker_profile := public.accrue_pvp_attack_energy(p_attacker_user_id);
  if v_attacker_profile.pvp_attack_energy < 1 then
    return query select false, 'no_attack_energy', null::boolean, null::integer, null::integer,
      null::bigint, null::bigint, null::smallint, null::smallint, null::boolean, null::smallint; return;
  end if;

  select * into v_attacker_farm from public.farm_states where user_id = p_attacker_user_id for update;
  if v_attacker_farm.user_id is null then
    return query select false, 'farm_not_found', null::boolean, null::integer, null::integer,
      null::bigint, null::bigint, null::smallint, null::smallint, null::boolean, null::smallint; return;
  end if;

  v_attacker_tier := public.pvp_tier_for_rating(v_attacker_profile.pvp_rating);

  if p_defender_user_id is not null then
    v_defender_profile := public.accrue_pvp_attack_energy(p_defender_user_id);
    select * into v_defender_farm from public.farm_states where user_id = p_defender_user_id for update;
    if v_defender_farm.user_id is null then
      return query select false, 'target_not_found', null::boolean, null::integer, null::integer,
        null::bigint, null::bigint, null::smallint, null::smallint, null::boolean, null::smallint; return;
    end if;
    v_defender_tier := public.pvp_tier_for_rating(v_defender_profile.pvp_rating);
    v_defender_rating := v_defender_profile.pvp_rating;
    if v_defender_profile.pvp_shielded_until is not null and v_defender_profile.pvp_shielded_until > now() then
      return query select false, 'target_shielded', null::boolean, null::integer, null::integer,
        null::bigint, null::bigint, null::smallint, null::smallint, null::boolean, null::smallint; return;
    end if;
  else
    select * into v_defender_bot from public.pvp_bots where id = p_defender_bot_id for update;
    if v_defender_bot.id is null then
      return query select false, 'target_not_found', null::boolean, null::integer, null::integer,
        null::bigint, null::bigint, null::smallint, null::smallint, null::boolean, null::smallint; return;
    end if;
    if v_defender_bot.shielded_until is not null and v_defender_bot.shielded_until > now() then
      return query select false, 'target_shielded', null::boolean, null::integer, null::integer,
        null::bigint, null::bigint, null::smallint, null::smallint, null::boolean, null::smallint; return;
    end if;
    v_defender_tier := v_defender_bot.tier;
    v_defender_rating := v_defender_bot.rating;
  end if;

  if v_defender_tier < v_attacker_tier then
    return query select false, 'target_tier_too_low', null::boolean, null::integer, null::integer,
      null::bigint, null::bigint, null::smallint, null::smallint, null::boolean, null::smallint; return;
  end if;

  select coalesce(sum(case when u.bonus_type = 'flat' then u.bonus_value else 0 end), 0),
         coalesce(sum(case when u.bonus_type = 'percent' then u.bonus_value else 0 end), 0)
    into v_attacker_flat, v_attacker_percent
  from public.farm_pvp_upgrades_owned o join public.pvp_upgrades u on u.id = o.upgrade_id
  where o.user_id = p_attacker_user_id and u.category = 'attack';

  v_attacker_power := (10 + v_attacker_farm.level * 2 + v_attacker_farm.grid_size * 3 + v_attacker_flat)
    * (1 + v_attacker_percent);

  if p_defender_bot_id is not null then
    v_defender_power := v_defender_bot.defense_power;
  else
    select coalesce(sum(case when u.bonus_type = 'flat' then u.bonus_value else 0 end), 0),
           coalesce(sum(case when u.bonus_type = 'percent' then u.bonus_value else 0 end), 0)
      into v_defender_flat, v_defender_percent
    from public.farm_pvp_upgrades_owned o join public.pvp_upgrades u on u.id = o.upgrade_id
    where o.user_id = p_defender_user_id and u.category = 'defense';

    v_defender_power := (10 + v_defender_farm.level * 2 + v_defender_farm.grid_size * 3 + v_defender_flat)
      * (1 + v_defender_percent);
  end if;

  v_p_attacker_win := v_attacker_power / (v_attacker_power + v_defender_power);
  v_attacker_won := random() < v_p_attacker_win;

  v_expected_attacker := 1.0 / (1 + power(10, (v_defender_rating - v_attacker_profile.pvp_rating) / 400.0));
  v_delta := round(32 * ((case when v_attacker_won then 1 else 0 end) - v_expected_attacker));
  v_new_attacker_rating := greatest(0, v_attacker_profile.pvp_rating + v_delta);
  v_new_defender_rating := greatest(0, v_defender_rating - v_delta);

  if p_defender_user_id is not null then
    update public.pvp_profiles set pvp_rating = v_new_defender_rating, updated_at = now()
    where user_id = p_defender_user_id;
  end if;

  if v_attacker_won then
    v_xp_gain := 20 * v_defender_tier;

    if p_defender_bot_id is not null then
      v_loot_coins := least(2000, v_defender_bot.loot_coins);
    else
      v_defender_had_insurance := v_defender_profile.pvp_insurance_active;

      v_loot_pct := 0.08 + least(0.24, 0.04 * greatest(0, v_defender_tier - v_attacker_tier));
      v_loot_coins := floor(v_defender_farm.coins * v_loot_pct);
      if v_defender_farm.coins > 0 and v_loot_coins < 20 then
        v_loot_coins := 20;
      end if;
      v_loot_coins := least(v_loot_coins, v_defender_farm.coins, 2000);
      if v_defender_had_insurance then
        v_loot_coins := least(v_loot_coins, 50);
      end if;

      update public.farm_states set coins = greatest(0, coins - v_loot_coins), updated_at = now()
      where user_id = p_defender_user_id;

      select exists(select 1 from public.farm_pvp_upgrades_owned where user_id = p_attacker_user_id and upgrade_id = 'siege_kit_1') into v_has_siege_kit_1;
      select exists(select 1 from public.farm_pvp_upgrades_owned where user_id = p_attacker_user_id and upgrade_id = 'siege_kit_2') into v_has_siege_kit_2;
      v_raid_pct := case when v_has_siege_kit_2 then 0.50 when v_has_siege_kit_1 then 0.40 else 0.30 end;

      select count(*) into v_occupied_count from public.farm_tiles where user_id = p_defender_user_id and crop_id is not null;
      if v_occupied_count > 0 then
        v_tiles_raided := least(v_occupied_count, greatest(1, ceil(v_occupied_count * v_raid_pct)))::smallint;

        select exists(select 1 from public.farm_pvp_upgrades_owned where user_id = p_defender_user_id and upgrade_id = 'caretaker_1') into v_has_caretaker_1;
        select exists(select 1 from public.farm_pvp_upgrades_owned where user_id = p_defender_user_id and upgrade_id = 'caretaker_2') into v_has_caretaker_2;
        v_raid_lock_hours := case when v_has_caretaker_2 then 1.5 when v_has_caretaker_1 then 2.25 else 3 end;

        update public.farm_tiles
        set crop_id = null, planted_at = null, watered_at = null,
            pvp_locked_until = now() + (v_raid_lock_hours * interval '1 hour')
        where id in (
          select id from public.farm_tiles
          where user_id = p_defender_user_id and crop_id is not null
          order by random() limit v_tiles_raided
        );
      end if;

      select count(*) into v_owned_animal_count from public.farm_animals where user_id = p_defender_user_id;
      if v_owned_animal_count >= 3 and not v_defender_had_insurance then
        v_kill_chance := case when v_has_siege_kit_2 then 1.0 when v_has_siege_kit_1 then 0.75 else 0.50 end;
        if random() < v_kill_chance then
          delete from public.farm_animals where id = (
            select id from public.farm_animals where user_id = p_defender_user_id order by random() limit 1
          );
          v_animal_killed := true;
        end if;
      end if;

      update public.pvp_profiles
      set pvp_shielded_until = now() + interval '3 hours', pvp_insurance_active = false, updated_at = now()
      where user_id = p_defender_user_id;
    end if;

    if p_defender_bot_id is not null then
      update public.pvp_bots set shielded_until = now() + interval '3 hours' where id = p_defender_bot_id;
    end if;

    v_new_xp := v_attacker_farm.xp + v_xp_gain;
    v_new_level := v_attacker_farm.level;
    while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
      v_new_level := v_new_level + 1;
    end loop;

    update public.farm_states
    set coins = coins + v_loot_coins, xp = v_new_xp, level = v_new_level,
        battle_pass_xp = battle_pass_xp + v_xp_gain, updated_at = now()
    where user_id = p_attacker_user_id;
  else
    v_new_xp := v_attacker_farm.xp;
    v_new_level := v_attacker_farm.level;
  end if;

  update public.pvp_profiles
  set pvp_rating = v_new_attacker_rating, pvp_attack_energy = v_attacker_profile.pvp_attack_energy - 1, updated_at = now()
  where user_id = p_attacker_user_id;

  insert into public.pvp_battle_log
    (attacker_user_id, defender_user_id, defender_bot_id, attacker_won, rating_delta, coins_looted, tiles_raided, animal_killed)
  values
    (p_attacker_user_id, p_defender_user_id, p_defender_bot_id, v_attacker_won, v_delta, v_loot_coins, v_tiles_raided, v_animal_killed);

  return query select true, 'ok', v_attacker_won, v_delta, v_new_attacker_rating, v_loot_coins, v_xp_gain,
    v_new_level, v_tiles_raided, v_animal_killed, (v_attacker_profile.pvp_attack_energy - 1)::smallint;
end;
$$;
revoke all on function public.attack_pvp_target(uuid, uuid, bigint) from public, anon, authenticated;

-- Stars/ad monetization: Extend Shield, War Insurance, Truce. Full body
-- verified against the current redeem_stars_purchase() definition in
-- 20261116150000_replace_adsgram_with_stars.sql (the only migration that
-- ever defines it) before reproducing it here, plus 3 new branches.
create or replace function public.redeem_stars_purchase(p_user_id uuid, p_action text, p_payload jsonb)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_tile public.farm_tiles;
  v_crop public.crop_types;
  v_animal public.farm_animals;
  v_craft public.farm_product_crafts;
  v_target text;
  v_kind text;
  v_claim_ok boolean;
  v_claim_reason text;
  v_coins integer;
begin
  if p_action = 'buy_coins' then
    v_coins := (p_payload->>'coins')::integer;
    update public.farm_states set coins = coins + v_coins, updated_at = now() where user_id = p_user_id;
    return query select true, 'ok'; return;
  end if;

  if p_action = 'refill_water' then
    update public.farm_states set water_amount = water_capacity, updated_at = now() where user_id = p_user_id;
    return query select true, 'ok'; return;
  end if;

  if p_action = 'revive_tile' then
    select * into v_tile from public.farm_tiles
    where user_id = p_user_id and tile_index = (p_payload->>'tileIndex')::smallint
    for update;
    if v_tile.id is null or v_tile.crop_id is null then
      return query select false, 'tile_not_found'; return;
    end if;
    update public.farm_tiles set planted_at = now(), watered_at = now() where id = v_tile.id;
    return query select true, 'ok'; return;
  end if;

  if p_action = 'instant_finish' then
    v_target := coalesce(p_payload->>'target', 'tile');

    if v_target = 'tile' then
      select * into v_tile from public.farm_tiles
      where user_id = p_user_id and tile_index = (p_payload->>'tileIndex')::smallint
      for update;
      if v_tile.id is null or v_tile.crop_id is null then
        return query select false, 'tile_not_found'; return;
      end if;
      select * into v_crop from public.crop_types where id = v_tile.crop_id;
      update public.farm_tiles
      set planted_at = now() - ((v_crop.grow_seconds + 1) * interval '1 second'),
          watered_at = coalesce(watered_at, now())
      where id = v_tile.id;
      return query select true, 'ok'; return;
    end if;

    if v_target = 'animal' then
      select * into v_animal from public.farm_animals
      where id = (p_payload->>'animalId')::bigint and user_id = p_user_id
      for update;
      if v_animal.id is null then
        return query select false, 'animal_not_found'; return;
      end if;
      if v_animal.fed_at is null or v_animal.ready_at is null then
        return query select false, 'animal_not_eligible'; return;
      end if;
      update public.farm_animals set ready_at = now() where id = v_animal.id;
      return query select true, 'ok'; return;
    end if;

    if v_target = 'craft' then
      select * into v_craft from public.farm_product_crafts
      where user_id = p_user_id and animal_type_id = (p_payload->>'animalTypeId')
      for update;
      if v_craft.user_id is null then
        return query select false, 'craft_not_found'; return;
      end if;
      update public.farm_product_crafts set ready_at = now()
      where user_id = v_craft.user_id and animal_type_id = v_craft.animal_type_id;
      return query select true, 'ok'; return;
    end if;

    return query select false, 'unknown_target'; return;
  end if;

  if p_action = 'double_claim_reward' then
    v_kind := p_payload->>'kind';

    if v_kind = 'daily_challenge' then
      select c.ok, c.reason into v_claim_ok, v_claim_reason
      from public.claim_daily_challenge(p_user_id, p_payload->>'challengeId', 2) c;
      return query select v_claim_ok, v_claim_reason; return;
    end if;

    if v_kind = 'milestone' then
      select c.ok, c.reason into v_claim_ok, v_claim_reason
      from public.claim_milestone(p_user_id, p_payload->>'milestoneId', 2) c;
      return query select v_claim_ok, v_claim_reason; return;
    end if;

    return query select false, 'unknown_kind'; return;
  end if;

  if p_action = 'pvp_extend_shield' then
    perform public.accrue_pvp_attack_energy(p_user_id);
    update public.pvp_profiles
    set pvp_shielded_until = case
      when pvp_shielded_until is not null and pvp_shielded_until > now() then pvp_shielded_until + interval '2 hours'
      else now() + interval '3 hours'
    end,
    updated_at = now()
    where user_id = p_user_id;
    return query select true, 'ok'; return;
  end if;

  if p_action = 'pvp_war_insurance' then
    perform public.accrue_pvp_attack_energy(p_user_id);
    update public.pvp_profiles set pvp_insurance_active = true, updated_at = now() where user_id = p_user_id;
    return query select true, 'ok'; return;
  end if;

  if p_action = 'pvp_truce' then
    perform public.accrue_pvp_attack_energy(p_user_id);
    update public.pvp_profiles set pvp_shielded_until = now() + interval '3 hours', updated_at = now() where user_id = p_user_id;
    return query select true, 'ok'; return;
  end if;

  return query select false, 'unknown_action';
end;
$$;
revoke all on function public.redeem_stars_purchase(uuid, text, jsonb) from public, anon, authenticated;
