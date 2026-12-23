"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isCurrent, type MenuItem } from "@/lib/menu";
import { cn } from "@/lib/utils";

export function MainMenu({ items }: { items: MenuItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Main menu" className="flex gap-1">
      {items.map((item) => {
        const current = isCurrent(item, path);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-2 text-sm font-medium transition-colors",
              current
                ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
