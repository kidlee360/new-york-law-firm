import Link from "next/link";
import ActionButton from "@/app/admin/cases/[id]/action-button";
import { discardDraft } from "@/app/admin/newCaseSheet/queries";
import { formatTimestamp } from "@/lib/dates";
import type { DraftRow } from "./queries";

/** Intakes that were started but not opened as cases yet. */
export function Drafts({ drafts, userId }: { drafts: DraftRow[]; userId: string }) {
  if (!drafts.length) return null;
  return (
    <section aria-labelledby="drafts" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
      <h2 id="drafts" className="px-6 py-4 font-semibold border-b border-slate-200 dark:border-slate-800">Unfinished new cases</h2>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {drafts.map((d) => {
          const name = d.client_name || "No client name yet";
          return (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3">
              <div>
                <p className="font-medium">{name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Saved {formatTimestamp(d.updated_at)}{d.created_by !== userId && ` · started by ${d.profiles?.full_name || "someone who has left"}`}
                </p>
              </div>
              <div className="flex items-center gap-4 text-sm font-medium">
                <ActionButton action={discardDraft.bind(null, d.id)} confirmMessage={`Discard the unfinished case for "${name}"? This can't be undone.`}
                  label={`Discard ${name}`} className="text-slate-500 hover:text-red-600">Discard</ActionButton>
                <Link href={`/admin/newCaseSheet/${d.id}`} className="text-blue-600 dark:text-blue-400 hover:underline">Continue</Link>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
