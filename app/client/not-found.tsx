import Link from "next/link";
import { MessagePage } from "@/components/message-page";
import { Button } from "@/components/ui/button";

export default function CaseNotFound() {
  return (
    <MessagePage title="Case not found" actions={<Button asChild><Link href="/client/portal">See my cases</Link></Button>}>
      <p>We couldn&apos;t find this case on your account. If you think that&apos;s a mistake, please contact your attorney.</p>
    </MessagePage>
  );
}
