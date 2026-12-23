import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isNotFound } from "@/lib/supabase/errors";
import { PdfButtons } from "./pdf-buttons";

export const metadata: Metadata = { title: "Generate documents" };

type Props = { params: Promise<{ id: string }> };

async function Documents({ params }: Props) {
  await requireStaff();
  const { id } = await params;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cases")
    .select("*, parties (first_name, last_name, is_client), assets (asset_type, estimated_value, description)")
    .eq("id", id)
    .single();
  if (isNotFound(error)) notFound();
  if (error) throw error;

  const { parties, assets, ...caseData } = data;
  const nameOf = (isClient: boolean) => {
    const party = parties.find((p: { is_client: boolean }) => p.is_client === isClient);
    return party ? `${party.first_name} ${party.last_name}` : "Unknown";
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6">
      <Breadcrumbs trail={[
        { label: "Cases", href: "/admin/dashboard" },
        { label: caseData.case_number || "Case", href: `/admin/cases/${id}` },
        { label: "Generate documents" },
      ]} />
      <section className="max-w-2xl bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold">Generate documents</h1>
          <p className="text-slate-500 dark:text-slate-400">
            {nameOf(true)} v. {nameOf(false)}. Uses the details last saved on the case.
          </p>
        </div>
        <PdfButtons caseData={{ ...caseData, plaintiff_name: nameOf(true), defendant_name: nameOf(false) }} assets={assets} />
      </section>
    </main>
  );
}

export default function DocumentsPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="p-8 text-slate-500">Loading documents...</div>}>
      <Documents params={params} />
    </Suspense>
  );
}
