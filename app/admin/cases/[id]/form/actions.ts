'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireAdmin, requireStaff } from '@/lib/auth'
import { figuresOf } from '@/lib/case'
import { todayInNewYork } from '@/lib/dates'
import { isRealDay, toAmount, toCents } from '@/lib/intake'
import { canInvite, explain, sendInvitation, sendPasswordLink, type InviteResult } from '@/lib/invitations'
import { notifyClient } from '@/lib/notify-client'
import { createClient } from '@/lib/supabase/server'
import { getCase } from '../data'

// Every action checks for staff here. Which cases they may touch is enforced by the
// database, which returns no rows for a case that isn't assigned to them.
async function staffClient() {
  const user = await requireStaff();
  return { user, supabase: await createClient() };
}

/** What the user should know. A failure nobody planned for is thrown instead. */
export type Result = { error?: string; warning?: string; notice?: string };

const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim();
const visibility = (shared: boolean) => (shared ? 'shared' : 'internal');
const NOT_A_NUMBER = 'Enter amounts as numbers, such as 85,000.';
const refresh = (caseId: string) => revalidatePath(`/admin/cases/${caseId}`, 'layout');

/** Fails loudly if the database refused the change, instead of appearing to work. */
function check(result: { data: unknown[] | null; error: { message: string } | null }, what: string) {
  if (result.error) throw new Error(`Couldn't ${what}: ${result.error.message}`);
  if (!result.data?.length) throw new Error(`Couldn't ${what}: you may no longer have access to it.`);
}

/** Collects fields named like assets[<id>][description] into one entry per row. */
function rowsFrom(form: FormData, group: string, allowed: string[]) {
  const rows = new Map<string, Record<string, string>>();
  for (const [key, value] of form.entries()) {
    const match = key.match(/^(\w+)\[([^\]]+)\]\[([^\]]+)\]$/);
    if (!match || match[1] !== group || !allowed.includes(match[3])) continue;
    rows.set(match[2], { ...rows.get(match[2]), [match[3]]: String(value) });
  }
  return [...rows];
}

export async function saveDetails(id: string, form: FormData): Promise<Result | void> {
  const { supabase } = await staffClient();
  const [filed, served] = [text(form, 'date_filed'), text(form, 'date_served')];
  if (filed && served && served < filed) return { error: "The defendant can't have been served before the filing date." };
  check(await supabase.from('cases').update({
    status: text(form, 'status'),
    case_number: text(form, 'case_number'),
    grounds: text(form, 'grounds'),
    court_index_number: text(form, 'court_index_number') || null,
    date_filed: filed || null,
    date_served: served || null,
    service_method: served ? text(form, 'service_method') || null : null,
  }).eq('id', id).select('id'), 'save the case');
  refresh(id);
}

export async function savePerson(caseId: string, partyId: string, form: FormData): Promise<Result | void> {
  const { supabase } = await staffClient();
  const fields = ['first_name', 'last_name', 'email', 'phone', 'address_line_1', 'address_line_2', 'city', 'state', 'zip_code'];
  const row = Object.fromEntries(fields.map((f) => [f, text(form, f) || null]));
  if (!row.first_name || !row.last_name) return { error: 'Enter a first and last name.' };
  row.email = row.email?.toLowerCase() ?? null;

  const { data: before, error } = await supabase.from('parties').select('first_name, last_name, role')
    .eq('id', partyId).eq('case_id', caseId).single();
  if (error) throw new Error(`Couldn't find that person: ${error.message}`);
  check(await supabase.from('parties').update(row).eq('id', partyId).eq('case_id', caseId).select('id'), 'save that person');

  const role = text(form, 'client_role');
  if (role && role !== before.role) {
    const { error: roleError } = await supabase.rpc('set_client_role', { p_case: caseId, p_role: role });
    if (roleError) throw new Error(`Couldn't change the client's side: ${roleError.message}`);
  }
  refresh(caseId);

  // A new name hasn't been through the conflict check that every case starts with.
  if (row.first_name === before.first_name && row.last_name === before.last_name) return;
  const name = `${row.first_name} ${row.last_name}`;
  const { data: matches, error: checkError } = await supabase.rpc('check_for_conflict', { search_name: name });
  if (checkError) return { warning: `The conflict check for ${name} didn't run. Don't treat this as "no conflict".` };
  const others = (matches as { case_id: string | null; case_number: string | null }[]).filter((m) => m.case_id !== caseId);
  if (others.length) {
    const where = others.map((m) => m.case_number ?? "a case you aren't assigned to").join(', ');
    return { warning: `Possible conflict of interest: ${name} also appears in ${where}. Ask an attorney to review it.` };
  }
}

