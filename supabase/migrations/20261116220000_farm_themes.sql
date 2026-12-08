-- Farm Themes: a purely cosmetic coin sink for players who've maxed
-- everything else - swaps the app's color palette, no gameplay effect
-- at all. Unlike vehicles, a player can own several themes at once and
-- switch freely between them; "classic_meadow" is free and always
-- available (not rowed in farm_owned_themes - everyone has it).

create table public.farm_themes (
  id          text primary key,
  name        text not null,
  emoji       text not null,
  cost_coins  bigint not null default 0
);
alter table public.farm_themes enable row level security;

insert into public.farm_themes (id, name, emoji, cost_coins) values
  ('classic_meadow',   'Classic Meadow',   '🌿', 0),
  ('autumn_harvest',   'Autumn Harvest',   '🍁', 5000),
  ('winter_frost',     'Winter Frost',     '❄️', 5000),
  ('midnight_harvest', 'Midnight Harvest', '⚫', 7500);

create table public.farm_owned_themes (
  user_id    uuid not null references public.users (id) on delete cascade,
  theme_id   text not null references public.farm_themes (id),
  bought_at  timestamptz not null default now(),
  primary key (user_id, theme_id)
);
alter table public.farm_owned_themes enable row level security;

alter table public.farm_states
  add column theme_id text not null default 'classic_meadow' references public.farm_themes (id);

create or replace function public.buy_theme(p_user_id uuid, p_theme_id text)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_theme public.farm_themes;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found'; return;
  end if;

  select * into v_theme from public.farm_themes where id = p_theme_id;
  if v_theme.id is null or v_theme.cost_coins = 0 then
    return query select false, 'unknown_theme'; return;
  end if;

  if exists (select 1 from public.farm_owned_themes where user_id = p_user_id and theme_id = p_theme_id) then
    return query select false, 'already_owned'; return;
  end if;
  if v_farm.coins < v_theme.cost_coins then
    return query select false, 'insufficient_coins'; return;
  end if;

  update public.farm_states set coins = coins - v_theme.cost_coins, updated_at = now() where user_id = p_user_id;
  insert into public.farm_owned_themes (user_id, theme_id) values (p_user_id, p_theme_id);

  return query select true, 'ok';
end;
$$;
revoke all on function public.buy_theme(uuid, text) from public, anon, authenticated;

create or replace function public.set_farm_theme(p_user_id uuid, p_theme_id text)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_theme public.farm_themes;
  v_owned boolean;
begin
  select * into v_theme from public.farm_themes where id = p_theme_id;
  if v_theme.id is null then
    return query select false, 'unknown_theme'; return;
  end if;

  v_owned := v_theme.cost_coins = 0
    or exists (select 1 from public.farm_owned_themes where user_id = p_user_id and theme_id = p_theme_id);
  if not v_owned then
    return query select false, 'not_owned'; return;
  end if;

  update public.farm_states set theme_id = p_theme_id, updated_at = now() where user_id = p_user_id;
  if not found then
    return query select false, 'farm_not_found'; return;
  end if;

  return query select true, 'ok';
end;
$$;
revoke all on function public.set_farm_theme(uuid, text) from public, anon, authenticated;
