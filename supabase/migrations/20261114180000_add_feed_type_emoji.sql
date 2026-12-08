-- The Feed Mill's "Premium Feed" (crafted from 3 animal products) had no
-- icon of its own, so a 3-products-in-1-item-out recipe just read as
-- "3 eggs -> 1 egg" with nothing showing it's a richer, bundled item.
-- Give every feed type an emoji, and make Premium Feed look like what
-- it actually is - a basket bundling several products, not a single one.

alter table public.feed_types add column emoji text not null default '🌾';

update public.feed_types set emoji = '🌿' where id = 'grain';
update public.feed_types set emoji = '🌾' where id = 'hay';
update public.feed_types set emoji = '🥣' where id = 'mixed';
update public.feed_types set emoji = '🫘' where id = 'pellets';
update public.feed_types set emoji = '🧺' where id = 'premium';
