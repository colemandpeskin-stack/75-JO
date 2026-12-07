"use client";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

export function PublicPage({ eyebrow, title, children }: { eyebrow: string; title: string; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <div className="pt-safe mx-auto max-w-2xl px-5 pb-16">
      <div className="flex items-center justify-between py-5">
        <button
          onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
          className="-ml-2 flex items-center gap-1 rounded-full p-2 text-sm text-muted hover:text-fg"
        >
          <ArrowLeft className="size-5" /> Back
        </button>
        <span className="font-display text-xl font-black">
          80<span className="text-volt">HARD</span>
        </span>
      </div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-volt">{eyebrow}</p>
      <h1 className="mb-6 mt-1 font-display text-5xl font-black italic leading-none">{title}</h1>
      {children}
    </div>
  );
}
