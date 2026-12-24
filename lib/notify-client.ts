import "server-only";
import { emailStatus, sendEmail, siteUrl } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";
import type { createClient } from "@/lib/supabase/server";

/**
 * Tells a case's client that something was shared, and returns what to tell the staff member.
 * Call it after the sharing succeeded, which proves they may work on this case.
 */
export async function notifyClient(supabase: Awaited<ReturnType<typeof createClient>>, caseId: string): Promise<{ notice?: string; warning?: string }> {
  const { data: client, error } = await supabase.from("parties").select("user_id").eq("case_id", caseId).eq("is_client", true).maybeSingle();
  if (!error && !client?.user_id) return { notice: "Shared. The client can see it once they have portal access." };
  const admin = createAdminClient();
  if (emailStatus() === "off" || !admin) return { notice: "Shared with the client." };

  const failed = { warning: "Shared, but the client couldn't be emailed about it." };
  if (error || !client?.user_id) return failed;
  // The email they log in with, which may differ from the one on the case.
  const { data: { user } } = await admin.auth.admin.getUserById(client.user_id);
  if (!user?.email) return failed;
  const sent = await sendEmail({
    to: user.email,
    subject: "There's something new in your case",
    text: `Your legal team has shared something new with you.\n\nLog in to see it:\n${await siteUrl()}/client/cases/${caseId}\n\nTo keep your case private, we don't include details in emails.`,
  }, `shared/${caseId}/${new Date().toISOString().slice(0, 13)}`); // at most one an hour, however much is shared
  return sent ? { notice: "Shared. The client has been told by email." } : failed;
}
