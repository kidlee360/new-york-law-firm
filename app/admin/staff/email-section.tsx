"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { EmailStatus } from "@/lib/email";
import { sendTestEmail } from "./actions";

const TEXT: Record<EmailStatus, string> = {
  off: "Email isn't set up, so links have to be copied and sent by hand.",
  test: "Test mode: emails only reach the address your Resend account was opened with. Links can still be copied and sent by hand.",
  on: "Email is on. Invitations, password links and updates to clients are sent automatically.",
};

export function EmailSection({ status, reminders }: { status: EmailStatus; reminders: boolean }) {
  const [result, action, pending] = useActionState(sendTestEmail, null);
  return (
    <>
      <p className="text-sm text-slate-600 dark:text-slate-300">{TEXT[status]}</p>
      {status !== "off" && (
        <>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {reminders ? "Deadline reminders are on. They go out in the morning." : "Deadline reminders are off: CRON_SECRET is missing on the server."}
          </p>
          <form action={action} className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="outline" size="sm" disabled={pending}>{pending ? "Sending..." : "Send me a test email"}</Button>
            {result && <p role="status" className={`text-sm ${result.ok ? "" : "text-red-600 dark:text-red-400"}`}>{result.message}</p>}
          </form>
        </>
      )}
    </>
  );
}
