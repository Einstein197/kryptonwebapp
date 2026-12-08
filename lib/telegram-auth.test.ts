import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { verifyTelegramInitData } from "./telegram-auth";

const BOT_TOKEN = "123456:TEST-BOT-TOKEN";

function signInitData(fields: Record<string, string>, botToken = BOT_TOKEN): string {
  const params = new URLSearchParams(fields);
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  params.set("hash", hash);
  return params.toString();
}

function validFields(overrides: Partial<Record<string, string>> = {}) {
  return {
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ id: 42, first_name: "Ada" }),
    ...overrides,
  };
}

describe("verifyTelegramInitData", () => {
  it("accepts a correctly signed, fresh initData", () => {
    const initData = signInitData(validFields());
    const result = verifyTelegramInitData(initData, BOT_TOKEN);
    expect(result).toEqual({ ok: true, user: { id: 42, first_name: "Ada" } });
  });

  it("rejects when botToken is missing", () => {
    const initData = signInitData(validFields());
    expect(verifyTelegramInitData(initData, undefined)).toEqual({ ok: false });
  });

  it("rejects when initData is missing", () => {
    expect(verifyTelegramInitData(null, BOT_TOKEN)).toEqual({ ok: false });
    expect(verifyTelegramInitData("", BOT_TOKEN)).toEqual({ ok: false });
  });

  it("rejects when hash is absent", () => {
    const params = new URLSearchParams(validFields());
    expect(verifyTelegramInitData(params.toString(), BOT_TOKEN)).toEqual({ ok: false });
  });

  it("rejects a tampered field (hash no longer matches)", () => {
    const initData = signInitData(validFields());
    const tampered = initData.replace("Ada", "Eve!");
    expect(verifyTelegramInitData(tampered, BOT_TOKEN)).toEqual({ ok: false });
  });

  it("rejects when signed with a different bot's token", () => {
    const initData = signInitData(validFields(), "other-bot-token");
    expect(verifyTelegramInitData(initData, BOT_TOKEN)).toEqual({ ok: false });
  });

  it("rejects an auth_date older than 24h", () => {
    const old = Math.floor(Date.now() / 1000) - 25 * 60 * 60;
    const initData = signInitData(validFields({ auth_date: String(old) }));
    expect(verifyTelegramInitData(initData, BOT_TOKEN)).toEqual({ ok: false });
  });

  it("rejects a non-numeric auth_date", () => {
    const initData = signInitData(validFields({ auth_date: "not-a-number" }));
    expect(verifyTelegramInitData(initData, BOT_TOKEN)).toEqual({ ok: false });
  });

  it("rejects when user field is missing or has no numeric id", () => {
    const noUser = signInitData({ auth_date: String(Math.floor(Date.now() / 1000)) });
    expect(verifyTelegramInitData(noUser, BOT_TOKEN)).toEqual({ ok: false });

    const badUser = signInitData(validFields({ user: JSON.stringify({ id: "42" }) }));
    expect(verifyTelegramInitData(badUser, BOT_TOKEN)).toEqual({ ok: false });
  });

  it("rejects malformed JSON in the user field", () => {
    const initData = signInitData(validFields({ user: "{not json" }));
    expect(verifyTelegramInitData(initData, BOT_TOKEN)).toEqual({ ok: false });
  });

  it("rejects a non-hex hash without throwing", () => {
    const params = new URLSearchParams(validFields());
    params.set("hash", "not-hex-zz");
    expect(verifyTelegramInitData(params.toString(), BOT_TOKEN)).toEqual({ ok: false });
  });
});
