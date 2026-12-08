import { NextResponse } from "next/server";
import { withAuth } from "@/lib/auth";
import { createInvoiceLink } from "@/lib/telegram-bot-api";
import { createPendingPurchase } from "@/lib/farm/stars";
import {
  FARM_BATTLE_PASS_PRICE_STARS,
  FARM_BATTLE_PASS_SUBSCRIPTION_PERIOD_SECONDS,
  FARM_STARS_BOOST_PRICES,
  FARM_BUY_COINS_AMOUNT,
  FARM_BUY_COINS_PRICE_STARS,
} from "@/lib/farm/constants";

const BOOST_LABELS: Record<keyof typeof FARM_STARS_BOOST_PRICES, string> = {
  revive_tile: "Revive tile",
  refill_water: "Refill water",
  instant_finish: "Finish now",
  double_claim_reward: "Double reward",
  pvp_extend_shield: "Extend Shield",
  pvp_war_insurance: "War Insurance",
  pvp_truce: "Truce",
};

export const POST = withAuth(async (request, { userId }) => {
  const body = await request.json().catch(() => ({}));
  const product = body?.product;

  if (product === "battle_pass") {
    const purchaseId = await createPendingPurchase(userId, "battle_pass", null, FARM_BATTLE_PASS_PRICE_STARS, {});
    const link = await createInvoiceLink({
      title: "Krypton Battle Pass",
      description: "30 days of double tier rewards and bonus perks.",
      payload: String(purchaseId),
      prices: [{ label: "Battle Pass (30 days)", amount: FARM_BATTLE_PASS_PRICE_STARS }],
      subscriptionPeriod: FARM_BATTLE_PASS_SUBSCRIPTION_PERIOD_SECONDS,
    });
    return NextResponse.json({ ok: true, link });
  }

  if (product === "buy_coins") {
    const purchaseId = await createPendingPurchase(userId, "buy_coins", "buy_coins", FARM_BUY_COINS_PRICE_STARS, {
      coins: FARM_BUY_COINS_AMOUNT,
    });
    const link = await createInvoiceLink({
      title: `${FARM_BUY_COINS_AMOUNT} coins`,
      description: `Adds ${FARM_BUY_COINS_AMOUNT} coins to your farm.`,
      payload: String(purchaseId),
      prices: [{ label: `${FARM_BUY_COINS_AMOUNT} coins`, amount: FARM_BUY_COINS_PRICE_STARS }],
    });
    return NextResponse.json({ ok: true, link });
  }

  if (product === "ad_boost") {
    const action = body?.action;
    if (typeof action !== "string" || !(action in FARM_STARS_BOOST_PRICES)) {
      return NextResponse.json({ error: "bad_request" }, { status: 400 });
    }
    const boostAction = action as keyof typeof FARM_STARS_BOOST_PRICES;
    const payload = typeof body?.payload === "object" && body?.payload !== null ? body.payload : {};

    const purchaseId = await createPendingPurchase(userId, "ad_boost", boostAction, FARM_STARS_BOOST_PRICES[boostAction], payload);
    const link = await createInvoiceLink({
      title: BOOST_LABELS[boostAction],
      description: `${BOOST_LABELS[boostAction]} for ${FARM_STARS_BOOST_PRICES[boostAction]} Stars.`,
      payload: String(purchaseId),
      prices: [{ label: BOOST_LABELS[boostAction], amount: FARM_STARS_BOOST_PRICES[boostAction] }],
    });
    return NextResponse.json({ ok: true, link });
  }

  return NextResponse.json({ error: "bad_request" }, { status: 400 });
});
