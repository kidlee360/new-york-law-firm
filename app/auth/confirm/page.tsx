import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SubmitButton } from "@/app/admin/cases/[id]/submit-button";
import { MessagePage } from "@/components/message-page";
import { buttonVariants } from "@/components/ui/button";
import { redeemLink } from "./actions";

export const metadata: Metadata = { title: "Set your password", robots: { index: false } };

type Props = { searchParams: Promise<{ token_hash?: string | string[]; type?: string | string[] }> };

/**
 * Opening this page must never use up the link. WhatsApp, email scanners and others open
 * links on their own to preview or check them, so the link is only used by pressing the button.
 */
async function Confirm({ searchParams }: Props) {
  const { token_hash, type } = await searchParams;
  if (typeof token_hash !== "string" || !token_hash) redirect("/auth/error");
  const invited = type === "invite";
  return (
    <MessagePage
      title={invited ? "You've been invited to LegalCase NY" : "Set a new password"}
      actions={
        <form action={redeemLink}>
          <input type="hidden" name="token_hash" value={token_hash} />
          <input type="hidden" name="type" value={invited ? "invite" : "recovery"} />
          <SubmitButton loadingText="One moment..." className={buttonVariants()}>Continue</SubmitButton>
        </form>
      }
    >
      <p>{invited ? "Continue to choose a password and sign in." : "Continue to choose a new password for your account."}</p>
    </MessagePage>
  );
}

export default function ConfirmPage({ searchParams }: Props) {
  return <Suspense fallback={null}><Confirm searchParams={searchParams} /></Suspense>;
}
