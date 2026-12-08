import { cn } from "@/lib/utils";

export function Ring({
  value,
  size = 120,
  stroke = 10,
  color = "var(--color-volt)",
  track = "var(--color-line)",
  children,
  className,
  glow,
}: {
  glow?: boolean;
  value: number; // 0..1
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <div className={cn("relative inline-grid place-items-center", className)} style={{ width: size, height: size }}>
      {glow && <div className="absolute inset-1 rounded-full bg-volt/25 blur-xl animate-[glow-soft_2.6s_ease-in-out_infinite]" aria-hidden />}
      <svg width={size} height={size} className={cn("relative -rotate-90", glow && "drop-shadow-[0_0_8px_rgba(44,245,139,0.55)]")}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: "stroke-dashoffset 1s cubic-bezier(0.2,0.8,0.2,1), stroke 0.4s" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

export function Bar({ value, color = "bg-volt", className }: { value: number; color?: string; className?: string }) {
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-line", className)}>
      <div className={cn("relative h-full overflow-hidden rounded-full transition-[width] duration-1000 ease-[cubic-bezier(0.2,0.8,0.2,1)]", color)} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }}>
        {value > 0 && <span className="absolute inset-y-0 left-0 w-1/2 bg-white/30 blur-sm animate-shine" aria-hidden />}
      </div>
    </div>
  );
}
