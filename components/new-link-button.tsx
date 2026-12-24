"use client";

import { useActionState } from "react";
import { InviteLink } from "@/components/invite-link";
import type { InviteResult } from "@/lib/invitations";

/** For someone who has an account but can't get in. */
export function NewLinkButton({ action, name }: { action: () => Promise<InviteResult>; name: string }) {
  const [result, run, pending] = useActionState(action, null);
  return (
    <form action={run} className="space-y-2">
      <button disabled={pending} aria-label={`New password link for ${name}`} className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-60">
        {pending ? "Creating link..." : "New password link"}
      </button>
      <InviteLink result={result} />
    </form>
  );
}
