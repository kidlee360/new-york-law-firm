'use client'

import { Loader2, UploadCloud } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { recordDocument } from "./form/actions";

const MAX_MB = 50; // Supabase's default limit per file

// Files go straight from the browser to storage. Sending them through the app
// server failed above 1 MB, and hosts such as Vercel cap requests at a few MB.
export default function FileUploadClient({ caseId }: { caseId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState("Discovery");
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File) => {
    if (file.size > MAX_MB * 1024 * 1024) {
      toast.error(`That file is larger than ${MAX_MB} MB.`);
      return;
    }
    setUploading(true);
    const files = createClient().storage.from("case-files");
    // Storage rejects some characters. The original name is kept on the record.
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-100);
    const path = `${caseId}/${crypto.randomUUID()}-${safeName}`;
    try {
      const { error } = await files.upload(path, file);
      if (error) throw error;
      try {
        await recordDocument(caseId, { path, name: file.name, size: file.size, type: file.type, category });
      } catch (recordError) {
        await files.remove([path]);
        throw recordError;
      }
      toast.success(`${file.name} uploaded.`);
    } catch {
      toast.error(`${file.name} couldn't be uploaded. Please try again.`);
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="flex gap-2">
      <select value={category} onChange={(e) => setCategory(e.target.value)} disabled={uploading} aria-label="Document category"
        className="text-xs border-slate-200 dark:border-slate-700 rounded-md py-1 bg-white dark:bg-slate-800 dark:text-slate-300">
        <option value="Discovery">Discovery</option>
        <option value="Pleading">Pleading</option>
        <option value="Financial">Financial</option>
        <option value="Correspondence">Correspondence</option>
      </select>
      <input ref={input} type="file" id="file-upload" className="sr-only" disabled={uploading}
        onChange={(e) => { const file = e.target.files?.[0]; if (file) upload(file); }} />
      <label htmlFor="file-upload" aria-disabled={uploading}
        className={`flex items-center gap-2 bg-white border border-slate-300 text-slate-700 px-3 py-1.5 rounded-lg text-xs dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300 font-bold transition-colors ${uploading ? "opacity-70 cursor-not-allowed" : "cursor-pointer hover:bg-slate-50"}`}>
        {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UploadCloud className="h-3.5 w-3.5" />}
        {uploading ? "Uploading..." : "Upload File"}
      </label>
    </div>
  );
}
