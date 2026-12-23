'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireAdmin, requireStaff } from '@/lib/auth'
import { canInvite, explain, sendInvitation, type InviteResult } from '@/lib/invitations'
import { createClient } from '@/lib/supabase/server'

// Every action checks for staff here. Which cases they may touch is enforced by the
// database, which returns no rows for a case that isn't assigned to them.
async function staffClient() {
  const user = await requireStaff();
  return { user, supabase: await createClient() };
}

const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim();
const amount = (value: unknown) => parseFloat(String(value)) || 0;
const visibility = (shared: boolean) => (shared ? 'shared' : 'internal');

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

export async function updateCase(id: string, form: FormData) {
  const { supabase } = await staffClient();

  check(await supabase.from('cases').update({
    status: text(form, 'status'),
    case_number: text(form, 'case_number'),
    grounds: text(form, 'grounds'),
    date_filed: text(form, 'date_filed') || null,
    court_index_number: text(form, 'court_index_number') || null,
    maintenance_guideline: amount(form.get('maintenance_guideline')),
    child_support_guideline: amount(form.get('child_support_guideline')),
  }).eq('id', id).select('id'), 'save the case');

  for (const [assetId, row] of rowsFrom(form, 'assets', ['asset_type', 'description', 'estimated_value'])) {
    check(await supabase.from('assets')
      .update({ ...row, estimated_value: amount(row.estimated_value) })
      .eq('id', assetId).eq('case_id', id).select('id'), 'save an asset');
  }
  for (const [expenseId, row] of rowsFrom(form, 'expenses', ['category', 'description', 'amount'])) {
    check(await supabase.from('expenses')
      .update({ ...row, amount: amount(row.amount) })
      .eq('id', expenseId).eq('case_id', id).select('id'), 'save an expense');
  }
  revalidatePath(`/admin/cases/${id}`);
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
  revalidatePath(`/admin/cases/${caseId}`);
}

export async function addAsset(caseId: string, form: FormData) {
  const { supabase } = await staffClient();
  check(await supabase.from('assets').insert({
    case_id: caseId,
    asset_type: text(form, 'new_asset_type'),
    description: text(form, 'new_description'),
    estimated_value: amount(form.get('new_value')),
  }).select('id'), 'add the asset');
  revalidatePath(`/admin/cases/${caseId}`);
}

export async function deleteAsset(caseId: string, assetId: string) {
  const { supabase } = await staffClient();
  check(await supabase.from('assets').delete().eq('id', assetId).eq('case_id', caseId).select('id'), 'delete the asset');
  revalidatePath(`/admin/cases/${caseId}`);
}

export async function addExpense(caseId: string, form: FormData) {
  const { supabase } = await staffClient();
  check(await supabase.from('expenses').insert({
    case_id: caseId,
    category: text(form, 'new_exp_category'),
    description: text(form, 'new_exp_description'),
    amount: amount(form.get('new_exp_amount')),
  }).select('id'), 'add the expense');
  revalidatePath(`/admin/cases/${caseId}`);
}

export async function deleteExpense(caseId: string, expenseId: string) {
  const { supabase } = await staffClient();
  check(await supabase.from('expenses').delete().eq('id', expenseId).eq('case_id', caseId).select('id'), 'delete the expense');
  revalidatePath(`/admin/cases/${caseId}`);
}

export async function addNote(caseId: string, form: FormData) {
  const { supabase, user } = await staffClient();
  const content = text(form, 'note_content');
  if (!content) return;
  check(await supabase.from('notes').insert({
    case_id: caseId, content, user_id: user.id, visibility: visibility(form.get('note_shared') === 'on'),
  }).select('id'), 'post the note');
  revalidatePath(`/admin/cases/${caseId}`);
}

export async function setShared(caseId: string, table: 'notes' | 'documents', id: string, shared: boolean) {
  const { supabase } = await staffClient();
  if (table !== 'notes' && table !== 'documents') throw new Error('Unknown item.');
  check(await supabase.from(table).update({ visibility: visibility(shared) })
    .eq('id', id).eq('case_id', caseId).select('id'), 'change sharing');
  revalidatePath(`/admin/cases/${caseId}`);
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
  revalidatePath(`/admin/cases/${caseId}`);
}

export async function deleteDocument(caseId: string, documentId: string) {
  const { supabase } = await staffClient();
  const { data, error } = await supabase.from('documents').select('file_path')
    .eq('id', documentId).eq('case_id', caseId).single();
  if (error) throw new Error("Couldn't find that document.");
  const { error: storageError } = await supabase.storage.from('case-files').remove([data.file_path]);
  if (storageError) throw new Error(`Couldn't delete the file: ${storageError.message}`);
  check(await supabase.from('documents').delete().eq('id', documentId).select('id'), 'delete the document');
  revalidatePath(`/admin/cases/${caseId}`);
}

export async function assignStaff(caseId: string, form: FormData) {
  const admin = await requireAdmin();
  const userId = text(form, 'assign_user_id');
  if (!userId) return;
  const supabase = await createClient();
  check(await supabase.from('case_assignments').insert({
    case_id: caseId, user_id: userId, assigned_by: admin.id,
  }).select('user_id'), 'assign that person');
  revalidatePath(`/admin/cases/${caseId}`);
}

export async function unassignStaff(caseId: string, userId: string) {
  await requireAdmin();
  const supabase = await createClient();
  check(await supabase.from('case_assignments').delete()
    .eq('case_id', caseId).eq('user_id', userId).select('user_id'), 'remove that person');
  revalidatePath(`/admin/cases/${caseId}`);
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
  revalidatePath(`/admin/cases/${caseId}`);
  return result;
}
