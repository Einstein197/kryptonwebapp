export function Skeleton({ className = "" }: { className?: string }) {
  const bg = className.includes("bg-") ? "" : "bg-brand-green-soft";
  return <div className={`animate-pulse rounded-lg ${bg} ${className}`} />;
}
