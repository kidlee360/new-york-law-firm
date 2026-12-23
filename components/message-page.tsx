/** A short explanation with a way forward. Used by the error and "not found" pages. */
export function MessagePage({ title, children, actions }: { title: string; children: React.ReactNode; actions: React.ReactNode }) {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-2xl font-bold">{title}</h1>
      <div className="max-w-md space-y-2 text-slate-500 dark:text-slate-400">{children}</div>
      <div className="flex flex-wrap justify-center gap-3">{actions}</div>
    </main>
  );
}
