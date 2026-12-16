"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { BrandLockup } from "@/components/brand";
import { ReadOnlyProvider } from "@/components/read-only";

const NAV = [
  { href: "/meetings", label: "Meetings" },
  { href: "/speakers", label: "Speakers" },
  { href: "/search", label: "Search & Recall" },
];

export function AppShell({
  userName,
  isDemo = false,
  children,
}: {
  userName: string;
  isDemo?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 sm:h-14 sm:flex-nowrap sm:py-0">
          <div className="flex min-w-0 items-center gap-6">
            <Link href="/meetings" aria-label="Banner Recall meetings">
              <BrandLockup />
            </Link>
          </div>
          <nav
            aria-label="Main"
            className="order-3 flex w-full items-center gap-1 overflow-x-auto pb-1 sm:order-none sm:w-auto sm:pb-0"
          >
              {NAV.map((item) => {
                const active = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-md px-3 py-1.5 text-sm ${
                      active
                        ? "bg-accent-soft font-medium text-accent-strong"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
            })}
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-muted sm:inline">
              {userName}
            </span>
            <button
              onClick={signOut}
              className="rounded-md border border-border px-3 py-1.5 text-sm text-muted hover:text-foreground"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>
      {isDemo && (
        <div className="border-b border-border bg-accent-soft/60">
          <p className="mx-auto max-w-6xl px-4 py-2 text-sm text-accent-strong">
            You are viewing the read-only demo with sample meetings. Search
            and recall work; creating, uploading, editing, and deleting are
            disabled.
          </p>
        </div>
      )}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <ReadOnlyProvider readOnly={isDemo}>{children}</ReadOnlyProvider>
      </main>
      <footer className="border-t border-border">
        <p className="mx-auto max-w-6xl px-4 py-3 text-xs text-muted">
          Built by{" "}
          <a
            href="https://mayowamakinde.dev"
            className="font-medium text-accent hover:underline"
          >
            Mayowa Makinde
          </a>{" "}
          · Meetings remembered. Decisions preserved. Actions clear.
        </p>
      </footer>
    </div>
  );
}
