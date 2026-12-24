import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Bypasses every access rule, so check first that the person asking may do this. Used only
 * for account links, for looking up where to send an email, and for the daily reminders.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
