'use client'

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const TABS = { Overview: '', People: '/people', Finances: '/finances', Documents: '/documents', Notes: '/notes' };

export function Tabs({ caseId }: { caseId: string }) {
  const path = usePathname();
  return (
    <nav aria-label="Case sections" className="-mb-px flex gap-5 overflow-x-auto">
      {Object.entries(TABS).map(([label, tab]) => {
        const href = `/admin/cases/${caseId}${tab}`;
        const current = path === href;
        return (
          <Link key={label} href={href} aria-current={current ? 'page' : undefined}
            className={cn('border-b-2 py-3 text-sm font-medium whitespace-nowrap', current
              ? 'border-blue-600 text-slate-900 dark:text-white'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white')}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
