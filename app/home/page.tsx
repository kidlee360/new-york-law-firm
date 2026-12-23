import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { homePathFor } from "@/lib/roles";

async function SendHome(): Promise<never> {
  const user = await getCurrentUser();
  redirect(user ? homePathFor(user.role) : "/auth/login");
}

/** Sends each person to the right first page for their role. */
export default function HomePage() {
  return <Suspense fallback={<p className="p-8 text-slate-500">Loading...</p>}><SendHome /></Suspense>;
}
