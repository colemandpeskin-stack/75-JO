"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { enterDemo, getApi, isDemoActive } from "@/lib/api";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export function DemoButton({ className }: { className?: string }) {
  const router = useRouter();
  return (
    <button
      onClick={() => {
        enterDemo();
        router.push("/today");
      }}
      className={
        className ??
        "inline-flex h-14 items-center justify-center gap-2 rounded-full border border-line px-8 font-semibold text-fg transition hover:border-fg/40 active:scale-95"
      }
    >
      <Play className="size-4" /> Explore the demo
    </button>
  );
}

/** Signed-in users opening the landing page go straight to Today. */
export function SessionRedirect() {
  const router = useRouter();
  useEffect(() => {
    if (!isSupabaseConfigured || isDemoActive()) return;
    getApi()
      .getSession()
      .then((s) => s && router.replace("/today"))
      .catch(() => {});
  }, [router]);
  return null;
}
