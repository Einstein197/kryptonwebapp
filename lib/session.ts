import "server-only";
import crypto from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

export const SESSION_COOKIE_NAME = "krypton_session";
const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60; // 30 days

function sign(payload: string): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export function createSessionValue(userId: string): string {
  const payload = `${userId}.${Date.now()}`;
  return `${payload}.${sign(payload)}`;
}

export type VerifySessionResult = { ok: true; userId: string } | { ok: false };

export function verifySessionValue(value: string | null | undefined): VerifySessionResult {
  if (!value || !process.env.SESSION_SECRET) return { ok: false };

  const parts = value.split(".");
  if (parts.length !== 3) return { ok: false };
  const [userId, issuedAtStr, signature] = parts;
  if (!userId || !issuedAtStr || !signature) return { ok: false };

  const payload = `${userId}.${issuedAtStr}`;
  const expected = sign(payload);

  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false };
  }

  const issuedAt = Number(issuedAtStr);
  if (!Number.isFinite(issuedAt)) return { ok: false };
  if (Date.now() - issuedAt > SESSION_MAX_AGE_SEC * 1000) return { ok: false };

  return { ok: true, userId };
}

export function setSessionCookie(response: NextResponse, userId: string): NextResponse {
  response.cookies.set(SESSION_COOKIE_NAME, createSessionValue(userId), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
  });
  return response;
}

export function getVerifiedUserId(request: NextRequest): string | null {
  const raw = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const result = verifySessionValue(raw);
  return result.ok ? result.userId : null;
}
