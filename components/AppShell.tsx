"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  History,
  Images,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Upload,
} from "lucide-react";
import { Logo } from "./Logo";
import { useStats } from "./StatsProvider";
import { formatCount, formatUsd } from "@/lib/cost";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/upload", label: "Upload", icon: Upload },
  { href: "/history", label: "History", icon: History },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { stats } = useStats();
  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem("ted-boss-sidebar");
    if (stored === "collapsed") setCollapsed(true);
    setReady(true);
  }, []);

  function toggle() {
    setCollapsed((value) => {
      const next = !value;
      window.localStorage.setItem(
        "ted-boss-sidebar",
        next ? "collapsed" : "expanded",
      );
      return next;
    });
  }

  return (
    <div className="flex min-h-screen">
      <aside
        className={`sticky top-0 flex h-screen shrink-0 flex-col border-r border-[var(--line)] bg-[rgba(12,12,14,0.92)] backdrop-blur-xl transition-[width] duration-300 ${
          collapsed ? "w-[76px]" : "w-[240px]"
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-[var(--line)] ${
            collapsed ? "justify-center px-2" : "gap-3 px-4"
          }`}
        >
          <span className="text-gold">
            <Logo className="h-9 w-9" />
          </span>
          {!collapsed && (
            <div className="min-w-0">
              <p className="font-serif text-lg leading-none tracking-[0.18em] text-cream">
                TED BOSS
              </p>
              <p className="mt-1 text-[10px] uppercase tracking-[0.28em] text-muted">
                Image Studio
              </p>
            </div>
          )}
        </div>

        <nav className="flex flex-1 flex-col gap-1 p-3">
          {NAV.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className={`group flex items-center rounded-xl transition-colors ${
                  collapsed ? "justify-center px-0 py-3" : "gap-3 px-3 py-2.5"
                } ${
                  active
                    ? "bg-gold/12 text-gold"
                    : "text-muted hover:bg-white/4 hover:text-cream"
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                {!collapsed && (
                  <span className="text-sm font-medium tracking-wide">
                    {item.label}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[var(--line)] p-3">
          <button
            type="button"
            onClick={toggle}
            className={`flex w-full items-center rounded-xl px-3 py-2.5 text-muted transition-colors hover:bg-white/4 hover:text-cream ${
              collapsed ? "justify-center px-0" : "gap-3"
            }`}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-[18px] w-[18px]" />
            ) : (
              <>
                <PanelLeftClose className="h-[18px] w-[18px]" />
                <span className="text-sm">Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[var(--line)] bg-[rgba(10,10,11,0.8)] px-6 backdrop-blur-xl">
          <div className="flex items-center gap-3 text-gold md:hidden">
            <Logo className="h-8 w-8" />
            <span className="font-serif tracking-[0.16em]">TED BOSS</span>
          </div>
          <div className="hidden items-center gap-2 text-muted md:flex">
            <Images className="h-4 w-4 text-gold/80" />
            <span className="text-sm tracking-wide">
              {ready ? "Studio workspace" : "Ted Boss"}
            </span>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <div className="rounded-full border border-[var(--line)] bg-surface-2/80 px-3.5 py-1.5">
              <p className="text-[10px] uppercase tracking-[0.22em] text-muted">
                Handled
              </p>
              <p className="text-sm font-medium text-cream">
                {formatCount(stats.handledImages)}{" "}
                <span className="text-muted">
                  {stats.handledImages === 1 ? "image" : "images"}
                </span>
              </p>
            </div>
            <div className="rounded-full border border-gold/25 bg-gold/8 px-3.5 py-1.5">
              <p className="text-[10px] uppercase tracking-[0.22em] text-gold-soft">
                Cost
              </p>
              <p className="text-sm font-medium text-gold">
                {formatUsd(stats.totalCostUsd)}
              </p>
            </div>
          </div>
        </header>
        <main className="relative flex-1">{children}</main>
      </div>
    </div>
  );
}
