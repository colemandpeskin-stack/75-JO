import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/public/public-page";
import { CORE_RULES, LIFESTYLE_GOALS } from "@/lib/challenge";

export const metadata: Metadata = { title: "Rules" };

export default function RulesPage() {
  return (
    <PublicPage eyebrow="75 days · no days off" title="The rules">
      <h2 className="mb-3 font-display text-2xl font-bold">Core standard</h2>
      <p className="mb-4 text-sm text-muted">All ten, every day, for a day to count toward your streak.</p>
      <ol className="space-y-2">
        {CORE_RULES.map((r, i) => (
          <li key={r.title} className="flex gap-4 rounded-2xl border border-line bg-surface p-4">
            <span className="font-display text-xl font-black text-volt">{String(i + 1).padStart(2, "0")}</span>
            <div>
              <p className="font-semibold">{r.title}</p>
              <p className="text-sm text-muted">{r.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm text-muted">
        The ten checks: diet, 45-min lift, 45-min cardio, no booze/smoking/nicotine, water, reading (with a page photo), 1 hour of productive work, progress photo, protein, journal. See the{" "}
        <Link href="/diet" className="text-fg underline underline-offset-4">diet guide</Link>.
      </p>

      <h2 className="mb-3 mt-10 font-display text-2xl font-bold">Lifestyle goals</h2>
      <p className="mb-4 text-sm text-muted">They count toward your daily completion %. Squad admins choose which apply (and can add their own) before day one.</p>
      <ul className="space-y-2">
        {LIFESTYLE_GOALS.map((g) => (
          <li key={g.key} className="rounded-2xl border border-line p-4">
            <p className="font-semibold">{g.label}</p>
            <p className="text-sm text-muted">{g.description}</p>
          </li>
        ))}
      </ul>

      <h2 className="mb-3 mt-10 font-display text-2xl font-bold text-rush">Rush passes</h2>
      <ul className="list-disc space-y-2 pl-5 text-sm text-muted">
        <li>Each participant gets five alcohol exceptions for the whole challenge.</li>
        <li>Passes can only be used on the five rush dates your squad designates.</li>
        <li>Only members of legal drinking age (21+) can use them.</li>
        <li>A pass covers alcohol only. Every other requirement still applies that day.</li>
        <li>Unused passes don&apos;t carry over to other dates and can&apos;t be transferred.</li>
        <li>Drinking is always optional and never rewarded. Never drink and drive.</li>
      </ul>

      <h2 className="mb-3 mt-10 font-display text-2xl font-bold text-excused">Health first</h2>
      <ul className="list-disc space-y-2 pl-5 text-sm text-muted">
        <li>Sick or injured? Mark a health-related day. Your streak pauses instead of resetting.</li>
        <li>Recovery and mobility sessions count. Tag a workout as a health modification when you adapt it.</li>
        <li>Water, protein, creatine and sleep targets are adjustable where medically appropriate.</li>
        <li>Leaderboards rank consistency only: never weight, physique or alcohol.</li>
      </ul>
      <p className="mt-10 text-xs text-dim">Not medical advice. Check with a healthcare professional before starting an intense program.</p>
    </PublicPage>
  );
}
