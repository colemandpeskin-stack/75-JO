"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MailCheck } from "lucide-react";
import { exitDemo, getApi } from "@/lib/api";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { DemoButton } from "@/components/app/landing-actions";
import { errorMessage } from "@/lib/utils";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/today";
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [name, setName] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState<"confirm" | "reset" | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isSupabaseConfigured) {
      setError("Supabase isn't configured yet — explore the demo, or add your keys to .env.local.");
      return;
    }
    exitDemo();
    const api = getApi();
    setLoading(true);
    try {
      if (mode === "signup") {
        if (password.length < 8) throw new Error("Use at least 8 characters for your password");
        const { needsConfirmation } = await api.signUp(email.trim(), password, name.trim());
        if (needsConfirmation) setSent("confirm");
        else router.replace("/onboarding");
      } else {
        await api.signIn(email.trim(), password);
        router.replace(next.startsWith("/") ? next : "/today");
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function reset() {
    setError(null);
    if (!email) return setError("Enter your email first");
    try {
      exitDemo();
      await getApi().resetPassword(email.trim());
      setSent("reset");
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="pt-safe mx-auto flex min-h-dvh max-w-sm flex-col px-6 py-10">
      <Link href="/" className="font-display text-3xl font-black tracking-tight">
        80<span className="text-volt">HARD</span>
      </Link>
      <div className="my-auto py-10">
        {sent ? (
          <div className="animate-rise text-center">
            <MailCheck className="mx-auto size-12 text-volt" />
            <h1 className="mt-4 font-display text-4xl font-black italic">Check your inbox</h1>
            <p className="mt-2 text-muted">
              {sent === "confirm"
                ? `We sent a confirmation link to ${email}. Tap it to finish creating your account.`
                : `If an account exists for ${email}, a reset link is on its way.`}
            </p>
          </div>
        ) : (
          <>
            <h1 className="font-display text-5xl font-black italic leading-none">{mode === "signup" ? "Lock in." : "Welcome back."}</h1>
            <p className="mt-3 text-muted">{mode === "signup" ? "Create your account. Day one starts when you say so." : "Sign in to keep your streak alive."}</p>
            <form onSubmit={submit} className="mt-8 space-y-4">
              {mode === "signup" && (
                <Field label="Name">
                  <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Rivera" autoComplete="name" required maxLength={40} />
                </Field>
              )}
              <Field label="Email">
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@school.edu" autoComplete="email" required />
              </Field>
              <Field label="Password">
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "signup" ? "8+ characters" : "••••••••"}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  required
                  minLength={mode === "signup" ? 8 : undefined}
                />
              </Field>
              {error && <p className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>}
              <Button type="submit" size="lg" className="w-full" loading={loading}>
                {mode === "signup" ? "Create account" : "Sign in"}
              </Button>
            </form>
            {mode === "login" && (
              <button onClick={reset} className="mt-4 text-sm text-muted hover:text-fg">
                Forgot password?
              </button>
            )}
            <div className="my-8 flex items-center gap-3 text-xs text-dim">
              <div className="h-px flex-1 bg-line" /> or <div className="h-px flex-1 bg-line" />
            </div>
            <DemoButton className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-line text-sm font-semibold hover:border-fg/40" />
          </>
        )}
      </div>
      <p className="text-center text-sm text-muted">
        {mode === "signup" ? (
          <>
            Already locked in?{" "}
            <Link href="/login" className="font-semibold text-fg">
              Sign in
            </Link>
          </>
        ) : (
          <>
            New here?{" "}
            <Link href="/signup" className="font-semibold text-fg">
              Create an account
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
