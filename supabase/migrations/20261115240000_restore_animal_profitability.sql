-- Feed Mill crops (20261115210000) made every animal's product-sell-and-
-- craft loop less profitable per hour than before - Chicken even went
-- net-negative. Restores the pre-crop-cost profitability curve (~54-101
-- coins/hour per Barn slot via the Craft loop) by raising each animal's
-- product sell price instead of touching the crop cost, which stays as a
-- meaningful gate per player feedback.

update public.animal_types set product_sell_coins = 8 where id = 'chicken';
update public.animal_types set product_sell_coins = 25 where id = 'sheep';
update public.animal_types set product_sell_coins = 64 where id = 'pig';
update public.animal_types set product_sell_coins = 87 where id = 'cow';
update public.animal_types set product_sell_coins = 204 where id = 'horse';
