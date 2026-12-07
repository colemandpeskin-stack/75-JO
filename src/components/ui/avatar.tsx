import { cn, initials } from "@/lib/utils";

const HUES = [150, 25, 265, 200, 330, 45, 180];

export function Avatar({ name, src, size = 40, className }: { name?: string | null; src?: string | null; size?: number; className?: string }) {
  let h = 0;
  for (const c of name ?? "") h = (h + c.charCodeAt(0)) % HUES.length;
  return (
    <div
      className={cn("relative shrink-0 overflow-hidden rounded-full border border-line bg-surface-2 font-display font-bold", className)}
      style={{ width: size, height: size, fontSize: size * 0.38, background: src ? undefined : `hsl(${HUES[h]} 30% 18%)` }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={name ?? "avatar"} className="h-full w-full object-cover" />
      ) : (
        <span className="grid h-full w-full place-items-center" style={{ color: `hsl(${HUES[h]} 80% 70%)` }}>
          {initials(name)}
        </span>
      )}
    </div>
  );
}
