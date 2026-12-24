import type { Metadata } from "next";
import { Suspense } from "react";
import { SubmitButton } from "@/app/admin/cases/[id]/submit-button";
import { requireAdmin } from "@/lib/auth";
import { formatTimestamp } from "@/lib/dates";
import { emailStatus } from "@/lib/email";
import { createClient } from "@/lib/supabase/server";
import { NewLinkButton } from "@/components/new-link-button";
import { newStaffLink, updateStaff } from "./actions";
import { EmailSection } from "./email-section";
import { InviteStaffForm } from "./invite-form";

export const metadata: Metadata = { title: "Staff" };

const card = "bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-4";

async function StaffContent() {
  const me = await requireAdmin();
  const supabase = await createClient();
  const [staff, invitations] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, role, is_active").neq("role", "client").order("full_name"),
    supabase.from("invitations").select("id, email, role, expires_at").is("accepted_at", null).is("party_id", null).order("created_at"),
  ]);
  if (staff.error) throw staff.error;
  if (invitations.error) throw invitations.error;

  return (
    <main className="px-4 sm:px-8 py-8 max-w-5xl mx-auto space-y-8">
      <h1 className="text-3xl font-bold tracking-tight">Staff</h1>
      <section className={card}>
        <h2 className="font-semibold">Invite someone</h2>
        <InviteStaffForm />
      </section>
      <section className={card}>
        <h2 className="font-semibold">People</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">If someone can&apos;t log in, or their invitation link stopped working, create a new password link for them.</p>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {staff.data.map((person) => (
            <li key={person.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-medium">{person.full_name || person.email}</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">{person.email}</p>
                {person.id !== me.id && person.is_active && (
                  <NewLinkButton name={person.full_name || person.email} action={newStaffLink.bind(null, person.id)} />
                )}
              </div>
              {person.id === me.id ? (
                <span className="text-sm text-slate-500 dark:text-slate-400 capitalize">{person.role} (you)</span>
              ) : (
                <form key={`${person.role}-${person.is_active}`} action={updateStaff.bind(null, person.id)} className="flex items-center gap-4 text-sm">
                  <select name="role" defaultValue={person.role} aria-label={`Role for ${person.email}`} className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-md px-2 py-1">
                    <option value="attorney">Attorney</option>
                    <option value="paralegal">Paralegal</option>
                    <option value="admin">Admin</option>
                  </select>
                  <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={person.is_active} /> Active</label>
                  <SubmitButton loadingText="Saving..." className="border border-slate-300 dark:border-slate-700 rounded-md px-3 py-1 font-medium">Save</SubmitButton>
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>
      {invitations.data.length > 0 && (
        <section className={card}>
          <h2 className="font-semibold">Waiting to accept</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">To send a new link, invite the same email again.</p>
          <ul className="text-sm space-y-2">
            {invitations.data.map((i) => (
              <li key={i.id}>{i.email} <span className="text-slate-500 dark:text-slate-400">({i.role}, expires {formatTimestamp(i.expires_at)})</span></li>
            ))}
          </ul>
        </section>
      )}
      <section className={card}>
        <h2 className="font-semibold">Email</h2>
        <EmailSection status={emailStatus()} reminders={Boolean(process.env.CRON_SECRET)} />
      </section>
    </main>
  );
}

export default function StaffPage() {
  return (
    <Suspense fallback={<div className="p-8 text-slate-500">Loading staff...</div>}>
      <StaffContent />
    </Suspense>
  );
}
