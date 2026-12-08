-- 3 new high-tier trees as a whale/endgame coin sink, continuing the
-- existing apple->orange->coconut cost/sell/xp curve. Each tier is a
-- deliberately worse "investment" (longer payback) than the last - this
-- is a status sink for players who've cleared everything else, not an
-- efficient economy addition. No 1B-coin tier yet: real earn rates top
-- out at low thousands of coins/hr, so that would be a joke number with
-- no real path to it today - Starfruit at 12M already gives a
-- multi-month goal, and a further tier can follow once players approach it.
insert into public.tree_types
  (id, name, emoji, base_cost_coins, level_required, regrow_seconds, fruit_sell_coins, xp_reward, crafted_product_name, crafted_product_emoji)
values
  ('banana',      'Banana Tree',      '🍌', 150000,    35, 5400,  150,  60,  'Banana Bread',           '🍞'),
  ('dragon_fruit','Dragon Fruit Tree','🐉', 1500000,   45, 7200,  800,  150, 'Dragon Fruit Smoothie',  '🥤'),
  ('starfruit',   'Starfruit Tree',   '🌟', 12000000,  55, 10800, 5000, 400, 'Starfruit Elixir',       '✨');
