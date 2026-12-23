'use client'

import { FileIcon } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';

export default function DocumentDownloadButton({ filePath, fileName }: { filePath: string; fileName: string }) {
  const handleDownload = async () => {
    // Storage rules decide who may open the file. The link works for one minute.
    const { data, error } = await createClient().storage.from('case-files')
      .createSignedUrl(filePath, 60, { download: fileName });
    if (error) toast.error(`${fileName} couldn't be opened.`);
    else window.location.assign(data.signedUrl);
  };

  return (
    <div className="flex items-center gap-3">
      <FileIcon className="h-4 w-4 text-blue-500 shrink-0" />
      <button type="button" onClick={handleDownload}
        className="text-sm font-medium text-left transition-colors text-slate-700 dark:text-slate-300 hover:text-blue-600 hover:underline">
        {fileName}
      </button>
    </div>
  );
}
