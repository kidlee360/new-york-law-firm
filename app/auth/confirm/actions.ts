"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Uses up a one-time link and signs the person in. */
export async function redeemLink(form: FormData) {
  const token_hash = String(form.get("token_hash") ?? "");
  const type = form.get("type") === "invite" ? "invite" : "recovery";
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash });
  redirect(error ? "/auth/error" : "/auth/update-password");
}
