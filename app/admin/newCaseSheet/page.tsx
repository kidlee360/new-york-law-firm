"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Gives every new intake its own address, so its draft can be reopened or refreshed.
 * Done in the browser on purpose: a redirect from the server gets cached, and a second
 * "New case" would then reopen the previous client's intake.
 */
export default function NewCasePage() {
  const router = useRouter();
  useEffect(() => router.replace(`/admin/newCaseSheet/${crypto.randomUUID()}`), [router]);
  return <p className="p-8 text-slate-500">Starting a new case...</p>;
}
