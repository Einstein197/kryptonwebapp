import "server-only";

const BOT_API_BASE = "https://api.telegram.org/bot";

async function callBotApi<T = unknown>(method: string, params: Record<string, unknown>): Promise<T> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN not configured");

  const res = await fetch(`${BOT_API_BASE}${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!data.ok) {
    throw new Error(`Telegram Bot API ${method} failed: ${data.description ?? "unknown error"}`);
  }
  return data.result as T;
}

export interface LabeledPrice {
  label: string;
  amount: number;
}

/**
 * Stars-only invoice (currency is always XTR - Telegram's only
 * non-fiat currency, provider_token stays empty for it). Passing
 * subscriptionPeriod makes it recurring - Telegram currently only
 * accepts exactly 2592000 (30 days) for that field.
 */
export async function createInvoiceLink(params: {
  title: string;
  description: string;
  payload: string;
  prices: LabeledPrice[];
  subscriptionPeriod?: number;
}): Promise<string> {
  return callBotApi<string>("createInvoiceLink", {
    title: params.title,
    description: params.description,
    payload: params.payload,
    currency: "XTR",
    provider_token: "",
    prices: params.prices,
    ...(params.subscriptionPeriod ? { subscription_period: params.subscriptionPeriod } : {}),
  });
}

export async function answerPreCheckoutQuery(preCheckoutQueryId: string, ok: boolean, errorMessage?: string): Promise<void> {
  await callBotApi("answerPreCheckoutQuery", {
    pre_checkout_query_id: preCheckoutQueryId,
    ok,
    ...(errorMessage ? { error_message: errorMessage } : {}),
  });
}
