"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { canInvite, explain, sendInvitation, sendPasswordLink, type InviteResult } from "@/lib/invitations";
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

export async function newStaffLink(userId: string): Promise<InviteResult> {
  await requireAdmin();
  const supabase = await createClient();
  // The database shows an admin only their own firm's staff.
  const { data, error } = await supabase.from("profiles").select("id")
    .eq("id", userId).neq("role", "client").eq("is_active", true).maybeSingle();
  if (error || !data) return { ok: false, message: "That person isn't active staff at this firm." };
  return sendPasswordLink(data.id);
}

export async function sendTestEmail(): Promise<{ ok: boolean; message: string }> {
  const { email } = await requireAdmin();
  const ok = await sendEmail({ to: email, subject: "Test email from LegalCase NY", text: "Email is working." });
  return ok
    ? { ok, message: `Sent to ${email}.` }
    : { ok, message: `It couldn't be sent to ${email}. In test mode, that has to be the address your Resend account was opened with. Otherwise, check the Resend key.` };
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
