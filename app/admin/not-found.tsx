import Link from "next/link";
import { MessagePage } from "@/components/message-page";
import { Button } from "@/components/ui/button";

export default function CaseNotFound() {
  return (
    <MessagePage title="Case not found" actions={<Button asChild><Link href="/admin/dashboard">See my cases</Link></Button>}>
      <p>This case has been deleted, or you aren&apos;t assigned to it. An admin can assign you.</p>
    </MessagePage>
  );
}
