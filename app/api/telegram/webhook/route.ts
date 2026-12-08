import { NextResponse } from "next/server";
import { answerPreCheckoutQuery } from "@/lib/telegram-bot-api";
import { handleSuccessfulPayment } from "@/lib/farm/stars";

// Telegram's bot Update webhook - registered once via setWebhook with
// this URL and TELEGRAM_WEBHOOK_SECRET as secret_token. Separate from
// /api/auth/telegram (which only ever validates initData); this is the
// only place the bot receives real Telegram Bot API events.
//
// Every call is logged (authorized or not), same reasoning as the old
// AdsGram reward callback: this is the one endpoint real money flows
// through, and the secret_token header is the only gate on it.
export async function POST(request: Request) {
  const configuredSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const secretValid = !!configuredSecret && request.headers.get("x-telegram-bot-api-secret-token") === configuredSecret;

  function log(result: string) {
    console.log(JSON.stringify({ event: "telegram_webhook", secretValid, result }));
  }

  if (!configuredSecret) {
    log("not_configured");
    return NextResponse.json({ error: "not_configured" }, { status: 500 });
  }
  if (!secretValid) {
    log("unauthorized");
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const update = await request.json().catch(() => null);
  if (!update) {
    log("bad_request");
    return NextResponse.json({ ok: true });
  }

  try {
    if (update.pre_checkout_query) {
      // Single, fixed-price digital goods - nothing here ever needs to
      // decline a pre-checkout (no stock/shipping to validate).
      await answerPreCheckoutQuery(update.pre_checkout_query.id, true);
      log("answered_pre_checkout");
    } else if (update.message?.successful_payment) {
      await handleSuccessfulPayment({
        payload: update.message.successful_payment.invoice_payload,
        telegramChargeId: update.message.successful_payment.telegram_payment_charge_id,
      });
      log("successful_payment_handled");
    } else {
      log("ignored");
    }
  } catch (error) {
    log(`error:${String(error)}`);
  }

  return NextResponse.json({ ok: true });
}