export async function saveChildren(caseId: string, form: FormData): Promise<Result | void> {
  const { supabase } = await staffClient();
  const rows = rowsFrom(form, 'children', ['full_name', 'dob', 'child_support_subject']);
  for (const [, row] of rows) {
    const problem = childProblem(row.full_name, row.dob);
    if (problem) return { error: problem };
  }
  for (const [childId, row] of rows) {
    check(await supabase.from('children').update({
      full_name: row.full_name.trim(),
      dob: row.dob,
      child_support_subject: row.child_support_subject === 'on',
      current_custody_status: text(form, 'live_with') || null,
    }).eq('id', childId).eq('case_id', caseId).select('id'), 'save a child');
  }
  refresh(caseId);
}

export async function addChild(caseId: string, form: FormData): Promise<Result | void> {
  const { supabase } = await staffClient();
  const [full_name, dob] = [text(form, 'full_name'), text(form, 'dob')];
  const problem = childProblem(full_name, dob);
  if (problem) return { error: problem };
  // Children on a case are recorded as living together, so a new one joins the others.
  const { data, error } = await supabase.from('children').select('current_custody_status').eq('case_id', caseId).limit(1);
  if (error) throw new Error(`Couldn't add the child: ${error.message}`);
  check(await supabase.from('children').insert({
    case_id: caseId, full_name, dob, child_support_subject: true, current_custody_status: data[0]?.current_custody_status ?? null,
  }).select('id'), 'add the child');
  refresh(caseId);
}

function childProblem(name = '', dob = '') {
  if (!name.trim()) return 'Enter the name of each child.';
  if (!isRealDay(dob)) return `Enter a date of birth for ${name}.`;
  if (dob > todayInNewYork()) return `The date of birth for ${name} is in the future.`;
}

export async function deleteChild(caseId: string, childId: string) {
  const { supabase } = await staffClient();
  check(await supabase.from('children').delete().eq('id', childId).eq('case_id', caseId).select('id'), 'remove the child');
  refresh(caseId);
}

export async function saveSupport(caseId: string, form: FormData): Promise<Result | void> {
  const { supabase } = await staffClient();
  const [client, spouse, maintenance, childSupport] = ['client_income', 'spouse_income', 'maintenance_guideline', 'child_support_guideline']
    .map((name) => toAmount(text(form, name)));
  if ([client, spouse, maintenance, childSupport].some(Number.isNaN)) return { error: NOT_A_NUMBER };
  for (const [isClient, annual_income, name] of [[true, client, 'client_income'], [false, spouse, 'spouse_income']] as const) {
    if (!form.has(name)) continue; // nobody on file
    check(await supabase.from('parties').update({ annual_income }).eq('case_id', caseId).eq('is_client', isClient).select('id'), 'save an income');
  }
  check(await supabase.from('cases').update({ maintenance_guideline: maintenance, child_support_guideline: childSupport })
    .eq('id', caseId).select('id'), 'save the support figures');
  refresh(caseId);
}

/** Copies the estimates onto the case, worked out again from what is saved. */
export async function applyEstimates(caseId: string): Promise<Result | void> {
  const { caseData, supabase } = await getCase(caseId);
  const { estimates } = figuresOf(caseData);
  if (!estimates) return { error: 'Save both incomes first.' };
  check(await supabase.from('cases').update({
    maintenance_guideline: toCents(estimates.maintenance.annual),
    child_support_guideline: toCents(estimates.childSupport?.annual) ?? 0,
  }).eq('id', caseId).select('id'), 'save the support figures');
  refresh(caseId);
}

