"use client";

import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Card } from "@/components/ui/Card";

// Portaled to document.body, with inline styles for the backdrop itself
// (not Tailwind classes) - a player on Android reported this modal
// rendering positioned/sized wrong instead of as a full-screen overlay.
// This removes every variable that theory could hinge on: DOM nesting
// (now a direct child of body, last in paint order) and CSS class
// generation (now plain inline styles, nothing that depends on which
// utility classes a given build happened to generate).
export function InfoButton({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`About ${title}`}
        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-black/10 text-[10px] font-bold leading-none text-ink-soft"
      >
        ?
      </button>
      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              data-testid="modal-backdrop"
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
              onClick={() => setOpen(false)}
            >
              <div className="w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
                <Card className="max-h-[75vh] space-y-2 overflow-y-auto">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold">{title}</h2>
                    <button onClick={() => setOpen(false)} className="text-xs text-ink-soft">
                      Close
                    </button>
                  </div>
                  <div className="space-y-1.5 text-xs leading-relaxed text-ink-soft">{children}</div>
                </Card>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
