import type { Metadata } from 'next';
import { Trash2 } from 'lucide-react';
import { MoneyField, SelectField, TextField } from '@/components/fields';
import { figuresOf, fullName, sidesOf } from '@/lib/case';
import { ASSET_TYPES, toCents, type Support } from '@/lib/intake';
import ActionButton from '../action-button';
import { getCase, type CaseProps } from '../data';
import {
  addAsset, addExpense, applyEstimates, deleteAsset, deleteExpense, saveAssets, saveExpenses, saveSupport,
} from '../form/actions';
import { SaveForm } from '../save-form';
import { AddPanel, Empty, Section } from '../section';

export const metadata: Metadata = { title: 'Finances' };

const EXPENSES = ['Housing', 'Utilities', 'Food', 'Clothing', 'Medical', 'Insurance', 'Other'];
/** The list, plus whatever was saved if it isn't on it. */
const expenseOptions = (saved?: string) =>
  Object.fromEntries([...new Set([...(saved ? [saved] : []), ...EXPENSES])].map((c) => [c, c]));
const money = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
const ROW = 'grid grid-cols-2 sm:grid-cols-[11rem_1fr_9rem_auto] items-end gap-3';
const REMOVE = 'flex h-9 w-9 items-center justify-center text-slate-400 hover:text-red-600';

type Asset = { id: string; asset_type: string; description: string | null; estimated_value: number | null };
type Expense = { id: string; category: string; description: string; amount: number };
const total = (amounts: (number | null)[]) => money(amounts.reduce<number>((sum, n) => sum + Number(n ?? 0), 0));

export default async function CaseFinances({ params }: CaseProps) {
  const { id } = await params;
  const { caseData, supabase } = await getCase(id);
  const { data, error } = await supabase.from('cases')
    .select('assets (id, asset_type, description, estimated_value), expenses (id, category, description, amount)').eq('id', id)
    .order('id', { referencedTable: 'assets' }).order('created_at', { referencedTable: 'expenses' })
    .single<{ assets: Asset[]; expenses: Expense[] }>();
  if (error) throw error;

  const { client, spouse } = sidesOf(caseData.parties);
  const { income, estimates } = figuresOf(caseData);
  const same = estimates
    && Number(caseData.maintenance_guideline ?? 0) === toCents(estimates.maintenance.annual)
    && Number(caseData.child_support_guideline ?? 0) === (toCents(estimates.childSupport?.annual) ?? 0);
  const describe = (title: string, s: Support) =>
    `${title}: ${s.annual > 0 ? `${money(s.annual)} a year, paid by ${fullName(s.from === 'client' ? client : spouse)}.` : 'nothing due.'} ${s.note ?? ''}`;

  return (
    <div className="space-y-8">
      <Section title="Income and support">
        <SaveForm action={saveSupport.bind(null, id)}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {client && <MoneyField label="Client's annual income" name="client_income" defaultValue={income.client} hint={fullName(client)} />}
            {spouse && <MoneyField label="Spouse's annual income" name="spouse_income" defaultValue={income.spouse} hint={fullName(spouse)} />}
            <MoneyField label="Maintenance (a year)" name="maintenance_guideline" defaultValue={caseData.maintenance_guideline} />
            <MoneyField label="Child support (a year)" name="child_support_guideline" defaultValue={caseData.child_support_guideline} />
          </div>
        </SaveForm>
        <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-4 text-sm space-y-1">
          <p className="font-semibold">Guideline estimate from the saved incomes and children</p>
          {!estimates ? <Empty>Save both incomes{caseData.children.length > 0 && ', and who the children live with on the People tab,'} to see it.</Empty> : (
            <>
              <p>{describe('Maintenance', estimates.maintenance)}</p>
              {estimates.childSupport && <p>{describe('Child support', estimates.childSupport)}</p>}
              {same ? <p className="text-emerald-700 dark:text-emerald-400">The case uses these figures.</p> : (
                <ActionButton action={applyEstimates.bind(null, id)} loadingText="Updating..." className="font-medium text-blue-600 dark:text-blue-400 hover:underline">Use these figures</ActionButton>
              )}
            </>
          )}
        </div>
      </Section>

      <Section title="Marital assets" aside={data.assets.length > 0 && <span className="text-sm font-medium">Total {total(data.assets.map((a) => a.estimated_value))}</span>}>
        {data.assets.length ? (
          <SaveForm action={saveAssets.bind(null, id)}>
            {data.assets.map((a) => (
              <fieldset key={a.id} className={ROW}>
                <legend className="sr-only">{a.description || 'Asset'}</legend>
                <SelectField label="Type" name={`assets[${a.id}][asset_type]`} defaultValue={a.asset_type} options={ASSET_TYPES} />
                <TextField label="Description" name={`assets[${a.id}][description]`} defaultValue={a.description} />
                <MoneyField label="Estimated value" name={`assets[${a.id}][estimated_value]`} defaultValue={a.estimated_value} />
                <ActionButton action={deleteAsset.bind(null, id, a.id)} confirmMessage={`Delete the asset "${a.description || ASSET_TYPES[a.asset_type]}"?`}
                  label={`Delete asset ${a.description ?? ''}`} className={REMOVE}><Trash2 className="h-4 w-4" /></ActionButton>
              </fieldset>
            ))}
          </SaveForm>
        ) : <Empty>No assets yet.</Empty>}
        <AddPanel title="Add an asset">
          <SaveForm action={addAsset.bind(null, id)} button="Add asset" saved="Asset added.">
            <div className={ROW}>
              <SelectField label="Type" name="asset_type" defaultValue="real_estate" options={ASSET_TYPES} />
              <TextField label="Description" name="description" required />
              <MoneyField label="Estimated value" name="estimated_value" />
            </div>
          </SaveForm>
        </AddPanel>
      </Section>

      <Section title="Monthly expenses" aside={data.expenses.length > 0 && <span className="text-sm font-medium">Total {total(data.expenses.map((e) => e.amount))} a month</span>}>
        {data.expenses.length ? (
          <SaveForm action={saveExpenses.bind(null, id)}>
            {data.expenses.map((e) => (
              <fieldset key={e.id} className={ROW}>
                <legend className="sr-only">{e.description}</legend>
                <SelectField label="Category" name={`expenses[${e.id}][category]`} defaultValue={e.category} options={expenseOptions(e.category)} />
                <TextField label="Description" name={`expenses[${e.id}][description]`} defaultValue={e.description} />
                <MoneyField label="Amount" name={`expenses[${e.id}][amount]`} defaultValue={e.amount} />
                <ActionButton action={deleteExpense.bind(null, id, e.id)} confirmMessage={`Delete the expense "${e.description}"?`}
                  label={`Delete expense ${e.description}`} className={REMOVE}><Trash2 className="h-4 w-4" /></ActionButton>
              </fieldset>
            ))}
          </SaveForm>
        ) : <Empty>No expenses yet.</Empty>}
        <AddPanel title="Add an expense">
          <SaveForm action={addExpense.bind(null, id)} button="Add expense" saved="Expense added.">
            <div className={ROW}>
              <SelectField label="Category" name="category" defaultValue="Housing" options={expenseOptions()} />
              <TextField label="Description" name="description" required />
              <MoneyField label="Amount" name="amount" />
            </div>
          </SaveForm>
        </AddPanel>
      </Section>
    </div>
  );
}