export async function saveAssets(caseId: string, form: FormData): Promise<Result | void> {
  const { supabase } = await staffClient();
  const rows = rowsFrom(form, 'assets', ['asset_type', 'description', 'estimated_value'])
    .map(([id, row]) => ({ id, row: { ...row, estimated_value: toAmount(row.estimated_value ?? '') ?? 0 } }));
  if (rows.some(({ row }) => Number.isNaN(row.estimated_value))) return { error: NOT_A_NUMBER };
  for (const { id, row } of rows) {
    check(await supabase.from('assets').update(row).eq('id', id).eq('case_id', caseId).select('id'), 'save an asset');
  }
  refresh(caseId);
}

export async function saveExpenses(caseId: string, form: FormData): Promise<Result | void> {
  const { supabase } = await staffClient();
  const rows = rowsFrom(form, 'expenses', ['category', 'description', 'amount'])
    .map(([id, row]) => ({ id, row: { ...row, amount: toAmount(row.amount ?? '') ?? 0 } }));
  if (rows.some(({ row }) => Number.isNaN(row.amount))) return { error: NOT_A_NUMBER };
  for (const { id, row } of rows) {
    check(await supabase.from('expenses').update(row).eq('id', id).eq('case_id', caseId).select('id'), 'save an expense');
  }
  refresh(caseId);
}

export async function deleteCase(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  // Files aren't removed along with the database rows, so remove them first.
  const { data: documents, error } = await supabase.from('documents').select('file_path').eq('case_id', id);
  if (error) throw new Error(`Couldn't delete the case: ${error.message}`);
  if (documents.length) {
    const { error: filesError } = await supabase.storage.from('case-files').remove(documents.map((d) => d.file_path));
    if (filesError) throw new Error(`Couldn't delete the case files: ${filesError.message}`);
  }
  check(await supabase.from('cases').delete().eq('id', id).select('id'), 'delete the case');
  redirect('/admin/dashboard');
}

export async function updateDeadlineStatus(caseId: string, deadlineId: string, completed: boolean) {
  const { supabase } = await staffClient();
  check(await supabase.from('deadlines').update({ completed })
    .eq('id', deadlineId).eq('case_id', caseId).select('id'), 'update the deadline');
  refresh(caseId);
}

export async function addDeadline(caseId: string, form: FormData): Promise<Result | void> {
  const { supabase } = await staffClient();
  const [title, due_date] = [text(form, 'title'), text(form, 'due_date')];
  if (!title || !isRealDay(due_date)) return { error: "Enter what's due and a date." };
  check(await supabase.from('deadlines').insert({ case_id: caseId, title, due_date, completed: false, kind: 'general' }).select('id'), 'add the deadline');
  refresh(caseId);
}

/** Only ones added by hand. The rest follow from the case's dates. */
export async function deleteDeadline(caseId: string, deadlineId: string) {
  const { supabase } = await staffClient();
  check(await supabase.from('deadlines').delete().eq('id', deadlineId).eq('case_id', caseId).eq('kind', 'general').select('id'), 'delete the deadline');
  refresh(caseId);
}

export async function addAsset(caseId: string, form: FormData): Promise<Result | void> {
  const { supabase } = await staffClient();
  const estimated_value = toAmount(text(form, 'estimated_value')) ?? 0;
  if (Number.isNaN(estimated_value)) return { error: NOT_A_NUMBER };
  check(await supabase.from('assets').insert({
    case_id: caseId,
    asset_type: text(form, 'asset_type'),
    description: text(form, 'description'),
    estimated_value,
  }).select('id'), 'add the asset');
  refresh(caseId);
}

export async function deleteAsset(caseId: string, assetId: string) {
  const { supabase } = await staffClient();
  check(await supabase.from('assets').delete().eq('id', assetId).eq('case_id', caseId).select('id'), 'delete the asset');
  refresh(caseId);
}

export async function addExpense(caseId: string, form: FormData): Promise<Result | void> {
  const { supabase } = await staffClient();
  const amount = toAmount(text(form, 'amount')) ?? 0;
  if (Number.isNaN(amount)) return { error: NOT_A_NUMBER };
  check(await supabase.from('expenses').insert({
    case_id: caseId,
    category: text(form, 'category'),
    description: text(form, 'description'),
    amount,
  }).select('id'), 'add the expense');
  refresh(caseId);
}

export async function deleteExpense(caseId: string, expenseId: string) {
  const { supabase } = await staffClient();
  check(await supabase.from('expenses').delete().eq('id', expenseId).eq('case_id', caseId).select('id'), 'delete the expense');
  refresh(caseId);
}

