import { addDays, formatDay } from "./dates.ts";
import { estimateFrom, type Role, type ServiceMethod, type Side } from "./intake.ts";

// What follows from a saved case. Plain functions, so they can be tested alone.

export type Party = {
  id: string; is_client: boolean; role: Role | null; user_id: string | null;
  first_name: string; last_name: string; email: string | null; phone: string | null;
  address_line_1: string | null; address_line_2: string | null;
  city: string | null; state: string | null; zip_code: string | null; annual_income: number | null;
};
export type ChildRow = {
  id: string; full_name: string; dob: string; current_custody_status: string | null; child_support_subject: boolean | null;
};
export type Deadline = { id: string; title: string; due_date: string; completed: boolean | null; kind: "general" | "service" | "response" };
export type CaseRow = {
  id: string; case_number: string | null; status: string | null; grounds: string; created_at: string;
  date_filed: string | null; court_index_number: string | null;
  date_served: string | null; service_method: ServiceMethod | null;
  maintenance_guideline: number | null; child_support_guideline: number | null;
  custodial_income: number | null; non_custodial_income: number | null; children_count: number | null;
  parties: Party[]; children: ChildRow[];
};

export const STATUSES: Record<string, string> = {
  intake: "Intake", pending: "Pending", discovery: "Discovery", trial: "Trial", closed: "Closed",
};

export const fullName = (p?: Pick<Party, "first_name" | "last_name">) => (p ? `${p.first_name} ${p.last_name}`.trim() : "Unknown");

export function sidesOf(parties: Party[]) {
  const client = parties.find((p) => p.is_client);
  const spouse = parties.find((p) => !p.is_client);
  const clientRole: Role = client?.role === "defendant" ? "defendant" : "plaintiff";
  const [plaintiff, defendant] = clientRole === "plaintiff" ? [client, spouse] : [spouse, client];
  return { client, spouse, clientRole, plaintiff, defendant };
}

/** Incomes and guideline estimates from the people and children on the case. */
export function figuresOf(c: Pick<CaseRow, "parties" | "children" | "custodial_income" | "non_custodial_income" | "children_count">) {
  const { client, spouse } = sidesOf(c.parties);
  const income = { client: client?.annual_income ?? null, spouse: spouse?.annual_income ?? null };
  const inSupport = c.children.filter((k) => k.child_support_subject !== false);
  const home = inSupport.find((k) => k.current_custody_status)?.current_custody_status;
  const liveWith: Side | "" = home === "client" || home === "spouse" ? home : "";
  const estimates = estimateFrom({ ...income, children: inSupport.length, liveWith });
  // Cases opened before children and incomes were recorded only have these totals.
  const isOld = !c.children.length && income.client === null && income.spouse === null;
  return {
    income, liveWith, estimates,
    worksheet: isOld
      ? { custodial_income: c.custodial_income, non_custodial_income: c.non_custodial_income, children_count: c.children_count }
      : {
        custodial_income: liveWith ? income[liveWith] : null,
        non_custodial_income: liveWith ? income[liveWith === "client" ? "spouse" : "client"] : null,
        children_count: inSupport.length,
      },
  };
}

export type Task = { label: string; done: boolean; tab: "" | "people" | "finances" | "documents"; detail?: string; due?: string };

/** What still needs doing, most pressing first, worked out from what's on the case. */
export function nextSteps(c: CaseRow, more: { deadlines: Deadline[]; assigned: number; assets: number; expenses: number }, today: string): Task[] {
  const { client, spouse, clientRole } = sidesOf(c.parties);
  const open = (kind: Deadline["kind"]) => more.deadlines.find((d) => d.kind === kind && !d.completed);
  const closed = (kind: Deadline["kind"]) => more.deadlines.some((d) => d.kind === kind && d.completed);
  const response = { done: closed("response"), due: open("response")?.due_date };

  const tasks: Task[] = [
    { label: "Assign someone to the case", done: more.assigned > 0, tab: "" },
    { label: "Add the client's email and phone", done: Boolean(client?.email && client.phone), tab: "people" },
    { label: "Give the client portal access", done: Boolean(client?.user_id), tab: "people" },
    ...(clientRole === "plaintiff" ? [
      { label: "File the summons and enter the filing date", done: Boolean(c.date_filed), tab: "", detail: "This sets the 120-day service deadline." },
      { label: "Enter the court index number", done: Boolean(c.court_index_number), tab: "" },
      closed("service") && !c.date_served
        ? { label: "Enter the date the defendant was served", done: false, tab: "", detail: "This sets the deadline for their response." }
        : { label: "Serve the defendant and enter the date", done: Boolean(c.date_served), tab: "", due: open("service")?.due_date, detail: "Include the notice of Automatic Orders (DRL §236)." },
      { label: "Check for the defendant's response", tab: "", ...response, detail: "Mark the deadline complete once they respond." },
    ] as Task[] : [
      { label: "Enter the filing date from the papers", done: Boolean(c.date_filed), tab: "" },
      { label: "Enter the court index number", done: Boolean(c.court_index_number), tab: "" },
      { label: "Enter the date the client was served", done: Boolean(c.date_served), tab: "", detail: "This sets the deadline to respond." },
      { label: "Respond to the summons", tab: "", ...response, detail: "Mark the deadline complete once the response is served." },
    ] as Task[]),
    { label: "Enter both incomes", done: client?.annual_income != null && spouse?.annual_income != null, tab: "finances", detail: "Needed for the support estimates." },
    { label: "List assets and monthly expenses", done: more.assets > 0 && more.expenses > 0, tab: "finances", detail: "Needed for the Statement of Net Worth." },
  ];

  const soon = addDays(today, 14);
  const isPressing = (t: Task) => !t.done && t.due !== undefined && t.due <= soon;
  return [...tasks.filter(isPressing), ...tasks.filter((t) => !isPressing(t))];
}

export function dueText(due: string, today: string) {
  return due < today ? `Overdue since ${formatDay(due)}` : due === today ? "Due today" : `Due ${formatDay(due)}`;
}
