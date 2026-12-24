import { createHash, timingSafeEqual } from "node:crypto";
import { todayInNewYork } from "@/lib/dates";
import { emailStatus, sendEmail, siteUrl } from "@/lib/email";
import { reminderEmail, remindersFor, type OpenDeadline } from "@/lib/reminders";
import { createAdminClient } from "@/lib/supabase/admin";

type Staff = { id: string; email: string | null; role: string; firm_id: string | null; is_active: boolean };
type Row = {
  title: string; due_date: string;
  cases: { id: string; case_number: string | null; status: string | null; firm_id: string; case_assignments: { user_id: string }[] };
};

const digest = (value: string) => createHash("sha256").update(value).digest();
function isScheduler(request: Request) {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`));
}

/** Runs once a day (see vercel.json). Running it twice in a day doesn't send anything twice. */
export async function GET(request: Request) {
  if (!isScheduler(request)) return new Response("Not allowed", { status: 401 });
  const admin = createAdminClient();
  if (!admin || emailStatus() === "off") return Response.json({ skipped: "email isn't set up" });

  const [deadlines, staff] = await Promise.all([
    admin.from("deadlines")
      .select("title, due_date, cases!inner (id, case_number, status, firm_id, case_assignments (user_id))")
      .not("completed", "is", true).order("due_date").overrideTypes<Row[], { merge: false }>(),
    admin.from("profiles").select("id, email, role, firm_id, is_active").neq("role", "client").eq("is_active", true)
      .overrideTypes<Staff[], { merge: false }>(),
  ]);
  if (deadlines.error || staff.error) {
    console.error("Deadline reminders failed:", (deadlines.error ?? staff.error)?.code);
    return Response.json({ error: "Couldn't read the deadlines" }, { status: 500 });
  }

  const open = deadlines.data.filter((d) => d.cases.status !== "closed").map((d): OpenDeadline => {
    const firm = staff.data.filter((p) => p.firm_id === d.cases.firm_id);
    const assigned = firm.filter((p) => d.cases.case_assignments.some((a) => a.user_id === p.id));
    return {
      title: d.title, due_date: d.due_date, case_id: d.cases.id, case_number: d.cases.case_number,
      staff: assigned.length ? assigned : firm.filter((p) => p.role === "admin"), // nobody else would hear about it
    };
  });

  const today = todayInNewYork();
  const site = await siteUrl();
  const count = { sent: 0, failed: 0 };
  for (const reminder of remindersFor(open, today)) {
    const sent = await sendEmail(reminderEmail(reminder, today, site), `deadlines/${reminder.id}/${today}`);
    count[sent ? "sent" : "failed"]++;
    await new Promise((done) => setTimeout(done, 600)); // Resend accepts two a second
  }
  return Response.json(count, { status: count.failed ? 500 : 200 });
}
