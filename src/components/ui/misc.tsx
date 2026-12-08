import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-5 animate-spin text-muted", className)} />;
}

export function FullPageSpinner({ label }: { label?: string }) {
  return (
    <div className="grid min-h-[60dvh] place-items-center">
      <div className="flex flex-col items-center gap-3">
        <div className="relative">
          <div className="absolute inset-0 -m-6 rounded-full bg-volt/20 blur-2xl animate-[glow-soft_1.6s_ease-in-out_infinite]" aria-hidden />
          <div className="relative font-display text-4xl font-black italic tracking-tight animate-[glow-soft_1.6s_ease-in-out_infinite]">
            75 <span className="text-volt">JO</span>
          </div>
        </div>
        <div className="h-1 w-24 overflow-hidden rounded-full bg-line">
          <div className="h-full w-1/2 rounded-full bg-volt animate-[loading_1.1s_ease-in-out_infinite]" />
        </div>
        {label && <p className="text-xs text-muted">{label}</p>}
      </div>
    </div>
  );
}

export function Empty({ icon, title, body, action }: { icon?: React.ReactNode; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line px-6 py-10 text-center animate-rise">
      {icon && <div className="mb-3 text-muted animate-float">{icon}</div>}
      <p className="font-semibold">{title}</p>
      {body && <p className="mt-1 max-w-xs text-sm text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Pill({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider", className)} {...props} />;
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className={cn("relative flex rounded-full border border-line bg-surface p-1", className)} role="tablist">
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 rounded-full bg-fg shadow-[0_2px_12px_rgba(255,255,255,0.12)] transition-transform duration-300 ease-[cubic-bezier(0.3,1.3,0.5,1)]"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${idx * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "relative z-10 flex-1 rounded-full px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition-colors duration-300 active:scale-95",
            value === o.value ? "text-black" : "text-muted hover:text-fg",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
