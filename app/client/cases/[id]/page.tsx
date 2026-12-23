import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/breadcrumbs";
import DocumentDownloadButton from "@/components/documents/download-button";
import { getClientCase } from "@/app/client/portal/queries";
import { requireClient } from "@/lib/auth";
import { formatDay, formatTimestamp } from "@/lib/dates";

export const metadata: Metadata = { title: "My case" };

function Section({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-4">
      <h2 className="font-semibold">{title}</h2>
      {children.length ? <ul className="space-y-4">{children}</ul> : <p className="text-sm text-slate-500 dark:text-slate-400">{empty}</p>}
    </section>
  );
}

async function ClientCase({ params }: { params: Promise<{ id: string }> }) {
  await requireClient();
  const data = await getClientCase((await params).id);
  if (!data) notFound();

  return (
    <main className="px-4 sm:px-8 py-8 max-w-5xl mx-auto space-y-8">
      <Breadcrumbs trail={[{ label: "My cases", href: "/client/portal" }, { label: data.case_number || "Case" }]} />
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Your case</h1>
        <p className="text-slate-500 dark:text-slate-400">
          {data.case_number} · <span className="capitalize">{data.status}</span>
          {data.date_filed && ` · Filed ${formatDay(data.date_filed)}`}
        </p>
      </header>
      <Section title="Updates from your legal team" empty="No updates yet.">
        {data.notes.map((n) => (
          <li key={n.id}>
            <p className="text-xs text-slate-500 dark:text-slate-400">{formatTimestamp(n.created_at)}</p>
            <p className="text-sm whitespace-pre-wrap">{n.content}</p>
          </li>
        ))}
      </Section>
      <Section title="Documents" empty="No documents have been shared with you yet.">
        {data.documents.map((d) => (
          <li key={d.id} className="flex justify-between gap-4">
            <DocumentDownloadButton filePath={d.file_path} fileName={d.file_name} />
            <span className="text-xs text-slate-500 dark:text-slate-400">{d.category}</span>
          </li>
        ))}
      </Section>
      <Section title="Key dates" empty="No dates yet.">
        {data.deadlines.map((d) => (
          <li key={d.id} className="flex justify-between gap-4 text-sm">
            <span className={d.completed ? "line-through text-slate-500" : ""}>{d.title}</span>
            <span>{d.completed ? "Done" : formatDay(d.due_date)}</span>
          </li>
        ))}
      </Section>
    </main>
  );
}

export default function ClientCasePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="p-8 text-slate-500">Loading your case...</div>}>
      <ClientCase params={params} />
    </Suspense>
  );
}
