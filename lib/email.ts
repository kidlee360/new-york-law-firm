import "server-only";
import { headers } from "next/headers";
import { Resend } from "resend";

// Resend's own test address. It works without a domain, but only reaches the address
// that the Resend account was opened with.
const TEST_SENDER = "LegalCase NY <onboarding@resend.dev>";
const sender = () => process.env.EMAIL_FROM || TEST_SENDER;

export type EmailStatus = "off" | "test" | "on";
export function emailStatus(): EmailStatus {
  if (!process.env.RESEND_API_KEY) return "off";
  return sender().includes("@resend.dev") ? "test" : "on";
}

/**
 * Sends one email and says whether it went. Never throws, so a mail problem can't undo
 * the work that led to it. Resend sends only the first email with a given onceKey in a day.
 */
export async function sendEmail(email: { to: string; subject: string; text: string }, onceKey?: string): Promise<boolean> {
  if (emailStatus() === "off") return false;
  try {
    const { error } = await new Resend(process.env.RESEND_API_KEY)
      .emails.send({ from: sender(), ...email }, onceKey ? { idempotencyKey: onceKey } : undefined);
    if (!error) return true;
    if (error.name === "invalid_idempotent_request") return true; // an earlier one with this key went out
    console.error("Email failed:", error.name, error.statusCode);
  } catch (error) {
    console.error("Email failed:", error instanceof Error ? error.name : "unknown error");
  }
  return false;
}

/** The app's public address, for links in emails. */
export async function siteUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  // Never build a sign-in link from an untrusted Host header in production.
  if (process.env.NODE_ENV === "production") throw new Error("Set SITE_URL to send links.");
  return `http://${(await headers()).get("host")}`;
}
