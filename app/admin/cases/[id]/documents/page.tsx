import type { Metadata } from "next";
import { Trash2 } from "lucide-react";
import DocumentDownloadButton from "@/components/documents/download-button";
import type { Asset } from "@/components/docs/types";
import { figuresOf, fullName, sidesOf } from "@/lib/case";
import { formatTimestamp } from "@/lib/dates";
import ActionButton from "../action-button";
import { getCase, type CaseProps } from "../data";
import FileUploadClient from "../file-upload-client";
import { deleteDocument } from "../form/actions";
import { Empty, Section } from "../section";
import { ShareButton } from "../share-button";
import { PdfButtons } from "./pdf-buttons";

export const metadata: Metadata = { title: "Documents" };

type File = { id: string; file_name: string; file_path: string; file_size: number | null; category: string | null; visibility: string; created_at: string };

export default async function CaseDocuments({ params }: CaseProps) {
  const { id } = await params;
  const { caseData, supabase } = await getCase(id);
  const { data, error } = await supabase.from("cases")
    .select("documents (id, file_name, file_path, file_size, category, visibility, created_at), assets (asset_type, estimated_value, description)")
    .eq("id", id).order("created_at", { referencedTable: "documents", ascending: false })
    .single<{ documents: File[]; assets: Asset[] }>();
  if (error) throw error;
  const { plaintiff, defendant, clientRole } = sidesOf(caseData.parties);

  return (
    <div className="space-y-8">
      <Section title="Files" aside={<FileUploadClient caseId={id} />}>
        {!data.documents.length && <Empty>No documents uploaded yet.</Empty>}
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {data.documents.map((d) => (
            <li key={d.id} className="flex items-start justify-between gap-4 py-4 first:pt-0">
              <div className="min-w-0 space-y-1 break-words">
                <DocumentDownloadButton filePath={d.file_path} fileName={d.file_name} />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {d.category} · {((d.file_size ?? 0) / 1024 / 1024).toFixed(2)} MB · {formatTimestamp(d.created_at)}
                </p>
                <ShareButton caseId={id} table="documents" id={d.id} shared={d.visibility === "shared"} />
              </div>
              <ActionButton action={deleteDocument.bind(null, id, d.id)} confirmMessage={`Permanently delete "${d.file_name}"?`}
                label={`Delete ${d.file_name}`} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></ActionButton>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Generate court forms">
        <Empty>These use the details saved on the case. Check them before filing.</Empty>
        <div className="max-w-md">
          <PdfButtons assets={data.assets} caseData={{
            case_number: caseData.case_number ?? "", court_index_number: caseData.court_index_number,
            plaintiff_name: fullName(plaintiff), defendant_name: fullName(defendant), client_role: clientRole,
            ...figuresOf(caseData).worksheet,
          }} />
        </div>
      </Section>
    </div>
  );
}