export async function addNote(caseId: string, form: FormData): Promise<Result | void> {
  const { supabase, user } = await staffClient();
  const content = text(form, 'note_content');
  if (!content) return;
  check(await supabase.from('notes').insert({
    case_id: caseId, content, user_id: user.id, visibility: visibility(form.get('note_shared') === 'on'),
  }).select('id'), 'post the note');
  refresh(caseId);
  if (form.get('note_shared') === 'on') return notifyClient(supabase, caseId);
}

export async function setShared(caseId: string, table: 'notes' | 'documents', id: string, shared: boolean): Promise<Result | void> {
  const { supabase } = await staffClient();
  if (table !== 'notes' && table !== 'documents') throw new Error('Unknown item.');
  check(await supabase.from(table).update({ visibility: visibility(shared) })
    .eq('id', id).eq('case_id', caseId).select('id'), 'change sharing');
  refresh(caseId);
  if (shared) return notifyClient(supabase, caseId);
}

/** Records a file the browser has just uploaded straight to storage. */
export async function recordDocument(caseId: string, file: {
  path: string; name: string; size: number; type: string; category: string;
}) {
  const { supabase, user } = await staffClient();
  check(await supabase.from('documents').insert({
    case_id: caseId,
    file_path: file.path,
    file_name: file.name,
    file_size: file.size,
    content_type: file.type,
    category: file.category || 'Discovery',
    uploaded_by: user.id,
  }).select('id'), 'save the document');
  refresh(caseId);
}

export async function deleteDocument(caseId: string, documentId: string) {
  const { supabase } = await staffClient();
  const { data, error } = await supabase.from('documents').select('file_path')
    .eq('id', documentId).eq('case_id', caseId).single();
  if (error) throw new Error("Couldn't find that document.");
  const { error: storageError } = await supabase.storage.from('case-files').remove([data.file_path]);
  if (storageError) throw new Error(`Couldn't delete the file: ${storageError.message}`);
  check(await supabase.from('documents').delete().eq('id', documentId).select('id'), 'delete the document');
  refresh(caseId);
}

export async function assignStaff(caseId: string, form: FormData) {
  const admin = await requireAdmin();
  const userId = text(form, 'assign_user_id');
  if (!userId) return;
  const supabase = await createClient();
  check(await supabase.from('case_assignments').insert({
    case_id: caseId, user_id: userId, assigned_by: admin.id,
  }).select('user_id'), 'assign that person');
  refresh(caseId);
}

export async function unassignStaff(caseId: string, userId: string) {
  await requireAdmin();
  const supabase = await createClient();
  check(await supabase.from('case_assignments').delete()
    .eq('case_id', caseId).eq('user_id', userId).select('user_id'), 'remove that person');
  refresh(caseId);
}

export async function inviteClient(caseId: string, partyId: string, _: InviteResult | null, form: FormData): Promise<InviteResult> {
  const { supabase } = await staffClient();
  const email = text(form, 'client_email').toLowerCase();
  if (!email) return { ok: false, message: explain('EMAIL_REQUIRED') };

  const { data: party, error: partyError } = await supabase.from('parties').update({ email })
    .eq('id', partyId).eq('case_id', caseId).select('first_name, last_name').single();
  if (partyError) return { ok: false, message: "Couldn't save the client's email address." };

  if (!canInvite()) return { ok: false, message: "Invitations aren't set up yet: SUPABASE_SECRET_KEY is missing on the server." };
  const { data: outcome, error } = await supabase.rpc('invite_client', { p_party: partyId });
  if (error) return { ok: false, message: explain(error.message) };

  const result: InviteResult = outcome === 'linked'
    ? { ok: true, message: 'This client already has an account, so the case now appears in their portal.' }
    : await sendInvitation(email, `${party.first_name} ${party.last_name}`);
  refresh(caseId);
  return result;
}

export async function newClientLink(caseId: string, partyId: string): Promise<InviteResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from('parties').select('user_id')
    .eq('id', partyId).eq('case_id', caseId).eq('is_client', true).maybeSingle();
  if (error || !data?.user_id) return { ok: false, message: "This client doesn't have an account yet." };
  return sendPasswordLink(data.user_id);
}
