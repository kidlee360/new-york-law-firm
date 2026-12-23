import { Suspense } from "react";
import { AppShell, ShellLoading } from "@/components/app-shell";
import { requireStaff } from "@/lib/auth";

async function StaffOnly({ children }: { children: React.ReactNode }) {
  return <AppShell user={await requireStaff()}>{children}</AppShell>;
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<ShellLoading />}><StaffOnly>{children}</StaffOnly></Suspense>;
}
