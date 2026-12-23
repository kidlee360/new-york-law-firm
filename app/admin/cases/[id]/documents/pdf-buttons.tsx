"use client";

import dynamic from "next/dynamic";

// The PDF library only runs in the browser.
export const PdfButtons = dynamic(() => import("./pdf-links").then((m) => m.PdfLinks), {
  ssr: false,
  loading: () => <p className="text-sm text-slate-500">Preparing documents...</p>,
});
