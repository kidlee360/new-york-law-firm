import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { calculateResponseDeadline, calculateServiceDeadline, formatDay } from "@/lib/dates";
import {
  ASSET_TYPES, CLIENT_ROLES, estimate, GROUNDS, NEW_ASSET, NEW_CHILD, nameOf, SERVICE_METHODS, toAmount,
  type Intake, type Person, type Side, type Step, type Support,
} from "@/lib/intake";
import { MoneyField, SelectField, TextField } from "@/components/fields";

export type Change = (changes: Partial<Intake>) => void;
type StepProps = { intake: Intake; change: Change };

const money = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const callOut = "rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-4";

function without<T>(list: T[], index: number) { return list.filter((_, i) => i !== index); }
function withChange<T>(list: T[], index: number, changes: Partial<T>) { return list.map((item, i) => (i === index ? { ...item, ...changes } : item)); }

export function PersonStep({ intake, change, side }: StepProps & { side: Side }) {
  const person = intake[side];
  const field = (key: keyof Person) => ({ value: person[key], onChange: (value: string) => change({ [side]: { ...person, [key]: value } }) });
  return (
    <div className="grid grid-cols-1 sm:grid-cols-6 gap-4">
      {side === "client" && (
        <SelectField label="The client is the" className="sm:col-span-6 sm:max-w-xs" value={intake.client_role}
          onChange={(v) => change({ client_role: v as Intake["client_role"] })} options={CLIENT_ROLES} />
      )}
      <TextField label="First name" className="sm:col-span-3" {...field("first_name")} />
      <TextField label="Last name" className="sm:col-span-3" {...field("last_name")} />
      <TextField label="Email" type="email" className="sm:col-span-3" {...field("email")}
        hint={side === "client" ? "Used to invite them to the client portal." : undefined} />
      <TextField label="Phone" type="tel" className="sm:col-span-3" {...field("phone")} />
      <TextField label="Street address" className="sm:col-span-4" {...field("address_line_1")} />
      <TextField label="Apt or suite" className="sm:col-span-2" {...field("address_line_2")} />
      <TextField label="City" className="sm:col-span-3" {...field("city")} />
      <TextField label="State" className="sm:col-span-1" {...field("state")} />
      <TextField label="ZIP code" className="sm:col-span-2" {...field("zip_code")} />
    </div>
  );
}

