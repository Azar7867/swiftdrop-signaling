"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Send,
  Download,
  Activity,
  History,
  Settings,
  Menu,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/common/brand-logo";
import { cn } from "@/lib/utils";
import { useSessionStore } from "@/stores/session-store";

const NAV_ITEMS = [
  { href: "/send", label: "Send", icon: Send },
  { href: "/receive", label: "Receive", icon: Download },
  { href: "/transfer", label: "Transfer", icon: Activity },
  { href: "/history", label: "History", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpenPath, setMobileOpenPath] = React.useState<string | null>(null);
  const fileCount = useSessionStore((s) => s.files.length);

  const mobileOpen = mobileOpenPath === pathname;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/70 bg-[#060913]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="focus:outline-none">
          <BrandLogo />
        </Link>

        <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-blue-500/15 text-blue-300 border border-blue-500/25"
                    : "text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent"
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
                {href === "/send" && fileCount > 0 && (
                  <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-500/25 px-1.5 text-[11px] font-semibold text-blue-200">
                    {fileCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() =>
            setMobileOpenPath((prev) => (prev === pathname ? null : pathname))
          }
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/70 text-slate-200 md:hidden"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-800/80 bg-[#060913]/95 px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileOpenPath(null)}
                  className={cn(
                    "flex items-center justify-between rounded-xl px-4 py-3 text-sm font-medium transition-colors",
                    active
                      ? "bg-blue-500/15 text-blue-300 border border-blue-500/25"
                      : "text-slate-300 hover:bg-slate-800/60 hover:text-white"
                  )}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4" />
                    {label}
                  </span>
                  {href === "/send" && fileCount > 0 && (
                    <span className="rounded-full bg-blue-500/25 px-2 py-0.5 text-xs text-blue-200">
                      {fileCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}
