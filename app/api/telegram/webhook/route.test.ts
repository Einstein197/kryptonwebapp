import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const answerPreCheckoutQueryMock = vi.fn();
vi.mock("@/lib/telegram-bot-api", () => ({ answerPreCheckoutQuery: answerPreCheckoutQueryMock }));

const handleSuccessfulPaymentMock = vi.fn();
vi.mock("@/lib/farm/stars", () => ({ handleSuccessfulPayment: handleSuccessfulPaymentMock }));

const SECRET = "test-webhook-secret";

function callPost(body: unknown, headers: Record<string, string> = { "x-telegram-bot-api-secret-token": SECRET }) {
  return import("./route").then(({ POST }) =>
    POST(new Request("https://app.test/api/telegram/webhook", { method: "POST", headers, body: JSON.stringify(body) }))
  );
}

describe("POST /api/telegram/webhook", () => {
  beforeEach(() => {
    vi.resetModules();
    answerPreCheckoutQueryMock.mockReset();
    handleSuccessfulPaymentMock.mockReset();
    process.env.TELEGRAM_WEBHOOK_SECRET = SECRET;
  });

  afterEach(() => {
    delete process.env.TELEGRAM_WEBHOOK_SECRET;
  });

  it("responds 500 when the secret is not configured", async () => {
    delete process.env.TELEGRAM_WEBHOOK_SECRET;
    const res = await callPost({});
    expect(res.status).toBe(500);
  });

  it("responds 401 when the secret_token header does not match", async () => {
    const res = await callPost({}, { "x-telegram-bot-api-secret-token": "wrong" });
    expect(res.status).toBe(401);
    expect(answerPreCheckoutQueryMock).not.toHaveBeenCalled();
    expect(handleSuccessfulPaymentMock).not.toHaveBeenCalled();
  });

  it("still acks with ok:true when the body isn't valid JSON", async () => {
    const res = await import("./route").then(({ POST }) =>
      POST(
        new Request("https://app.test/api/telegram/webhook", {
          method: "POST",
          headers: { "x-telegram-bot-api-secret-token": SECRET },
          body: "not json",
        })
      )
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("answers a pre_checkout_query with ok:true", async () => {
    const res = await callPost({ pre_checkout_query: { id: "pcq-1" } });
    expect(res.status).toBe(200);
    expect(answerPreCheckoutQueryMock).toHaveBeenCalledWith("pcq-1", true);
  });

  it("dispatches a successful_payment to handleSuccessfulPayment", async () => {
    const res = await callPost({
      message: {
        successful_payment: {
          invoice_payload: '{"type":"battle_pass_subscription","userId":"user-1"}',
          telegram_payment_charge_id: "charge-1",
        },
      },
    });
    expect(res.status).toBe(200);
    expect(handleSuccessfulPaymentMock).toHaveBeenCalledWith({
      payload: '{"type":"battle_pass_subscription","userId":"user-1"}',
      telegramChargeId: "charge-1",
    });
  });

  it("still returns 200 if handleSuccessfulPayment throws", async () => {
    handleSuccessfulPaymentMock.mockRejectedValue(new Error("db down"));
    const res = await callPost({
      message: { successful_payment: { invoice_payload: "{}", telegram_payment_charge_id: "charge-1" } },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("ignores an update with neither a pre_checkout_query nor a successful_payment", async () => {
    const res = await callPost({ message: { text: "hi" } });
    expect(res.status).toBe(200);
    expect(answerPreCheckoutQueryMock).not.toHaveBeenCalled();
    expect(handleSuccessfulPaymentMock).not.toHaveBeenCalled();
  });
});
