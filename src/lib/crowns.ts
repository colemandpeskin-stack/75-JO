import { addDays } from "./dates";
import type { Crown } from "./api/types";

/** Consecutive days `userId` held the crown, ending on `date`. */
export function crownStreak(crowns: Crown[], userId: string, date: string) {
  const mine = new Set(crowns.filter((c) => c.user_id === userId).map((c) => c.log_date));
  let n = 0;
  for (let d = date; mine.has(d); d = addDays(d, -1)) n++;
  return n;
}

export interface CrownLevel {
  level: number;
  name: string;
  tagline: string;
  crown: string; // the emoji on top
  side?: string; // accents either side
  ring: string; // CSS background for the avatar ring
  glow: string;
  text: string; // headline colour
  spin?: boolean; // animated ring
}

const LEVELS: CrownLevel[] = [
  {
    level: 1, name: "Crowned", tagline: "First to 100% today", crown: "👑",
    ring: "linear-gradient(135deg,#ffd166,#fff1b8,#c99a1e)", glow: "rgba(255,209,102,0.75)", text: "#ffd166",
  },
  {
    level: 2, name: "Back-to-Back", tagline: "2 crowns in a row. Getting greedy.", crown: "👑", side: "🔥",
    ring: "linear-gradient(135deg,#ff6b1a,#ffd166,#ff3d00)", glow: "rgba(255,107,26,0.85)", text: "#ff8a3d",
  },
  {
    level: 3, name: "Three-Peat", tagline: "3 days straight. Ice cold.", crown: "👑", side: "💎",
    ring: "conic-gradient(from 0deg,#67e8f9,#e0f2fe,#38bdf8,#a5f3fc,#67e8f9)", glow: "rgba(103,232,249,0.85)", text: "#67e8f9", spin: true,
  },
  {
    level: 4, name: "Untouchable", tagline: "4 in a row. Somebody stop them.", crown: "👑", side: "⚡",
    ring: "conic-gradient(from 0deg,#a78bfa,#f0abfc,#7c3aed,#c4b5fd,#a78bfa)", glow: "rgba(167,139,250,0.9)", text: "#c4b5fd", spin: true,
  },
  {
    level: 5, name: "Emperor", tagline: "5+ straight. The squad bows.", crown: "👑", side: "🌌",
    ring: "conic-gradient(from 0deg,#2cf58b,#60a5fa,#a78bfa,#f472b6,#ff6b1a,#ffd166,#2cf58b)", glow: "rgba(244,114,182,0.9)", text: "#f0abfc", spin: true,
  },
];

export function crownLevel(streak: number): CrownLevel {
  return LEVELS[Math.max(0, Math.min(LEVELS.length, streak) - 1)]!;
}
