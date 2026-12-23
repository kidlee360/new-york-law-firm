import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { requireClient } from "@/lib/auth";

async function ClientOnly({ children }: { children: React.ReactNode }) {
  const user = await requireClient();
  return (
    <>
      <AppHeader user={user} />
      {children}
    </>
  );
}

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="p-8 text-slate-500">Loading...</div>}>
      <ClientOnly>{children}</ClientOnly>
    </Suspense>
  );
}
