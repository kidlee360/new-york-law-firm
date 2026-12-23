import type { Metadata } from "next";
import Link from "next/link";
import { MessagePage } from "@/components/message-page";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Link not working" };

// The address carries a technical reason, but anyone can edit it, so it's never shown.
export default function AuthErrorPage() {
  return (
    <MessagePage
      title="This link doesn't work"
      actions={
        <>
          <Button asChild><Link href="/auth/login">Go to login</Link></Button>
          <Button asChild variant="outline"><Link href="/auth/forgot-password">Reset my password</Link></Button>
        </>
      }
    >
      <p>It has expired or has already been used. Links from us work only once.</p>
      <p>If you&apos;ve already set a password, log in. If you were invited and haven&apos;t, ask the firm for a new invitation.</p>
    </MessagePage>
  );
}
