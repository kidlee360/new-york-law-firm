import { Suspense } from 'react';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { fullName, sidesOf, STATUSES } from '@/lib/case';
import { getCase, type CaseProps } from './data';
import { Tabs } from './tabs';

async function CaseHeader({ params }: CaseProps) {
  const { id } = await params;
  const { caseData } = await getCase(id);
  const { client, clientRole, plaintiff, defendant } = sidesOf(caseData.parties);
  return (
    <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-5 space-y-3">
        <Breadcrumbs trail={[{ label: 'Cases', href: '/admin/dashboard' }, { label: caseData.case_number || 'Case' }]} />
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight break-words">
            {client ? `${fullName(plaintiff)} v. ${fullName(defendant)}` : caseData.case_number || 'Case'}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {STATUSES[caseData.status ?? ''] ?? 'No status'}
            {client && ` · We represent ${fullName(client)}, the ${clientRole}`}
          </p>
        </div>
        <Tabs caseId={id} />
      </div>
    </header>
  );
}

export default function CaseLayout({ params, children }: CaseProps & { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={<div className="p-8 text-slate-500">Loading case...</div>}>
        <CaseHeader params={params} />
      </Suspense>
      <main className="max-w-6xl mx-auto px-4 sm:px-8 py-8">
        <Suspense fallback={null}>{children}</Suspense>
      </main>
    </>
  );
}
