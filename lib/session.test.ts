import { describe, it, expect, beforeEach, vi } from "vitest";

const USER_ID = "11111111-1111-1111-1111-111111111111";

describe("session", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.SESSION_SECRET = "test-secret";
  });

  it("round-trips a freshly created session value", async () => {
    const { createSessionValue, verifySessionValue } = await import("./session");
    const value = createSessionValue(USER_ID);
    expect(verifySessionValue(value)).toEqual({ ok: true, userId: USER_ID });
  });

  it("rejects when SESSION_SECRET is not set", async () => {
    delete process.env.SESSION_SECRET;
    const { verifySessionValue } = await import("./session");
    expect(verifySessionValue("a.b.c")).toEqual({ ok: false });
  });

  it("rejects a missing value", async () => {
    const { verifySessionValue } = await import("./session");
    expect(verifySessionValue(null)).toEqual({ ok: false });
    expect(verifySessionValue(undefined)).toEqual({ ok: false });
  });

  it("rejects a value with the wrong number of parts", async () => {
    const { verifySessionValue } = await import("./session");
    expect(verifySessionValue("only.two")).toEqual({ ok: false });
    expect(verifySessionValue("way.too.many.parts")).toEqual({ ok: false });
  });

  it("rejects a value with an empty segment", async () => {
    const { verifySessionValue } = await import("./session");
    expect(verifySessionValue("..")).toEqual({ ok: false });
  });

  it("rejects a tampered signature", async () => {
    const { createSessionValue, verifySessionValue } = await import("./session");
    const value = createSessionValue(USER_ID);
    const [userId, issuedAt] = value.split(".");
    const tampered = `${userId}.${issuedAt}.deadbeef`;
    expect(verifySessionValue(tampered)).toEqual({ ok: false });
  });

  it("rejects a tampered userId even if the rest is untouched", async () => {
    const { createSessionValue, verifySessionValue } = await import("./session");
    const value = createSessionValue(USER_ID);
    const [, issuedAt, signature] = value.split(".");
    const tampered = `22222222-2222-2222-2222-222222222222.${issuedAt}.${signature}`;
    expect(verifySessionValue(tampered)).toEqual({ ok: false });
  });

  it("rejects an expired session (older than 30 days)", async () => {
    vi.useFakeTimers();
    const { createSessionValue, verifySessionValue } = await import("./session");
    const value = createSessionValue(USER_ID);

    vi.advanceTimersByTime(31 * 24 * 60 * 60 * 1000);
    expect(verifySessionValue(value)).toEqual({ ok: false });
    vi.useRealTimers();
  });

  it("accepts a session just under the 30 day boundary", async () => {
    vi.useFakeTimers();
    const { createSessionValue, verifySessionValue } = await import("./session");
    const value = createSessionValue(USER_ID);

    vi.advanceTimersByTime(29 * 24 * 60 * 60 * 1000);
    expect(verifySessionValue(value)).toEqual({ ok: true, userId: USER_ID });
    vi.useRealTimers();
  });
});
