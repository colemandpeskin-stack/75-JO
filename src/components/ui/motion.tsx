"use client";
import * as React from "react";

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Light vibration on supported phones (Android). iOS Safari ignores it silently. */
export function haptic(pattern: number | number[] = 12) {
  try {
    if (!prefersReducedMotion()) navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
}

const COLORS = ["#2cf58b", "#f5f5f4", "#ff6b1a", "#a78bfa", "#60a5fa", "#ffd166"];

/** Dependency-free canvas confetti. Cleans itself up. */
export function fireConfetti({ count = 160, spread = 1, origin = { x: 0.5, y: 0.35 }, duration = 2600 } = {}) {
  if (typeof document === "undefined" || prefersReducedMotion()) return;
  const canvas = document.createElement("canvas");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = window.innerWidth;
  const H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "90" });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);

  const parts = Array.from({ length: count }, () => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1 * spread;
    const speed = 7 + Math.random() * 9;
    return {
      x: origin.x * W,
      y: origin.y * H,
      vx: Math.cos(angle) * speed * (0.6 + Math.random()),
      vy: Math.sin(angle) * speed,
      w: 5 + Math.random() * 6,
      h: 8 + Math.random() * 8,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.35,
      color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
      shape: Math.random() < 0.25 ? "circle" : "rect",
    };
  });

  const start = performance.now();
  function frame(t: number) {
    const elapsed = t - start;
    ctx.clearRect(0, 0, W, H);
    const fade = Math.max(0, 1 - Math.max(0, elapsed - duration * 0.6) / (duration * 0.4));
    for (const p of parts) {
      p.vy += 0.28;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.color;
      if (p.shape === "circle") {
        ctx.beginPath();
        ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)));
      }
      ctx.restore();
    }
    if (elapsed < duration) requestAnimationFrame(frame);
    else canvas.remove();
  }
  requestAnimationFrame(frame);
}

/** Animates a number toward `value` (ease-out). */
export function useCountUp(value: number, duration = 800) {
  const [shown, setShown] = React.useState(value);
  const from = React.useRef(value);
  React.useEffect(() => {
    if (prefersReducedMotion()) {
      from.current = value;
      setShown(value);
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(a + (value - a) * eased);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value, duration]);
  return shown;
}

export function CountUp({ value, duration, suffix = "", className }: { value: number; duration?: number; suffix?: string; className?: string }) {
  const n = useCountUp(value, duration);
  return (
    <span className={className}>
      {Math.round(n)}
      {suffix}
    </span>
  );
}

/** Starts at 0 on first mount, then counts up — for hero stats. */
export function CountFromZero({ value, duration = 1100, suffix = "", className }: { value: number; duration?: number; suffix?: string; className?: string }) {
  const [target, setTarget] = React.useState(0);
  React.useEffect(() => {
    const id = requestAnimationFrame(() => setTarget(value));
    return () => cancelAnimationFrame(id);
  }, [value]);
  return <CountUp value={target} duration={duration} suffix={suffix} className={className} />;
}
