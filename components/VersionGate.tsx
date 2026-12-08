"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";

const CLIENT_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";
const POLL_INTERVAL_MS = 60_000;

async function fetchServerVersion(): Promise<string | null> {
  try {
    const res = await fetch("/api/version", { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data.version === "string" ? data.version : null;
  } catch {
    return null;
  }
}

export function VersionGate() {
  const pathname = usePathname();
  const [isOutdated, setIsOutdated] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function check() {
      const serverVersion = await fetchServerVersion();
      if (!cancelled && serverVersion && serverVersion !== CLIENT_VERSION) {
        setIsOutdated(true);
      }
    }

    void check();

    function onVisible() {
      if (document.visibilityState === "visible") void check();
    }
    document.addEventListener("visibilitychange", onVisible);
    const interval = setInterval(check, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(interval);
    };
  }, [pathname]);

  if (!isOutdated || typeof document === "undefined") return null;

  return createPortal(
    <div
      style={{
        position: "fixed",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        zIndex: 2147483647,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(0, 0, 0, 0.85)",
        padding: "1.25rem",
      }}
    >
      <div className="w-full max-w-xs space-y-3 rounded-2xl bg-white p-5 text-center shadow-xl">
        <div className="text-3xl">🔄</div>
        <h2 className="text-base font-bold text-ink">New version available</h2>
        <p className="text-sm text-ink-soft">Refresh to get the latest version of Krypton.</p>
        <button
          onClick={() => window.location.reload()}
          className="w-full rounded-full bg-brand-green px-5 py-3 text-sm font-semibold text-white active:bg-brand-green-dark"
        >
          Refresh
        </button>
      </div>
    </div>,
    document.body
  );
}
