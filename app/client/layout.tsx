import { Suspense } from "react";
import { AppShell, ShellLoading } from "@/components/app-shell";
import { requireClient } from "@/lib/auth";

async function ClientOnly({ children }: { children: React.ReactNode }) {
  return <AppShell user={await requireClient()}>{children}</AppShell>;
}

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<ShellLoading />}><ClientOnly>{children}</ClientOnly></Suspense>;
}
