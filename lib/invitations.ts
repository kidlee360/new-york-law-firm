import "server-only";
import { headers } from "next/headers";
import { Resend } from "resend";
import { createAdminClient } from "@/lib/supabase/admin";

export type InviteResult =
  | { ok: true; message: string; link?: string }
  | { ok: false; message: string };

const MESSAGES: Record<string, string> = {
  ACCOUNT_EXISTS: "An account with this email already exists. Use a different email for this staff member.",
  ACCOUNT_IS_STAFF: "This email belongs to a staff account, so it can't be used for a client.",
  EMAIL_REQUIRED: "Add the client's email address first.",
  EMAIL_SAME_AS_SPOUSE: "This is also the spouse's email address. The client needs their own.",
  OWN_ACCOUNT: "You can't change your own access. Ask another admin.",
};

export const explain = (message: string) =>
  Object.entries(MESSAGES).find(([code]) => message.includes(code))?.[1] ??
  "Something went wrong. Please try again.";

export const canInvite = () => Boolean(process.env.SUPABASE_SECRET_KEY);

/** Creates the account and a one-time link, and emails it if email is set up. */
export async function sendInvitation(email: string, fullName: string): Promise<InviteResult> {
  const admin = createAdminClient();
  if (!admin) {
    return { ok: false, message: "Invitations aren't set up yet: SUPABASE_SECRET_KEY is missing on the server." };
  }

  const { data, error } = await admin.auth.admin.generateLink({
    type: "invite",
    email,
    options: { data: { full_name: fullName } },
  });
  if (error || !data.properties) {
    console.error("Invitation link failed:", error?.code ?? error?.message);
    return { ok: false, message: "The invitation link couldn't be created. Please try again." };
  }

  const link = `${await siteUrl()}/auth/confirm?token_hash=${data.properties.hashed_token}&type=invite&next=/auth/update-password`;
  const from = process.env.EMAIL_FROM;
  if (process.env.RESEND_API_KEY && from) {
    const { error: emailError } = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from,
      to: email,
      subject: "Your invitation to LegalCase NY",
      text: `You've been invited to LegalCase NY.\n\nOpen this link to set your password:\n${link}\n\nThe link works once. If you weren't expecting this, you can ignore it.`,
    });
    if (!emailError) return { ok: true, message: `Invitation emailed to ${email}.`, link };
    console.error("Invitation email failed:", emailError.name);
    return { ok: true, message: "The email couldn't be sent. Copy the link and send it yourself.", link };
  }
  return { ok: true, message: `Copy this link and send it to ${email}. It works once.`, link };
}

async function siteUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  // Never build a sign-in link from an untrusted Host header in production.
  if (process.env.NODE_ENV === "production") throw new Error("Set SITE_URL to send invitations.");
  return `http://${(await headers()).get("host")}`;
}
