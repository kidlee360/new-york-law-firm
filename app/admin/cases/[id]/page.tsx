import type { Metadata } from 'next';
import { CheckCircle2, Circle, X } from 'lucide-react';
import Link from 'next/link';
import { SelectField, TextField } from '@/components/fields';
import { dueText, nextSteps, STATUSES, type Deadline } from '@/lib/case';
import { formatDay, formatTimestamp, todayInNewYork } from '@/lib/dates';
import { GROUNDS, SERVICE_METHODS } from '@/lib/intake';
import { cn } from '@/lib/utils';
import ActionButton from './action-button';
import { getCase, type CaseProps } from './data';
import {
  addDeadline, assignStaff, deleteCase, deleteDeadline, saveDetails, unassignStaff, updateDeadlineStatus,
} from './form/actions';
import { SaveForm } from './save-form';
import { AddPanel, Empty, Section } from './section';
import { SubmitButton } from './submit-button';

export const metadata: Metadata = { title: 'Case' };

type Person = { id: string; full_name: string | null; email: string | null };
type Assignment = { user_id: string; profiles: Omit<Person, 'id'> | null };

export default async function CaseOverview({ params }: CaseProps) {
  const { id } = await params;
  const { caseData, supabase, user } = await getCase(id);
  const isAdmin = user.role === 'admin';

  const [more, people] = await Promise.all([
    supabase.from('cases').select(`deadlines (id, title, due_date, completed, kind), assets (id), expenses (id),
      case_assignments (user_id, profiles:user_id (full_name, email))`)
      .eq('id', id).order('due_date', { referencedTable: 'deadlines' })
      .single<{ deadlines: Deadline[]; assets: { id: string }[]; expenses: { id: string }[]; case_assignments: Assignment[] }>(),
    isAdmin
      ? supabase.from('profiles').select('id, full_name, email').neq('role', 'client').eq('is_active', true).order('full_name')
      : { data: [] as Person[], error: null },
  ]);
  if (more.error) throw more.error;
  if (people.error) throw people.error;

  const { deadlines, assets, expenses, case_assignments: assigned } = more.data;
  const unassigned = people.data.filter((p) => !assigned.some((a) => a.user_id === p.id));
  const today = todayInNewYork();
  const steps = nextSteps(caseData, { deadlines, assigned: assigned.length, assets: assets.length, expenses: expenses.length }, today);
  const todo = steps.filter((s) => !s.done);
  const done = steps.filter((s) => s.done);
  const grounds: Record<string, string> = {
    ...(caseData.grounds in GROUNDS ? {} : { [caseData.grounds]: caseData.grounds || 'Not chosen' }), ...GROUNDS,
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
      <div className="lg:col-span-2 space-y-8 min-w-0">
        {!caseData.parties.length && (
          <p className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-900/20 p-4 text-sm text-amber-900 dark:text-amber-300">
            <strong>This case has no client or spouse on file.</strong> It was probably saved by an early version of the app.
            If it&apos;s real, open it again as a <Link href="/admin/newCaseSheet" className="underline">new case</Link> so that both people get a conflict check.
          </p>
        )}

        <Section title="What's next" aside={<span className="text-sm text-slate-500 dark:text-slate-400">{done.length} of {steps.length} done</span>}>
          {caseData.status === 'closed' ? <Empty>This case is closed.</Empty> : !todo.length ? <Empty>Everything on this list is done.</Empty> : (
            <ol className="space-y-4">
              {todo.map((s, i) => (
                <li key={s.label} className="flex gap-3">
                  <Circle aria-hidden className={cn('mt-0.5 h-4 w-4 shrink-0', i ? 'text-slate-300 dark:text-slate-600' : 'text-blue-600')} />
                  <div className="min-w-0 text-sm">
                    {s.tab
                      ? <Link href={`/admin/cases/${id}/${s.tab}`} className="font-medium text-blue-600 dark:text-blue-400 hover:underline">{s.label}</Link>
                      : <span className="font-medium">{s.label}</span>}
                    {s.due && <span className={cn('ml-2 whitespace-nowrap', s.due <= today ? 'font-medium text-red-600 dark:text-red-400' : 'text-amber-700 dark:text-amber-400')}>{dueText(s.due, today)}</span>}
                    {s.detail && <p className="text-slate-500 dark:text-slate-400">{s.detail}</p>}
                  </div>
                </li>
              ))}
            </ol>
          )}
          {done.length > 0 && (
            <details className="text-sm text-slate-500 dark:text-slate-400">
              <summary className="cursor-pointer">Show what&apos;s done</summary>
              <ul className="mt-3 space-y-2">
                {done.map((s) => <li key={s.label} className="flex gap-3"><CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{s.label}</li>)}
              </ul>
            </details>
          )}
        </Section>

        <Section title="Case details" aside={<span className="text-sm text-slate-500 dark:text-slate-400">Opened {formatTimestamp(caseData.created_at)}</span>}>
          <SaveForm action={saveDetails.bind(null, id)}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SelectField label="Status" name="status" defaultValue={caseData.status} options={STATUSES} />
              <TextField label="Case number" name="case_number" defaultValue={caseData.case_number} required />
              <SelectField label="Grounds for divorce (NY DRL §170)" name="grounds" defaultValue={caseData.grounds} options={grounds} />
              <TextField label="Court index number" name="court_index_number" defaultValue={caseData.court_index_number} placeholder="Not assigned" />
              <TextField label="Date filed" name="date_filed" type="date" defaultValue={caseData.date_filed} />
              <TextField label="Date defendant was served" name="date_served" type="date" defaultValue={caseData.date_served}
                hint="If they weren't handed the papers, use the day service was legally complete." />
              <SelectField label="How they were served" name="service_method" defaultValue={caseData.service_method ?? 'in_state'} options={SERVICE_METHODS}
                hint="20 days to respond if handed over in New York, otherwise 30." />
            </div>
          </SaveForm>
        </Section>
      </div>

      <div className="space-y-8 min-w-0">
        <Section title="Deadlines">
          {!deadlines.length && <Empty>No deadlines yet. Filing and service dates add theirs automatically.</Empty>}
          <ul className="space-y-4">
            {[...deadlines].sort((a, b) => Number(!!a.completed) - Number(!!b.completed)).map((d) => (
              <li key={d.id} className="text-sm">
                <p className={d.completed ? 'text-slate-500 line-through' : 'font-medium'}>{d.title}</p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className={!d.completed && d.due_date <= today ? 'font-medium text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}>
                    {d.completed ? `Was due ${formatDay(d.due_date)}` : dueText(d.due_date, today)}
                  </span>
                  <ActionButton action={updateDeadlineStatus.bind(null, id, d.id, !d.completed)} label={`${d.completed ? 'Reopen' : 'Mark complete'}: ${d.title}`}
                    className="font-medium text-blue-600 dark:text-blue-400 hover:underline">{d.completed ? 'Reopen' : 'Mark complete'}</ActionButton>
                  {d.kind === 'general' && (
                    <ActionButton action={deleteDeadline.bind(null, id, d.id)} confirmMessage={`Delete the deadline "${d.title}"?`} label={`Delete deadline: ${d.title}`}
                      className="text-slate-400 hover:text-red-600"><X className="h-4 w-4" /></ActionButton>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <AddPanel title="Add a deadline">
            <SaveForm action={addDeadline.bind(null, id)} button="Add deadline" saved="Deadline added.">
              <TextField label="What's due" name="title" required />
              <TextField label="Due date" name="due_date" type="date" required />
            </SaveForm>
          </AddPanel>
        </Section>

        <Section title="Assigned staff">
          {!assigned.length && <Empty>Nobody is assigned. Only admins can see this case.</Empty>}
          <ul className="space-y-2 text-sm">
            {assigned.map((a) => (
              <li key={a.user_id} className="flex justify-between gap-4">
                <span>{a.profiles?.full_name || a.profiles?.email || 'Former staff member'}</span>
                {isAdmin && (
                  <ActionButton action={unassignStaff.bind(null, id, a.user_id)} className="text-red-600 dark:text-red-400 hover:underline">Remove</ActionButton>
                )}
              </li>
            ))}
          </ul>
          {isAdmin && unassigned.length > 0 && (
            <form action={assignStaff.bind(null, id)} className="flex gap-2">
              <select name="assign_user_id" aria-label="Staff member to assign" className="min-w-0 flex-1 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg px-3 py-2 text-sm">
                {unassigned.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}
              </select>
              <SubmitButton loadingText="Assigning..." className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700">Assign</SubmitButton>
            </form>
          )}
        </Section>

        {isAdmin && (
          <ActionButton action={deleteCase.bind(null, id)} loadingText="Deleting case..."
            confirmMessage="Delete this entire case, including its documents and notes? This can't be undone."
            className="text-sm font-medium text-red-600 dark:text-red-400 hover:underline">
            Delete this case
          </ActionButton>
        )}
      </div>
    </div>
  );
}
