import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { requireStaff } from "@/lib/auth";

async function StaffOnly({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  return (
    <>
      <AppHeader user={user} />
      {children}
    </>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="p-8 text-slate-500">Loading...</div>}>
      <StaffOnly>{children}</StaffOnly>
    </Suspense>
  );
}
