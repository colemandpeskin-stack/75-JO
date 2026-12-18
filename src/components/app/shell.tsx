"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck2, Flame, Home, Rss, Sparkles, Trophy, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useApp } from "./app-provider";
import { DemoBanner } from "./demo-banner";
import { ReminderScheduler } from "./reminders";
import { DailyQuote } from "./daily-quote";
import { AwardWatcher } from "@/components/badges/awards";
import { WrappedWatcher } from "@/components/wrapped/wrapped";

const NAV_ALL = [
  { href: "/today", label: "Today", icon: Home },
  { href: "/progress", label: "Progress", icon: CalendarCheck2 },
  { href: "/coach", label: "Coach", icon: Sparkles },
  { href: "/feed", label: "Feed", icon: Rss },
  { href: "/squad", label: "Squad", icon: Trophy },
  { href: "/me", label: "Me", icon: User },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { api, me, day, phase } = useApp();
  const game = !!me.group?.flex; // Level Up squad: a game, separate from 75 JO
  const NAV = game ? NAV_ALL.filter((n) => n.href !== "/progress" && n.href !== "/coach") : NAV_ALL;
  const active = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <div className="min-h-dvh">
      {api.mode === "demo" && <DemoBanner />}
      <ReminderScheduler />
      <DailyQuote />
      {!game && <AwardWatcher />}
      {!game && <WrappedWatcher />}
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-bg px-5 py-8 lg:flex">
        <Link href="/today" className="font-display text-3xl font-black tracking-tight">
          75 <span className="text-volt">JO</span>
        </Link>
        <p className="mt-1 text-xs text-muted">The Generational Lock-In.</p>
        <nav className="mt-10 flex flex-col gap-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
                active(href) ? "bg-surface-2 text-fg" : "text-muted hover:text-fg",
              )}
            >
              <Icon className={cn("size-5", active(href) && "text-volt")} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto rounded-2xl border border-line bg-surface p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">{me.group?.name ?? "No squad"}</p>
          <p className="mt-1 flex items-center gap-1.5 font-display text-2xl font-bold">
            <Flame className="size-5 text-flame" />
            {game ? "🎮 Level Up" : phase === "upcoming" ? "Starts soon" : phase === "finished" ? "Complete" : `Day ${day}/75`}
          </p>
        </div>
      </aside>

      <div className="lg:pl-64">
        <main className="mx-auto w-full max-w-2xl px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-[calc(env(safe-area-inset-top)+1rem)] lg:px-8 lg:pb-16 lg:pt-10">
          <div key={pathname} className="animate-page">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/85 backdrop-blur-xl lg:hidden" aria-label="Primary">
        <div className="relative mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${NAV.length}, minmax(0, 1fr))` }}>
          {/* sliding indicator */}
          {NAV.some((n) => active(n.href)) && (
            <span
              aria-hidden
              className="absolute top-0 h-[3px] rounded-b-full bg-volt shadow-[0_0_14px_rgba(44,245,139,0.8)] transition-transform duration-500 ease-[cubic-bezier(0.3,1.3,0.5,1)]"
              style={{ width: `calc(100% / ${NAV.length * 2})`, left: `calc(100% / ${NAV.length * 4})`, transform: `translateX(${NAV.findIndex((n) => active(n.href)) * 200}%)` }}
            />
          )}
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex flex-col items-center gap-1 py-2.5 text-[9.5px] font-semibold uppercase tracking-wide transition-colors duration-300 active:scale-90",
                active(href) ? "text-fg" : "text-dim",
              )}
            >
              <Icon
                key={active(href) ? "on" : "off"}
                className={cn("size-[22px] transition-transform duration-300", active(href) && "text-volt drop-shadow-[0_0_8px_rgba(44,245,139,0.6)] animate-check")}
                strokeWidth={active(href) ? 2.4 : 2}
              />
              {label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
