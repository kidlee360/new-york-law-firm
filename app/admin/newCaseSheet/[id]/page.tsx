import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireStaff } from "@/lib/auth";
import { readIntake } from "@/lib/intake";
import { createClient } from "@/lib/supabase/server";
import { isNotFound } from "@/lib/supabase/errors";
import { IntakeWizard } from "./wizard";

export const metadata: Metadata = { title: "New case" };

type Props = { params: Promise<{ id: string }> };

async function Intake({ params }: Props) {
  const user = await requireStaff();
  const { id } = await params;
  const supabase = await createClient();
  const { data: draft, error } = await supabase.from("intake_drafts").select("data").eq("id", id).maybeSingle();
  if (isNotFound(error)) notFound(); // not a valid address
  if (error) throw error;

  // The key gives each intake its own form, so starting another never shows the last one.
  return <IntakeWizard key={id} id={id} saved={draft ? readIntake(draft.data) : null} canClearConflicts={user.role !== "paralegal"} />;
}

export default function IntakePage({ params }: Props) {
  return <Suspense fallback={<p className="p-8 text-slate-500">Loading intake...</p>}><Intake params={params} /></Suspense>;
}
