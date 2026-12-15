"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PRODUCT_NAME } from "@/lib/constants";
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
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-6">
            <Link
              href="/meetings"
              className="text-base font-semibold tracking-tight"
            >
              {PRODUCT_NAME}
            </Link>
            <nav aria-label="Main" className="flex items-center gap-1">
              {NAV.map((item) => {
                const active = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-md px-3 py-1.5 text-sm ${
                      active
                        ? "bg-stone-100 font-medium text-foreground"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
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
        <div className="border-b border-teal-100 bg-teal-50">
          <p className="mx-auto max-w-6xl px-4 py-2 text-sm text-teal-900">
            You are viewing the read-only demo with sample meetings. Search
            and recall work; creating, uploading, editing, and deleting are
            disabled.
          </p>
        </div>
      )}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <ReadOnlyProvider readOnly={isDemo}>{children}</ReadOnlyProvider>
      </main>
    </div>
  );
}
