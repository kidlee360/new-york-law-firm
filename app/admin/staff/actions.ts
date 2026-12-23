"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { canInvite, explain, sendInvitation, type InviteResult } from "@/lib/invitations";
import { createClient } from "@/lib/supabase/server";

export async function inviteStaff(_: InviteResult | null, form: FormData): Promise<InviteResult> {
  await requireAdmin();
  if (!canInvite()) return { ok: false, message: "Invitations aren't set up yet: SUPABASE_SECRET_KEY is missing on the server." };

  const email = String(form.get("email")).trim().toLowerCase();
  const fullName = String(form.get("full_name")).trim();
  const supabase = await createClient();
  const { error } = await supabase.rpc("invite_staff", {
    p_email: email, p_full_name: fullName, p_role: String(form.get("role")),
  });
  if (error) return { ok: false, message: explain(error.message) };

  const result = await sendInvitation(email, fullName);
  revalidatePath("/admin/staff");
  return result;
}

export async function updateStaff(userId: string, form: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_staff", {
    p_user: userId, p_role: String(form.get("role")), p_active: form.get("active") === "on",
  });
  if (error) throw new Error(explain(error.message));
  revalidatePath("/admin/staff");
}
