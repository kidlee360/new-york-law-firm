import Link from "next/link";
import { MessagePage } from "@/components/message-page";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <MessagePage
      title="Page not found"
      actions={<Button asChild><Link href="/home" prefetch={false}>Go to my home page</Link></Button>}
    >
      <p>There&apos;s nothing at this address. The link may be out of date or mistyped.</p>
    </MessagePage>
  );
}
