-- Vehicle catalog names were Portuguese; the game's default language is
-- English everywhere else, so translate them. Ids are internal and
-- never displayed, so they're left unchanged.

update public.farm_vehicles set name = 'Pickup Truck' where id = 'saveiro';
update public.farm_vehicles set name = 'Box Truck', emoji = '🚚' where id = 'mini_truck';
update public.farm_vehicles set name = 'Semi Truck' where id = 'truck';
