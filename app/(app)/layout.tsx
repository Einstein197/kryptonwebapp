import type { ReactNode } from "react";
import { AuthProvider } from "@/components/AuthProvider";
import { AuthGate } from "@/components/AuthGate";
import { BottomNav } from "@/components/BottomNav";
import { NewsTicker } from "@/components/NewsTicker";
import { ThemeApplier } from "@/components/ThemeApplier";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <AuthGate>
        <ThemeApplier />
        <NewsTicker />
        <div className="mx-auto max-w-md pb-24">{children}</div>
        <BottomNav />
      </AuthGate>
    </AuthProvider>
  );
}
