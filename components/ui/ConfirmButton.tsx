"use client";

import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Card } from "@/components/ui/Card";

// Same portal/inline-style approach as InfoButton, for the same reason:
// a direct child of body, last in paint order, with no utility classes
// the backdrop sizing could hinge on.
export function ConfirmButton({
  onConfirm,
  disabled,
  className,
  children,
  confirmTitle,
  confirmMessage,
  confirmLabel = "Confirm",
}: {
  onConfirm: () => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
  confirmTitle: string;
  confirmMessage: ReactNode;
  confirmLabel?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" disabled={disabled} onClick={() => setOpen(true)} className={className}>
        {children}
      </button>
      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              data-testid="confirm-backdrop"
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
                <Card className="space-y-3">
                  <h2 className="text-sm font-bold">{confirmTitle}</h2>
                  <div className="text-xs leading-relaxed text-ink-soft">{confirmMessage}</div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setOpen(false)}
                      className="flex-1 rounded-lg bg-black/10 px-3 py-2 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => {
                        setOpen(false);
                        onConfirm();
                      }}
                      className="flex-1 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white"
                    >
                      {confirmLabel}
                    </button>
                  </div>
                </Card>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
