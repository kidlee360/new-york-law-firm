import Link from "next/link";

/** Where this page sits. The last entry is the page itself, so it has no link. */
export function Breadcrumbs({ trail }: { trail: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
        {trail.map(({ label, href }, i) => (
          <li key={label} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden>/</span>}
            {href
              ? <Link href={href} className="hover:underline hover:text-slate-900 dark:hover:text-slate-200">{label}</Link>
              : <span aria-current="page" className="text-slate-900 dark:text-slate-100">{label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
