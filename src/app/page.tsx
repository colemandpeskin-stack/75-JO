import Link from "next/link";
import { ArrowRight, Droplets, Dumbbell, BookOpen, Camera, Lock, Trophy, Users, Sparkles } from "lucide-react";
import { DemoButton, SessionRedirect } from "@/components/app/landing-actions";
import { CORE_RULES } from "@/lib/challenge";

const STATS = [
  { n: "80", l: "Days" },
  { n: "2×45", l: "Workouts" },
  { n: "1 gal", l: "Water" },
  { n: "10", l: "Pages" },
];

const FEATURES = [
  { icon: Trophy, title: "Squad leaderboards", body: "Daily, weekly and all-time rankings on consistency — never weight, never physique." },
  { icon: Users, title: "Private groups", body: "Invite your roommates, team or group chat with a link. Feed, reactions, accountability." },
  { icon: Lock, title: "Private by default", body: "Journals, body weight and progress photos stay yours unless you choose to share." },
  { icon: Sparkles, title: "Rush passes", body: "Five optional exceptions on squad-designated dates for 21+ members. Every other rule still applies." },
];

export default function Landing() {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <SessionRedirect />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full opacity-25 blur-3xl"
        style={{ background: "radial-gradient(closest-side, #2cf58b, transparent)" }}
      />
      <header className="pt-safe relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <span className="font-display text-2xl font-black tracking-tight">
          80<span className="text-volt">HARD</span>
        </span>
        <div className="flex items-center gap-2">
          <Link href="/login" className="rounded-full px-4 py-2 text-sm font-semibold text-muted hover:text-fg">
            Sign in
          </Link>
          <Link href="/signup" className="rounded-full bg-fg px-4 py-2 text-sm font-semibold text-black">
            Join
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-5">
        <section className="pb-16 pt-10 sm:pt-20">
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-volt animate-rise">The Generational Lock-In</p>
          <h1 className="mt-4 font-display text-[19vw] font-black italic leading-[0.82] tracking-tight sm:text-[150px] animate-rise">
            80 days.
            <br />
            <span className="text-volt">No days off.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted animate-rise">
            The social fitness challenge for college students and friend groups. Two workouts, clean eating, real reading and a gallon of water — every day, together.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/signup" className="inline-flex h-14 items-center justify-center gap-2 rounded-full bg-volt px-8 font-bold text-black transition active:scale-95">
              Start your 80 <ArrowRight className="size-5" />
            </Link>
            <DemoButton />
          </div>
        </section>

        <section className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-4">
          {STATS.map((s) => (
            <div key={s.l} className="bg-bg p-6">
              <div className="font-display text-5xl font-black italic tabular">{s.n}</div>
              <div className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-muted">{s.l}</div>
            </div>
          ))}
        </section>

        <section className="py-20">
          <h2 className="font-display text-4xl font-black italic sm:text-6xl">The standard.</h2>
          <p className="mt-2 text-muted">Ten core requirements. Every day. Plus lifestyle goals your squad sets before day one.</p>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CORE_RULES.map((r, i) => (
              <div key={r.title} className="rounded-2xl border border-line bg-surface p-5">
                <div className="font-display text-sm font-bold text-volt">{String(i + 1).padStart(2, "0")}</div>
                <div className="mt-1 font-semibold">{r.title}</div>
                <div className="mt-1 text-sm text-muted">{r.body}</div>
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-2 text-xs text-muted">
            {[Dumbbell, Droplets, BookOpen, Camera].map((Icon, i) => (
              <Icon key={i} className="size-5 text-dim" />
            ))}
            <Link href="/rules" className="ml-2 font-semibold text-fg underline underline-offset-4">
              Read the full rules
            </Link>
          </div>
        </section>

        <section className="grid gap-4 pb-20 sm:grid-cols-2">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-3xl border border-line bg-surface p-7">
              <Icon className="size-6 text-volt" />
              <h3 className="mt-4 font-display text-2xl font-bold">{title}</h3>
              <p className="mt-2 text-muted">{body}</p>
            </div>
          ))}
        </section>

        <section className="mb-20 rounded-3xl border border-line bg-gradient-to-br from-[#0f1f16] to-bg p-10 text-center">
          <h2 className="font-display text-5xl font-black italic">Lock in with your people.</h2>
          <p className="mx-auto mt-3 max-w-md text-muted">Install it on your home screen. Free, forever, for you and your friends.</p>
          <Link href="/signup" className="mt-8 inline-flex h-14 items-center gap-2 rounded-full bg-volt px-8 font-bold text-black">
            Create your squad <ArrowRight className="size-5" />
          </Link>
        </section>
      </main>

      <footer className="pb-safe relative z-10 border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-8 text-xs text-muted sm:flex-row sm:justify-between">
          <span>© {new Date().getFullYear()} 80 HARD. Not medical advice — check with a professional before starting.</span>
          <span className="flex gap-4">
            <Link href="/rules">Rules</Link>
            <Link href="/diet">Diet guide</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
