import type { ButtonHTMLAttributes } from "react";

const VARIANTS = {
  primary: "bg-brand-green text-white active:bg-brand-green-dark",
  ghost: "bg-brand-green-soft text-brand-green-dark",
} as const;

export function Button({
  children,
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS }) {
  const base =
    "rounded-full px-5 py-3 text-sm font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed";
  return (
    <button className={`${base} ${VARIANTS[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}
