"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PRODUCT_TAGLINE } from "@/lib/constants";
import { BrandLockup } from "@/components/brand";

/** Only allow same-site relative redirect targets. */
function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/meetings";
  return raw;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNext(searchParams.get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const supabase = createClient();
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="w-full max-w-sm">
      <div className="mb-8 text-center">
        <h1 className="flex justify-center">
          <BrandLockup markClassName="h-11 w-11" textClassName="text-3xl" />
        </h1>
        <p className="mt-2 text-sm text-muted">{PRODUCT_TAGLINE}</p>
      </div>

      <form
        onSubmit={onSubmit}
        className="rounded-2xl border border-border bg-surface p-6 shadow-[0_24px_60px_-36px_rgba(33,29,51,0.5)]"
      >
        <h2 className="mb-4 text-base font-medium">Sign in</h2>

        <label className="mb-3 block text-sm">
          <span className="mb-1 block text-muted">Email</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 outline-none focus:border-accent focus:ring-1 focus:ring-accent"
            autoComplete="email"
          />
        </label>

        <label className="mb-4 block text-sm">
          <span className="mb-1 block text-muted">Password</span>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 outline-none focus:border-accent focus:ring-1 focus:ring-accent"
            autoComplete="current-password"
          />
        </label>

        {error && (
          <p role="alert" className="mb-3 text-sm text-danger">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-md bg-accent px-3 py-2 text-sm font-medium text-white hover:bg-accent-strong disabled:opacity-60"
        >
          {pending ? "Working…" : "Sign in"}
        </button>

        <p className="mt-4 text-center text-sm text-muted">
          Accounts are created by the administrator.{" "}
          <Link href="/" className="text-accent hover:underline">
            Back to the overview
          </Link>
        </p>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
