-- Bug: refresh_pvp_bots_if_due()'s `delete from public.pvp_bots;` has no
-- WHERE clause. Supabase projects enable the pg_safeupdate extension by
-- default, which blocks any UPDATE/DELETE without one - including inside
-- plpgsql functions - raising "DELETE requires a WHERE clause" (21000).
-- That error aborts the whole function, which also rolls back its own
-- pvp_bot_rotations claim-insert earlier in the same call, so every
-- request re-attempts (and re-fails) the day's rotation forever. Since
-- /api/pvp/map calls this before reading map targets, the entire PVP map
-- 500'd for every player - confirmed via server_error_log entries for
-- /api/pvp/map ("DELETE requires a WHERE clause") starting right after
-- today's UTC rollover. Fix: give the delete a (trivially true) WHERE
-- clause so it satisfies pg_safeupdate while still clearing every row.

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

  delete from public.pvp_bots where true;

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
