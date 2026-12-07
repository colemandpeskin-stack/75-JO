"use client";

export interface RecapData {
  name: string;
  squad: string | null;
  finished: boolean;
  elapsed: number;
  daysCompleted: number;
  completionPct: number;
  workouts: number;
  workoutHours: number;
  pages: number;
  longestStreak: number;
  alcoholFreeDays: number;
  habits: { label: string; pct: number }[];
  before?: string | null;
  after?: string | null;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image failed"));
    img.src = src;
  });
}

function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, r: number) {
  const s = Math.max(w / img.width, h / img.height);
  const iw = img.width * s;
  const ih = img.height * s;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();
  ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  ctx.restore();
}

/** Renders a 1080×1920 story-format recap graphic. */
export async function renderRecap(d: RecapData): Promise<Blob> {
  const W = 1080;
  const H = 1920;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  await document.fonts?.ready;
  const display = getComputedStyle(document.body).getPropertyValue("--font-display-face").trim() || "Arial Narrow";
  const sans = getComputedStyle(document.body).getPropertyValue("--font-inter").trim() || "Arial";
  const F = (weight: number, size: number, italic = false, family = display) => `${italic ? "italic " : ""}${weight} ${size}px ${family}, Arial, sans-serif`;

  ctx.fillStyle = "#0a0a0a";
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, 900);
  glow.addColorStop(0, "rgba(44,245,139,0.28)");
  glow.addColorStop(1, "rgba(44,245,139,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const pad = 80;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#f5f5f4";
  ctx.font = F(900, 64, true);
  ctx.fillText("80", pad, 150);
  const w80 = ctx.measureText("80").width;
  ctx.fillStyle = "#2cf58b";
  ctx.fillText("HARD", pad + w80 + 6, 150);
  ctx.fillStyle = "#8f8f8f";
  ctx.font = F(600, 26, false, sans);
  ctx.textAlign = "right";
  ctx.fillText("THE GENERATIONAL LOCK-IN", W - pad, 142);
  ctx.textAlign = "left";

  ctx.fillStyle = "#8f8f8f";
  ctx.font = F(700, 34, false, sans);
  ctx.fillText((d.finished ? "Challenge complete" : `Day ${d.elapsed} recap`).toUpperCase(), pad, 270);
  ctx.fillStyle = "#f5f5f4";
  ctx.font = F(900, 92, true);
  ctx.fillText(d.name.toUpperCase().slice(0, 18), pad, 370);

  // hero number
  ctx.font = F(900, 380, true);
  ctx.fillStyle = "#2cf58b";
  ctx.fillText(String(d.daysCompleted), pad - 10, 730);
  const heroW = ctx.measureText(String(d.daysCompleted)).width;
  ctx.font = F(800, 110, true);
  ctx.fillStyle = "#5c5c5c";
  ctx.fillText(`/${d.finished ? 80 : d.elapsed}`, pad + heroW + 10, 730);
  ctx.font = F(700, 34, false, sans);
  ctx.fillStyle = "#f5f5f4";
  ctx.fillText("DAYS LOCKED IN", pad, 790);

  const stats: [string, string][] = [
    [`${Math.round(d.completionPct)}%`, "Completion"],
    [String(d.workouts), "Workouts"],
    [`${d.workoutHours}`, "Training hrs"],
    [String(d.pages), "Pages read"],
    [String(d.longestStreak), "Longest streak"],
    [String(d.alcoholFreeDays), "Alcohol-free days"],
  ];
  const colW = (W - pad * 2 - 40) / 3;
  stats.forEach(([v, l], i) => {
    const x = pad + (i % 3) * (colW + 20);
    const y = 870 + Math.floor(i / 3) * 190;
    ctx.fillStyle = "#131313";
    ctx.beginPath();
    ctx.roundRect(x, y, colW, 165, 28);
    ctx.fill();
    ctx.fillStyle = i === 4 ? "#ff6b1a" : "#f5f5f4";
    ctx.font = F(900, 76, true);
    ctx.fillText(v, x + 28, y + 95);
    ctx.fillStyle = "#8f8f8f";
    ctx.font = F(600, 24, false, sans);
    ctx.fillText(l.toUpperCase(), x + 28, y + 138);
  });

  let y = 1280;
  let photosDrawn = false;
  if (d.before && d.after) {
    try {
      const [a, b] = await Promise.all([loadImage(d.before), loadImage(d.after)]);
      const pw = (W - pad * 2 - 20) / 2;
      const ph = 520;
      cover(ctx, a, pad, y, pw, ph, 32);
      cover(ctx, b, pad + pw + 20, y, pw, ph, 32);
      ctx.font = F(700, 26, false, sans);
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.beginPath();
      ctx.roundRect(pad + 20, y + 20, 140, 48, 24);
      ctx.roundRect(pad + pw + 40, y + 20, 120, 48, 24);
      ctx.fill();
      ctx.fillStyle = "#f5f5f4";
      ctx.fillText("BEFORE", pad + 42, y + 53);
      ctx.fillText("AFTER", pad + pw + 62, y + 53);
      photosDrawn = true;
      y += ph + 40;
    } catch {
      photosDrawn = false;
    }
  }
  if (!photosDrawn) {
    ctx.fillStyle = "#f5f5f4";
    ctx.font = F(800, 44, true);
    ctx.fillText("HABIT CONSISTENCY", pad, y + 10);
    y += 50;
    d.habits.slice(0, 7).forEach((h) => {
      ctx.fillStyle = "#8f8f8f";
      ctx.font = F(600, 28, false, sans);
      ctx.fillText(h.label, pad, y + 30);
      ctx.textAlign = "right";
      ctx.fillStyle = "#f5f5f4";
      ctx.fillText(`${Math.round(h.pct)}%`, W - pad, y + 30);
      ctx.textAlign = "left";
      ctx.fillStyle = "#262626";
      ctx.beginPath();
      ctx.roundRect(pad, y + 44, W - pad * 2, 12, 6);
      ctx.fill();
      ctx.fillStyle = "#2cf58b";
      ctx.beginPath();
      ctx.roundRect(pad, y + 44, Math.max(12, ((W - pad * 2) * h.pct) / 100), 12, 6);
      ctx.fill();
      y += 78;
    });
  }

  ctx.fillStyle = "#5c5c5c";
  ctx.font = F(600, 28, false, sans);
  ctx.fillText(d.squad ? `with ${d.squad}` : "80 days. No days off.", pad, H - 90);
  ctx.textAlign = "right";
  ctx.fillStyle = "#2cf58b";
  ctx.fillText("#80HARD", W - pad, H - 90);

  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not render graphic"))), "image/png"));
}
