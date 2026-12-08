import "@testing-library/jest-dom/vitest";
import { vi, afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// Required because of globals:false - see unit-testing-setup-guide.md section 6.
afterEach(() => cleanup());

// Next's "server-only" throws when imported outside its expected runtime.
vi.mock("server-only", () => ({}));

vi.mock("next/font/google", () => ({
  Geist: () => ({ className: "font-test-stub", style: {}, variable: "--font-test-stub" }),
  Geist_Mono: () => ({ className: "font-test-stub", style: {}, variable: "--font-test-stub" }),
}));

if (typeof window !== "undefined" && !window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
}

if (typeof window !== "undefined" && !window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}
