import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Bypasses every access rule. Used only to create invitation and password links, and
 * only after checking that the signed-in user may send one to that person.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
