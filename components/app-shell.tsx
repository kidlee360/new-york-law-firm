import Link from "next/link";
import { Scale } from "lucide-react";
import { LogoutButton } from "@/components/logout-button";
import { MainMenu } from "@/components/main-menu";
import { ModeToggle } from "@/components/mode-toggle";
import type { CurrentUser } from "@/lib/auth";
import { menuFor } from "@/lib/menu";
import { homePathFor } from "@/lib/roles";

/** The frame around every signed-in page: logo, menu, account. */
export function AppShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 py-2">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center gap-x-6 gap-y-1">
          <Link href={homePathFor(user.role)} className="flex items-center gap-2 py-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <Scale className="h-5 w-5" /> LegalCase NY
          </Link>
          {/* On a phone the menu gets its own row, under the logo and account. */}
          <div className="order-last w-full sm:order-none sm:w-auto"><MainMenu items={menuFor(user.role)} /></div>
          <div className="ml-auto flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
            <span className="hidden md:inline">
              {user.fullName || user.email} <span className="capitalize">({user.role})</span>
            </span>
            <ModeToggle />
            <LogoutButton />
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}

export function ShellLoading() {
  return <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-8 text-slate-500">Loading...</div>;
}
