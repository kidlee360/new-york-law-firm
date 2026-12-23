export function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 dark:border-slate-800">
        <h2 className="font-semibold">{title}</h2>
        {aside}
      </div>
      <div className="p-6 space-y-6">{children}</div>
    </section>
  );
}

/** The part of a section for adding something new, set apart from what's already there. */
export function AddPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-4 space-y-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </div>
  );
}

export const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="text-sm text-slate-500 dark:text-slate-400">{children}</p>
);
