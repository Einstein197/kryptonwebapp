"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "./AuthProvider";

export interface MeData {
  user: {
    id: string;
    firstName: string;
    lastName: string | null;
    username: string | null;
    photoUrl: string | null;
    balanceSats: number;
  };
}

export function useMe() {
  const { apiFetch, status } = useAuth();
  const [data, setData] = useState<MeData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const reload = useCallback(async () => {
    const res = await apiFetch("/api/me");
    if (res.ok) setData(await res.json());
    setIsLoading(false);
  }, [apiFetch]);

  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;

    (async () => {
      const res = await apiFetch("/api/me");
      if (cancelled) return;
      if (res.ok) setData(await res.json());
      setIsLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [status, apiFetch]);

  return { data, isLoading, reload };
}
