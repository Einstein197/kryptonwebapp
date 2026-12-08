"use client";

import { createContext, useContext, useEffect, useState, useCallback, useRef, type ReactNode } from "react";

export interface AuthUser {
  id: string;
  firstName: string;
  lastName: string | null;
  username: string | null;
  photoUrl: string | null;
  balanceSats: number;
}

export type AuthStatus = "loading" | "not_telegram" | "not_registered" | "error" | "authenticated";

// Safe-to-display diagnostics only: HTTP status and the server's generic
// error code (e.g. "invalid_init_data"). Never the raw initData, tokens,
// hashes, or a server stack trace.
export interface AuthErrorDetail {
  httpStatus: number | null;
  code: string | null;
  at: string;
}

interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  detail?: AuthErrorDetail;
}

interface AuthContextValue extends AuthState {
  apiFetch: (path: string, options?: RequestInit) => Promise<Response>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getTelegramInitData(): string | null {
  if (typeof window === "undefined") return null;
  const tg = window.Telegram?.WebApp;
  return tg?.initData && tg.initData.length > 0 ? tg.initData : null;
}

function errorState(httpStatus: number | null, code: string | null): AuthState {
  return { status: "error", user: null, detail: { httpStatus, code, at: new Date().toISOString() } };
}

async function handshake(): Promise<AuthState> {
  const initData = getTelegramInitData();
  if (!initData) return { status: "not_telegram", user: null };

  window.Telegram!.WebApp!.ready();
  window.Telegram!.WebApp!.expand();

  let res: Response;
  try {
    res = await fetch("/api/auth/telegram", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ initData }),
    });
  } catch {
    return errorState(null, "network_error");
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    return errorState(res.status, typeof body?.error === "string" ? body.error : "unknown_error");
  }

  const data = await res.json().catch(() => null);
  if (!data) return errorState(res.status, "invalid_response");
  if (!data.registered) return { status: "not_registered", user: null };
  return { status: "authenticated", user: data.user as AuthUser };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading", user: null });
  const reauthInFlight = useRef<Promise<AuthState> | null>(null);

  useEffect(() => {
    handshake().then(setState);
  }, []);

  const reauth = useCallback(() => {
    if (!reauthInFlight.current) {
      reauthInFlight.current = handshake().finally(() => {
        reauthInFlight.current = null;
      });
    }
    return reauthInFlight.current;
  }, []);

  const apiFetch = useCallback(
    async (path: string, options: RequestInit = {}) => {
      const run = () => fetch(path, { ...options, credentials: "same-origin" });
      let res = await run();
      if (res.status === 401) {
        const result = await reauth();
        if (result.status === "authenticated") {
          setState(result);
          res = await run();
        }
      }
      return res;
    },
    [reauth]
  );

  const refresh = useCallback(async () => {
    const result = await handshake();
    setState(result);
  }, []);

  return (
    <AuthContext.Provider value={{ ...state, apiFetch, refresh }}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
