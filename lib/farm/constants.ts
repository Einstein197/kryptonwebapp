export const FARM_MAX_GRID_SIZE = 12;
export const FARM_MAX_WELL_LEVEL = 5;
export const FARM_MAX_WELL_STORAGE_LEVEL = 8;
export const FARM_WELL_UPGRADE_COST_PER_LEVEL = 100;
export const FARM_WATER_CAPACITY_PER_STORAGE_LEVEL = 20;
export const FARM_ANIMAL_SLOTS = 6;
export const FARM_ORCHARD_SLOTS = 6;
export const FARM_STARTING_COINS = 150;

export const FARM_AVATAR_EMOJIS = ["🧑‍🌾", "👨‍🌾", "👩‍🌾", "🤠", "🧙", "🥷", "🦸", "🧑‍🚀"] as const;

// Mirrors start_product_craft/collect_product_craft's hardcoded constants.
export const FARM_PRODUCT_CRAFT_INPUT_QUANTITY = 3;
export const FARM_PRODUCT_CRAFT_PAYOUT_MULTIPLIER = 2;

// Telegram Stars (XTR) - subscription_period is Telegram's own constant,
// not ours: 2592000s (30 days) is currently the only value its Bot API
// accepts for a recurring invoice.
export const FARM_BATTLE_PASS_PRICE_STARS = 100;
export const FARM_BATTLE_PASS_SUBSCRIPTION_PERIOD_SECONDS = 2592000;

// Telegram Stars purchases are hidden everywhere except the Battle Pass
// page (whose own buy button doesn't go through this flag) - gates
// BuyWithStarsButton and the "buy coins with Stars" modal. Flip back to
// true to restore them.
export const STARS_BOOSTS_VISIBLE = false;

// One-time Stars purchases that replaced the old AdsGram placements -
// mirrors redeem_stars_purchase()'s actions (kept in sync manually;
// these are for display/invoice-pricing only, the SQL function is the
// actual authority on what each one does).
export const FARM_STARS_BOOST_PRICES = {
  revive_tile: 5,
  refill_water: 5,
  instant_finish: 8,
  double_claim_reward: 8,
  pvp_extend_shield: 5,
  pvp_war_insurance: 8,
  pvp_truce: 10,
} as const;

export const FARM_BUY_COINS_AMOUNT = 100;
export const FARM_BUY_COINS_PRICE_STARS = 10;

// AdsGram's earn_coins placement - a free alternative to buy_coins, capped
// per day. Display only; grant_farm_ad_reward() is the actual authority.
export const FARM_EARN_COINS_AD_AMOUNT = 20;
export const FARM_EARN_COINS_DAILY_LIMIT = 3;

// AdsGram's refill_water placement - a free alternative to the "Buy water"
// coin button right next to it, same fixed quantity. Display only.
export const FARM_WATCH_AD_WATER_AMOUNT = 20;

// AdsGram's instant_finish/all_tiles placement - finishes every currently
// growing tile at once. Display only.
export const FARM_WATCH_AD_INSTANT_FINISH_ALL_DAILY_LIMIT = 5;
