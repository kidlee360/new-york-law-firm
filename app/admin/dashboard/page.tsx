import { Scale, Clock, AlertCircle, FileText } from "lucide-react";
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { requireStaff } from '@/lib/auth';
import { formatDay } from '@/lib/dates';
import { Drafts } from './drafts';
import { DashboardFilters } from './filters';
import { getDashboard, PAGE_SIZE } from './queries';

export const metadata: Metadata = { title: 'Cases' };

type SearchParams = Promise<{ search?: string; status?: string; page?: string }>;

async function DashboardContent({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireStaff();
  const { search, status, page } = await searchParams;
  const currentPage = Math.max(0, Math.floor(Number(page)) || 0);
  const { cases, stats, drafts } = await getDashboard(search, status, currentPage);
  const totalPages = Math.max(1, Math.ceil((cases[0]?.total_count ?? 0) / PAGE_SIZE));

  const pageLink = (target: number) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (status) params.set('status', status);
    if (target > 0) params.set('page', String(target));
    return `?${params}`;
  };

  return (
    <div className="px-4 sm:px-8 py-8 max-w-7xl mx-auto space-y-8">
      <header className="flex flex-wrap justify-between items-end gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Case Management</h1>
          <p className="text-slate-500 dark:text-slate-400">New York Matrimonial Division</p>
        </div>
        <Link className="bg-slate-900 dark:bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors"
         href="/admin/newCaseSheet"
        >
          + New Divorce Case
        </Link>
      </header>

      <Drafts drafts={drafts} userId={user.id} />

      {/* Search and Filters */}
      <DashboardFilters />

      {/* Stats Overview */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatCard title="Active Cases" value={stats.active} icon={<Scale className="h-4 w-4" />} />
        <StatCard title="Pending Service" value={stats.pending_service} icon={<Clock className="h-4 w-4" />} color="text-amber-600 dark:text-amber-500" />
        <StatCard title="Urgent Deadlines" value={stats.urgent_deadlines} icon={<AlertCircle className="h-4 w-4" />} color="text-red-600 dark:text-red-500" />
        <StatCard title="In Discovery" value={stats.in_discovery} icon={<FileText className="h-4 w-4" />} />
      </div>

      {/* Case Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto shadow-sm">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="px-6 py-4 text-sm font-semibold text-slate-700 dark:text-slate-300">Client / Matter</th>
              <th className="px-6 py-4 text-sm font-semibold text-slate-700 dark:text-slate-300">Status</th>
              <th className="px-6 py-4 text-sm font-semibold text-slate-700 dark:text-slate-300">Grounds</th>
              <th className="px-6 py-4 text-sm font-semibold text-slate-700 dark:text-slate-300">Next Deadline</th>
              <th className="px-6 py-4 text-sm font-semibold text-slate-700 dark:text-slate-300 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {cases.map((c) => {
              return (
                <tr key={c.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-medium text-slate-900 dark:text-slate-100">{c.client_name}</div>
                    <div className="text-xs text-slate-400 dark:text-slate-500 font-mono uppercase">{c.case_number || 'UNASSIGNED'}</div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300 capitalize">
                      {c.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">{c.grounds}</td>
                  <td className="px-6 py-4 text-sm">
                    {c.next_deadline_title && c.next_deadline_date ? (
                      <span className="text-amber-700 dark:text-amber-400 font-medium">{c.next_deadline_title} ({formatDay(c.next_deadline_date)})</span>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">No pending tasks</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <Link className="text-sm font-medium text-slate-900 dark:text-blue-400 hover:underline" href={`/admin/cases/${c.id}`}>
                      View File
                    </Link>
                  </td>
                </tr>
              );
            })}
            {cases.length === 0 && (
              <tr><td colSpan={5} className="px-6 py-8 text-center text-slate-500">No cases found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {/* Pagination Controls (Next/Prev buttons) */}
      <div className="flex gap-4 justify-center items-center">
        {currentPage > 0 ? (
          <Link href={pageLink(currentPage - 1)} className="text-slate-900 dark:text-slate-100 hover:underline">
            Previous
          </Link>
        ) : (
          <span className="text-slate-400 dark:text-slate-600">Previous</span>
        )}
        <span className="text-sm dark:text-slate-400">Page {currentPage + 1} of {totalPages}</span>
        {currentPage < totalPages - 1 ? (
          <Link href={pageLink(currentPage + 1)} className="text-slate-900 dark:text-slate-100 hover:underline">
            Next
          </Link>
        ) : (
          <span className="text-slate-400 dark:text-slate-600">Next</span>
        )}
      </div>
    </div>
  );
}

function StatCard({ title, value, icon, color = "text-slate-600" }: any) {
  return (
    <div className="bg-white dark:bg-slate-900 p-6 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{title}</p>
        <div className={color}>{icon}</div>
      </div>
      <div className="text-2xl font-bold mt-2 text-slate-900 dark:text-slate-100">{value}</div>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="px-4 sm:px-8 py-8 max-w-7xl mx-auto space-y-8">
      <div className="animate-pulse">
        <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded w-64 mb-2"></div>
        <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-48"></div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 bg-slate-200 dark:bg-slate-800 rounded-lg"></div>
        ))}
      </div>
    </div>
  );
}

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<LoadingState />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}