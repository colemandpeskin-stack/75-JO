"use client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { exitDemo } from "@/lib/api";

export function DemoBanner() {
  return (
    <div className="pt-safe sticky top-0 z-50 border-b border-flame/30 bg-[#1a0f08]/95 backdrop-blur">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-1.5 text-[11px] lg:pl-64">
        <span className="font-semibold uppercase tracking-[0.16em] text-flame">Demo mode · fictional data</span>
        {isSupabaseConfigured ? (
          <button
            className="font-semibold text-fg underline-offset-2 hover:underline"
            onClick={() => {
              exitDemo();
              window.location.replace("/signup");
            }}
          >
            Create real account
          </button>
        ) : (
          <span className="text-muted">Connect Supabase to go live</span>
        )}
      </div>
    </div>
  );
}
