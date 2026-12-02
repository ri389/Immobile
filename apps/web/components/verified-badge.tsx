import { ShieldCheckIcon } from "./icons";

export function VerifiedBadge({ label, className = "" }: { label: string; className?: string }) {
  return (
    <span className={`badge badge-verified ${className}`.trim()}>
      <ShieldCheckIcon size={14} />
      {label}
    </span>
  );
}
