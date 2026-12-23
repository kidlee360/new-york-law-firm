"use client";

import { useState } from "react";
import type { InviteResult } from "@/lib/invitations";

/** Shows what happened to an invitation, with the link to copy if there is one. */
export function InviteLink({ result }: { result: InviteResult | null }) {
  const [copied, setCopied] = useState(false);
  if (!result) return null;
  if (!result.ok) return <p role="alert" className="text-sm text-red-600 dark:text-red-400">{result.message}</p>;
  return (
    <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
      <p role="status">{result.message}</p>
      {result.link && (
        <div className="flex gap-2">
          <input readOnly value={result.link} aria-label="Invitation link" onFocus={(e) => e.target.select()}
            className="flex-1 min-w-0 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-md px-2 py-1 text-xs" />
          <button type="button" className="border border-slate-300 dark:border-slate-700 rounded-md px-3 py-1 text-xs font-medium"
            onClick={async () => { await navigator.clipboard.writeText(result.link!); setCopied(true); }}>
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
    </div>
  );
}
