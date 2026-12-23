import { todayInNewYork } from "./dates.ts";
import { calculateNYChildSupport } from "../utils/childSupport2026.ts";
import { calculateMaintenance } from "../utils/nyCalculations2026.ts";

// Everything about an intake that isn't on screen: its shape, what's missing, and
// the figures that follow from it. Plain functions, so they can be tested alone.

export const STEPS = ["client", "spouse", "children", "finances", "filing", "review"] as const;
export type Step = (typeof STEPS)[number];
export type Side = "client" | "spouse";

const PERSON = {
  first_name: "", last_name: "", email: "", phone: "",
  address_line_1: "", address_line_2: "", city: "", state: "", zip_code: "", annual_income: "",
};
export type Person = typeof PERSON;
export type Child = { full_name: string; dob: string; child_support_subject: boolean };
export type Asset = { asset_type: string; description: string; estimated_value: string };
export type Role = "plaintiff" | "defendant";
export type ServiceMethod = "in_state" | "other";
export type Intake = {
  step: Step;
  client_role: Role;
  client: Person;
  spouse: Person;
  children: Child[];
  children_live_with: Side | "";
  assets: Asset[];
  grounds: string;
  date_filed: string;
  date_served: string;
  service_method: ServiceMethod;
};

export const CLIENT_ROLES: Record<Role, string> = {
  plaintiff: "Plaintiff (started the divorce)",
  defendant: "Defendant (was served with papers)",
};
export const SERVICE_METHODS: Record<ServiceMethod, string> = {
  in_state: "Handed to them in New York",
  other: "Any other way",
};
export const GROUNDS: Record<string, string> = {
  "170.7": "Irretrievable Breakdown (No-fault)",
  "170.1": "Cruel and Inhuman Treatment",
  "170.2": "Abandonment (1 Year+)",
  "170.3": "Imprisonment (3 Years+)",
};
export const ASSET_TYPES: Record<string, string> = {
  real_estate: "Real Estate", bank_account: "Bank Account", investment: "Investment",
  retirement: "Retirement", vehicle: "Vehicle", other: "Other",
};

export const NEW_CHILD: Child = { full_name: "", dob: "", child_support_subject: true };
export const NEW_ASSET: Asset = { asset_type: "real_estate", description: "", estimated_value: "" };

/** Rebuilds an intake from saved data, ignoring anything missing or malformed. */
export function readIntake(saved: unknown): Intake {
  const from = (v: unknown) => (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const list = (v: unknown) => (Array.isArray(v) ? v.map(from) : []);
  const oneOf = <T extends string>(v: unknown, allowed: readonly T[], otherwise: T) =>
    allowed.includes(v as T) ? (v as T) : otherwise;
  const person = (v: unknown) => {
    const p = from(v);
    return Object.fromEntries(Object.keys(PERSON).map((key) => [key, str(p[key])])) as Person;
  };
  const d = from(saved);
  return {
    step: oneOf(d.step, STEPS, "client"),
    client_role: oneOf(d.client_role, ["plaintiff", "defendant"], "plaintiff"),
    client: person(d.client),
    spouse: person(d.spouse),
    children: list(d.children).map((c) => ({
      full_name: str(c.full_name), dob: str(c.dob), child_support_subject: c.child_support_subject !== false,
    })),
    children_live_with: oneOf(d.children_live_with, ["client", "spouse", ""], ""),
    assets: list(d.assets).map((a) => ({
      asset_type: oneOf(a.asset_type, Object.keys(ASSET_TYPES), "other"),
      description: str(a.description), estimated_value: str(a.estimated_value),
    })),
    grounds: oneOf(d.grounds, Object.keys(GROUNDS), "170.7"),
    date_filed: str(d.date_filed),
    date_served: str(d.date_served),
    service_method: oneOf(d.service_method, ["in_state", "other"], "in_state"),
  };
}

export const nameOf = (p: Person) => `${p.first_name.trim()} ${p.last_name.trim()}`.trim();

/** Nothing worth saving yet. Moving between steps doesn't count. */
export const isBlank = (d: Intake) => JSON.stringify({ ...d, step: "client" }) === JSON.stringify(readIntake({}));

/** "$120,000" → 120000. Blank → null. Not an amount → NaN. */
export function toAmount(text: string): number | null {
  const plain = text.replace(/[$,\s]/g, "");
  if (!plain) return null;
  return /^\d+(\.\d+)?$/.test(plain) ? Number(plain) : NaN;
}

const badAmount = (text: string) => Number.isNaN(toAmount(text));
const isBlankAsset = (a: Asset) => !a.description.trim() && !toAmount(a.estimated_value);
export const isRealDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day));

