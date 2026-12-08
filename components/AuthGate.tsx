"use client";

import type { ReactNode } from "react";
import { useAuth, type AuthErrorDetail } from "./AuthProvider";
import { Skeleton } from "./ui/Skeleton";

function ErrorDetails({ detail }: { detail: AuthErrorDetail }) {
  return (
    <details className="mt-2 text-left text-xs text-ink-soft">
      <summary className="cursor-pointer select-none text-center">Show details</summary>
      <dl className="mt-2 space-y-1 rounded-lg bg-brand-green-soft p-3">
        <div className="flex justify-between gap-2">
          <dt className="font-semibold">Status</dt>
          <dd className="tabular-nums">{detail.httpStatus ?? "network error"}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="font-semibold">Code</dt>
          <dd>{detail.code ?? "unknown"}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="font-semibold">Time</dt>
          <dd>{new Date(detail.at).toLocaleTimeString()}</dd>
        </div>
      </dl>
    </details>
  );
}

function Screen({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: AuthErrorDetail;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-2 px-6 text-center">
      <h1 className="text-lg font-semibold">{title}</h1>
      {children ? <div className="text-sm text-ink-soft">{children}</div> : null}
      {detail ? <ErrorDetails detail={detail} /> : null}
    </div>
  );
}

function LoadingScreen() {
  return (
    <div className="mx-auto max-w-md space-y-4 p-5">
      <Skeleton className="h-28 w-full" />
      <div className="grid grid-cols-3 gap-3">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

export function AuthGate({ children }: { children: ReactNode }) {
  const { status, detail } = useAuth();

  if (status === "loading") return <LoadingScreen />;
  if (status === "not_telegram") {
    return <Screen title="Open this in Telegram">This app only works inside Telegram.</Screen>;
  }
  if (status === "not_registered") {
    return <Screen title="Couldn't sign you in">Try reopening the app from the bot.</Screen>;
  }
  if (status === "error") {
    return (
      <Screen title="Something went wrong" detail={detail}>
        Try again in a moment.
      </Screen>
    );
  }

  return <>{children}</>;
}
