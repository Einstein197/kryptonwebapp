import type { ReactNode } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  // Only apply the default bg-card when the caller didn't already pass a
  // bg- class - two bg- classes in the same string race in the Tailwind
  // cascade and the hardcoded one here can silently win.
  const bg = className.includes("bg-") ? "" : "bg-card";
  return <div className={`rounded-card ${bg} p-5 shadow-card ${className}`}>{children}</div>;
}