/** What still has to be fixed before the case can be opened, by step. */
export function findProblems(d: Intake, today = todayInNewYork()): { step: Step; message: string }[] {
  const found: { step: Step; message: string }[] = [];
  const add = (step: Step, when: boolean, message: string) => { if (when) found.push({ step, message }); };

  for (const side of ["client", "spouse"] as const) {
    const p = d[side];
    add(side, !p.first_name.trim() || !p.last_name.trim(), `Enter the ${side}'s first and last name.`);
    add(side, !!p.email.trim() && !/^\S+@\S+\.\S+$/.test(p.email.trim()), `Check the ${side}'s email address.`);
    add("finances", badAmount(p.annual_income), `Enter the ${side}'s income as a number, such as 85000.`);
  }
  d.children.forEach((c, i) => {
    const who = c.full_name.trim() || `child ${i + 1}`;
    add("children", !c.full_name.trim(), `Enter a name for child ${i + 1}, or remove them.`);
    add("children", !isRealDay(c.dob), `Enter a date of birth for ${who}.`);
    add("children", isRealDay(c.dob) && c.dob > today, `The date of birth for ${who} is in the future.`);
  });
  add("children", supported(d) > 0 && !d.children_live_with, "Choose who the children mainly live with.");
  d.assets.forEach((a, i) => add("finances", badAmount(a.estimated_value), `Enter the value of asset ${i + 1} as a number.`));
  add("filing", !!d.date_filed && !isRealDay(d.date_filed), "Check the filing date.");
  const served = d.client_role === "defendant" ? d.date_served : "";
  add("filing", !!served && !isRealDay(served), "Check the date the client was served.");
  add("filing", !!served && !!d.date_filed && served < d.date_filed, "The client can't have been served before the filing date.");
  return found;
}

const supported = (d: Intake) => d.children.filter((c) => c.child_support_subject).length;

export type Support = { from: Side; annual: number; monthly: number; note?: string };

export const estimate = (d: Intake) => estimateFrom({
  client: toAmount(d.client.annual_income), spouse: toAmount(d.spouse.annual_income),
  children: supported(d), liveWith: d.children_live_with,
});

/**
 * Guideline estimates. Null until both incomes are known. Only the higher earner can owe
 * guideline maintenance, so there's no need to ask who pays.
 */
export function estimateFrom({ client, spouse, children, liveWith }: {
  client: number | null; spouse: number | null; children: number; liveWith: Side | "";
}): { maintenance: Support; childSupport: Support | null } | null {
  if (client === null || spouse === null || Number.isNaN(client) || Number.isNaN(spouse)) return null;
  if (children > 0 && !liveWith) return null; // it changes both figures

  const payor: Side = client >= spouse ? "client" : "spouse";
  const paysChildSupport = children > 0 && liveWith !== payor;
  const m = calculateMaintenance(Math.max(client, spouse), Math.min(client, spouse), paysChildSupport);
  const maintenance: Support = {
    from: payor, annual: m.annual, monthly: m.monthly,
    note: m.isLowIncomeAdjustment ? "Reduced to protect the payor's self-support reserve." : undefined,
  };
  if (!children) return { maintenance, childSupport: null };

  const [custodial, other] = liveWith === "client" ? [client, spouse] : [spouse, client];
  const c = calculateNYChildSupport(custodial, other, children);
  return {
    maintenance,
    childSupport: {
      from: liveWith === "client" ? "spouse" : "client", annual: c.annual, monthly: c.monthly,
      note: c.isAboveCap ? "Combined income is above the $193,000 cap." : undefined,
    },
  };
}

export const toCents = (n?: number) => (n === undefined ? null : Math.round(n * 100) / 100);

/** The case to open. Call only when findProblems() is empty. */
export function toNewCase(d: Intake) {
  const figures = estimate(d);
  const hasSupport = supported(d) > 0;
  const income = { client: toAmount(d.client.annual_income), spouse: toAmount(d.spouse.annual_income) };
  const other: Side = d.children_live_with === "client" ? "spouse" : "client";
  return {
    client_role: d.client_role,
    grounds: d.grounds,
    date_filed: d.date_filed,
    date_served: d.client_role === "defendant" ? d.date_served : "",
    service_method: d.client_role === "defendant" && d.date_served ? d.service_method : "",
    maintenance_guideline: toCents(figures?.maintenance.annual),
    child_support_guideline: toCents(figures?.childSupport?.annual),
    custodial_income: hasSupport && d.children_live_with ? income[d.children_live_with] : null,
    non_custodial_income: hasSupport ? income[other] : null,
    children_count: supported(d),
    client: { ...d.client, annual_income: income.client },
    spouse: { ...d.spouse, annual_income: income.spouse },
    children: d.children.map((c) => ({ ...c, lives_with: d.children_live_with || null })),
    assets: d.assets.filter((a) => !isBlankAsset(a)).map((a) => ({ ...a, estimated_value: toAmount(a.estimated_value) ?? 0 })),
  };
}
export type NewCase = ReturnType<typeof toNewCase>;
