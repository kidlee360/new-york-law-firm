import "server-only";
import { emailStatus, sendEmail, siteUrl } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";

export type InviteResult =
  | { ok: true; message: string; link?: string }
  | { ok: false; message: string };

const MESSAGES: Record<string, string> = {
  ACCOUNT_EXISTS: "This person already has an account. If they're listed under People below and can't log in, use New password link next to their name.",
  ACCOUNT_IS_STAFF: "This email belongs to a staff account, so it can't be used for a client.",
  EMAIL_REQUIRED: "Add the client's email address first.",
  EMAIL_SAME_AS_SPOUSE: "This is also the spouse's email address. The client needs their own.",
  OWN_ACCOUNT: "You can't change your own access. Ask another admin.",
};

export const explain = (message: string) =>
  Object.entries(MESSAGES).find(([code]) => message.includes(code))?.[1] ??
  "Something went wrong. Please try again.";

export const canInvite = () => Boolean(process.env.SUPABASE_SECRET_KEY);

const NOT_SET_UP = "Invitations aren't set up yet: SUPABASE_SECRET_KEY is missing on the server.";

/** Creates the account and a one-time link, and emails it if email is set up. */
export async function sendInvitation(email: string, fullName: string): Promise<InviteResult> {
  const admin = createAdminClient();
  if (!admin) return { ok: false, message: NOT_SET_UP };
  const { data, error } = await admin.auth.admin.generateLink({
    type: "invite", email, options: { data: { full_name: fullName } },
  });
  if (error || !data.properties) return linkFailed(error);
  return deliver(email, "invite", data.properties.hashed_token);
}

/** A fresh link for an existing account. It lets whoever holds it sign in as that person, so callers must check for an admin. */
export async function sendPasswordLink(userId: string): Promise<InviteResult> {
  const admin = createAdminClient();
  if (!admin) return { ok: false, message: NOT_SET_UP };
  // The email people log in with, which may differ from the one on their case.
  const { data: { user }, error: userError } = await admin.auth.admin.getUserById(userId);
  if (userError || !user?.email) return linkFailed(userError);
  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email: user.email });
  if (error || !data.properties) return linkFailed(error);
  return deliver(user.email, "recovery", data.properties.hashed_token);
}

function linkFailed(error: { code?: string; message: string } | null): InviteResult {
  console.error("Creating a link failed:", error?.code ?? error?.message);
  return { ok: false, message: "The link couldn't be created. Please try again." };
}

const linkTo = async (type: "invite" | "recovery", token: string) =>
  `${await siteUrl()}/auth/confirm?token_hash=${token}&type=${type}`;

function linkEmail(to: string, type: "invite" | "recovery", link: string) {
  const [subject, opening] = type === "invite"
    ? ["Your invitation to LegalCase NY", "You've been invited to LegalCase NY."]
    : ["Set your LegalCase NY password", "Here is your link to set a new password for LegalCase NY."];
  return {
    to, subject,
    text: `${opening}\n\nOpen this link to set your password:\n${link}\n\nIt works once, so please use it within the hour. If you weren't expecting this, you can ignore it.`,
  };
}

async function deliver(email: string, type: "invite" | "recovery", token: string): Promise<InviteResult> {
  const link = await linkTo(type, token);
  const byHand = `Copy this link and send it only to ${email}. It works once, and should be used within the hour.`;
  if (emailStatus() === "off") return { ok: true, message: byHand, link };
  return await sendEmail(linkEmail(email, type, link))
    ? { ok: true, message: `Emailed to ${email}. If it doesn't arrive, you can send them this link yourself.`, link }
    : { ok: true, message: `The email couldn't be sent. ${byHand}`, link };
}

const RESET_WAIT = 5 * 60 * 1000;

/** For someone who forgot their password. Says nothing about whether the account exists. */
export async function emailPasswordReset(email: string) {
  const admin = createAdminClient();
  if (!admin) return;
  const { data: profile } = await admin.from("profiles").select("id").eq("email", email).eq("is_active", true).maybeSingle();
  if (!profile) return;
  const { data: { user } } = await admin.auth.admin.getUserById(profile.id);
  if (!user?.email) return;
  // A new link cancels the last one, so asking again straight away mustn't replace it.
  if (user.recovery_sent_at && Date.now() - Date.parse(user.recovery_sent_at) < RESET_WAIT) return;
  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email: user.email });
  if (error || !data.properties) return void linkFailed(error);
  await sendEmail(linkEmail(user.email, "recovery", await linkTo("recovery", data.properties.hashed_token)));
}
