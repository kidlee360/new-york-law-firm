"use server";

import { after } from "next/server";
import { emailStatus } from "@/lib/email";
import { emailPasswordReset } from "@/lib/invitations";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * False if this app can't send email, so the caller should ask Supabase to instead.
 * The work happens after the reply, which is the same whether or not there's an account.
 */
export async function requestPasswordReset(email: string): Promise<boolean> {
  if (emailStatus() === "off" || !createAdminClient()) return false;
  after(() => emailPasswordReset(String(email).trim().toLowerCase()));
  return true;
}