export function ChildrenStep({ intake, change }: StepProps) {
  const { children } = intake;
  const update = (i: number, changes: Partial<Intake["children"][number]>) => change({ children: withChange(children, i, changes) });
  return (
    <div className="space-y-4">
      {!children.length && <p className="text-sm text-slate-500 dark:text-slate-400">If there are no children, continue to the next step.</p>}
      {children.map((child, i) => (
        <fieldset key={i} className={`${callOut} grid grid-cols-1 sm:grid-cols-2 gap-4`}>
          <legend className="sr-only">Child {i + 1}</legend>
          <TextField label="Child's full name" value={child.full_name} onChange={(full_name) => update(i, { full_name })} />
          <TextField label="Date of birth" type="date" value={child.dob} onChange={(dob) => update(i, { dob })} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={child.child_support_subject} onChange={(e) => update(i, { child_support_subject: e.target.checked })} />
            Include in child support (usually under 21)
          </label>
          <Button type="button" variant="ghost" size="sm" className="justify-self-start sm:justify-self-end" onClick={() => change({ children: without(children, i) })}>
            <Trash2 /> Remove child {i + 1}
          </Button>
        </fieldset>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => change({ children: [...children, NEW_CHILD] })}><Plus /> Add a child</Button>
      {children.length > 0 && (
        <SelectField label="Who do the children mainly live with?" className="max-w-xs" value={intake.children_live_with}
          onChange={(v) => change({ children_live_with: v as Intake["children_live_with"] })}
          options={{ "": "Choose...", client: nameOf(intake.client) || "The client", spouse: nameOf(intake.spouse) || "The spouse" }} />
      )}
    </div>
  );
}

function Estimates({ intake }: { intake: Intake }) {
  const figures = estimate(intake);
  if (!figures) {
    return <p className={`${callOut} text-sm text-slate-500 dark:text-slate-400`}>Guideline estimates appear once both incomes are entered{intake.children.length > 0 && " and you've said who the children live with"}. Enter 0 if someone has no income.</p>;
  }
  const line = (title: string, s: Support) => (
    <div className={callOut}>
      <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{title}</p>
      <p className="text-2xl font-bold">{money(s.monthly)}<span className="text-sm font-normal text-slate-500"> a month</span></p>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {s.annual > 0 ? `${nameOf(intake[s.from]) || `The ${s.from}`} pays. ${money(s.annual)} a year.` : "Nothing is due under the guideline."} {s.note}
      </p>
    </div>
  );
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {line("Estimated maintenance", figures.maintenance)}
      {figures.childSupport && line("Estimated child support", figures.childSupport)}
    </div>
  );
}

export function FinancesStep({ intake, change }: StepProps) {
  const { assets } = intake;
  const update = (i: number, changes: Partial<Intake["assets"][number]>) => change({ assets: withChange(assets, i, changes) });
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {(["client", "spouse"] as const).map((side) => (
            <MoneyField key={side} label={`${side === "client" ? "Client" : "Spouse"}'s annual income`} hint={nameOf(intake[side]) || undefined}
              value={intake[side].annual_income} onChange={(annual_income) => change({ [side]: { ...intake[side], annual_income } })} />
          ))}
        </div>
        <Estimates intake={intake} />
      </div>
      <div className="space-y-4">
        <h3 className="font-semibold">Marital assets</h3>
        {assets.map((asset, i) => (
          <fieldset key={i} className="grid grid-cols-2 sm:grid-cols-[10rem_1fr_9rem_auto] items-end gap-3">
            <legend className="sr-only">Asset {i + 1}</legend>
            <SelectField label="Type" value={asset.asset_type} onChange={(asset_type) => update(i, { asset_type })} options={ASSET_TYPES} />
            <TextField label="Description" value={asset.description} onChange={(description) => update(i, { description })} />
            <MoneyField label="Estimated value" value={asset.estimated_value} onChange={(estimated_value) => update(i, { estimated_value })} />
            <Button type="button" variant="ghost" size="icon" aria-label={`Remove asset ${i + 1}`} onClick={() => change({ assets: without(assets, i) })}><Trash2 /></Button>
          </fieldset>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => change({ assets: [...assets, NEW_ASSET] })}><Plus /> Add an asset</Button>
      </div>
    </div>
  );
}

export function FilingStep({ intake, change }: StepProps) {
  const isDefendant = intake.client_role === "defendant";
  const deadline = isDefendant ? calculateResponseDeadline(intake.date_served, intake.service_method) : calculateServiceDeadline(intake.date_filed);
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <SelectField label="Grounds for divorce (NY DRL §170)" value={intake.grounds} onChange={(grounds) => change({ grounds })} options={GROUNDS} />
      <TextField label="Date filed" type="date" value={intake.date_filed} onChange={(date_filed) => change({ date_filed })} hint={isDefendant ? "On the summons, if you have it." : "Leave blank if nothing has been filed yet."} />
      {isDefendant && (
        <>
          <TextField label="Date the client was served" type="date" value={intake.date_served} onChange={(date_served) => change({ date_served })}
            hint="If they weren't handed the papers, use the day service was legally complete." />
          <SelectField label="How they were served" value={intake.service_method} options={SERVICE_METHODS}
            onChange={(v) => change({ service_method: v as Intake["service_method"] })} />
        </>
      )}
      {deadline && (
        <div className="sm:col-span-2 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900 rounded-lg text-amber-900 dark:text-amber-300">
          <p className="text-sm font-medium">{isDefendant ? "Deadline to respond (CPLR 320)" : "Service deadline (CPLR 306-b)"}</p>
          <p className="text-lg font-bold">{formatDay(deadline, "long")}</p>
          <p className="text-sm">{isDefendant ? `${intake.service_method === "other" ? 30 : 20} days after service.` : "120 days after filing."} It&apos;s added to the case for you.</p>
        </div>
      )}
    </div>
  );
}

export function ReviewStep({ intake, goTo }: { intake: Intake; goTo: (step: Step) => void }) {
  const contact = (p: Person) => [p.email, p.phone, [p.address_line_1, p.address_line_2, p.city, p.state, p.zip_code].filter(Boolean).join(", ")].filter(Boolean);
  const income = (side: Side) => {
    const n = toAmount(intake[side].annual_income);
    return n === null ? "Income not entered" : `Income ${money(n)} a year`;
  };
  const sections: [Step, string, string[]][] = [
    ["client", "Client", [nameOf(intake.client), CLIENT_ROLES[intake.client_role], ...contact(intake.client)]],
    ["spouse", "Spouse", [nameOf(intake.spouse), ...contact(intake.spouse)]],
    ["children", "Children", intake.children.length
      ? [...intake.children.map((c) => `${c.full_name}${c.dob ? `, born ${formatDay(c.dob)}` : ""}${c.child_support_subject ? "" : " (not in child support)"}`),
         ...(intake.children_live_with ? [`Mainly live with ${nameOf(intake[intake.children_live_with])}`] : [])]
      : ["None"]],
    ["finances", "Finances", [`Client: ${income("client")}`, `Spouse: ${income("spouse")}`,
      ...intake.assets.filter((a) => a.description || a.estimated_value).map((a) => `${ASSET_TYPES[a.asset_type]}: ${a.description || "no description"}, ${money(toAmount(a.estimated_value) || 0)}`)]],
    ["filing", "Filing", [GROUNDS[intake.grounds], intake.date_filed ? `Filed ${formatDay(intake.date_filed)}` : intake.client_role === "defendant" ? "Filing date not entered" : "Not filed yet",
      intake.client_role !== "defendant" ? "" : intake.date_served ? `Served ${formatDay(intake.date_served)}. ${SERVICE_METHODS[intake.service_method]}.` : "Service date not entered"]],
  ];
  return (
    <div className="space-y-6">
      <dl className="divide-y divide-slate-100 dark:divide-slate-800">
        {sections.map(([step, title, lines]) => (
          <div key={step} className="flex gap-4 py-3 first:pt-0">
            <dt className="w-20 shrink-0 text-sm font-medium text-slate-500 dark:text-slate-400">{title}</dt>
            <dd className="min-w-0 flex-1 break-words text-sm">{lines.filter(Boolean).map((l, i) => <p key={i}>{l}</p>)}</dd>
            <button type="button" onClick={() => goTo(step)} className="self-start text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline">Edit<span className="sr-only"> {title}</span></button>
          </div>
        ))}
      </dl>
      <Estimates intake={intake} />
    </div>
  );
}
