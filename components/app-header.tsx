import Link from "next/link";
import { Scale } from "lucide-react";
import { LogoutButton } from "@/components/logout-button";
import type { CurrentUser } from "@/lib/auth";
import { homePathFor } from "@/lib/roles";

export function AppHeader({ user }: { user: CurrentUser }) {
  return (
    <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-8 py-3">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        <nav className="flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          <Link href={homePathFor(user.role)} className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
            <Scale className="h-5 w-5" /> LegalCase NY
          </Link>
          {user.role === "admin" && (
            <Link href="/admin/staff" className="hover:text-slate-900 dark:hover:text-white">Staff</Link>
          )}
        </nav>
        <div className="flex items-center gap-4 text-sm text-slate-500 dark:text-slate-400">
          <span className="hidden sm:inline">
            {user.fullName || user.email} <span className="capitalize">({user.role})</span>
          </span>
          <LogoutButton />
        </div>
      </div>
    </header>
  );
}
