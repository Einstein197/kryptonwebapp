import "server-only";
import { createServiceClient } from "../supabase/service";

const BATTLE_PASS_PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

export type StarsProduct = "battle_pass" | "buy_coins" | "ad_boost";

export interface StarsPurchaseView {
  id: number;
  product: StarsProduct;
  action: string | null;
  starsAmount: number;
  status: "pending" | "processing" | "completed" | "failed";
  error: string | null;
  createdAt: string;
  completedAt: string | null;
}

/**
 * Logged the moment an invoice is requested (before the player even
 * sees the Telegram payment sheet) - this is what turns "Telegram
 * charged them but our webhook never applied the effect" from a
 * silent, unrecoverable loss into a visible "failed" row that can be
 * found and manually credited. The returned id *is* the invoice_payload
 * we send Telegram (see handleSuccessfulPayment) - everything else the
 * webhook needs lives in this row, not in the payload itself.
 */
export async function createPendingPurchase(
  userId: string,
  product: StarsProduct,
  action: string | null,
  starsAmount: number,
  payload: Record<string, unknown>
): Promise<number> {
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("stars_purchases")
    .insert({ user_id: userId, product, action, stars_amount: starsAmount, payload })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

export async function getStarsPurchases(userId: string): Promise<StarsPurchaseView[]> {
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("stars_purchases")
    .select("id, product, action, stars_amount, status, error, created_at, completed_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    product: row.product,
    action: row.action,
    starsAmount: row.stars_amount,
    status: row.status,
    error: row.error,
    createdAt: row.created_at,
    completedAt: row.completed_at,
  }));
}

async function markPurchase(purchaseId: number, status: "completed" | "failed", telegramChargeId: string, error: string | null): Promise<void> {
  const supabase = createServiceClient();
  const { error: updateError } = await supabase
    .from("stars_purchases")
    .update({ status, telegram_charge_id: telegramChargeId, error, completed_at: new Date().toISOString() })
    .eq("id", purchaseId);
  if (updateError) throw updateError;
}

export interface SuccessfulPaymentEvent {
  payload: string;
  telegramChargeId: string;
}

/**
 * Telegram's invoice_payload has a hard 128-byte cap - too small to
 * carry a full action+target JSON blob once you add a uuid userId
 * (a craft's instant_finish payload alone is already ~159 bytes, which
 * made createInvoiceLink itself reject the request). So the payload we
 * actually send Telegram is just the stars_purchases row's id as a
 * plain string - everything else needed to apply the effect (product,
 * action, the actual target payload, user_id) lives in that row
 * already, written there when the invoice was first requested.
 *
 * Idempotency: Telegram retries this webhook on timeout/non-2xx, which
 * without a guard would redeem the same real charge twice. The update
 * below atomically claims the row (pending -> processing) by filtering
 * on its current status; a retried/concurrent delivery that doesn't
 * see "pending" anymore updates zero rows and safely no-ops instead of
 * redeeming a second time.
 */
export async function handleSuccessfulPayment(event: SuccessfulPaymentEvent): Promise<void> {
  const purchaseId = Number(event.payload);
  if (!Number.isInteger(purchaseId)) {
    console.log(JSON.stringify({ event: "stars_payment_bad_payload", payload: event.payload }));
    return;
  }

  const supabase = createServiceClient();
  const { data: purchase, error } = await supabase
    .from("stars_purchases")
    .update({ status: "processing" })
    .eq("id", purchaseId)
    .eq("status", "pending")
    .select("user_id, product, action, payload")
    .maybeSingle();
  if (error) throw error;
  if (!purchase) {
    console.log(JSON.stringify({ event: "stars_payment_already_processed_or_not_found", purchaseId }));
    return;
  }

  try {
    if (purchase.product === "battle_pass") {
      await activateBattlePass(purchase.user_id, event.telegramChargeId);
    } else {
      await redeemStarsPurchase(purchase.user_id, purchase.action ?? "", purchase.payload);
    }
    await markPurchase(purchaseId, "completed", event.telegramChargeId, null);
  } catch (err) {
    await markPurchase(purchaseId, "failed", event.telegramChargeId, String(err));
    throw err;
  }
}

async function redeemStarsPurchase(userId: string, action: string, actionPayload: Record<string, unknown>): Promise<void> {
  const supabase = createServiceClient();
  const { error } = await supabase.rpc("redeem_stars_purchase", {
    p_user_id: userId,
    p_action: action,
    p_payload: actionPayload,
  });
  if (error) throw error;
}

async function activateBattlePass(userId: string, telegramChargeId: string): Promise<void> {
  const supabase = createServiceClient();
  const currentPeriodEnd = new Date(Date.now() + BATTLE_PASS_PERIOD_MS).toISOString();

  const { error } = await supabase.from("battle_pass_subscriptions").upsert(
    {
      user_id: userId,
      status: "active",
      current_period_end: currentPeriodEnd,
      telegram_charge_id: telegramChargeId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  if (error) throw error;
}
