'use server';

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { nameOf, readIntake, type Intake, type NewCase } from "@/lib/intake";
import { createClient } from "@/lib/supabase/server";

/** Everything but the count is null when the match is in a case this user can't open. */
export type ConflictMatch = {
  full_name: string | null;
  party_role: string | null;
  was_client: boolean | null;
  case_id: string | null;
  case_number: string | null;
};

/** Throws if the check couldn't run, so a failure never looks like "no conflict". */
export async function checkConflicts(name: string): Promise<ConflictMatch[]> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('check_for_conflict', { search_name: name });
  if (error) throw new Error('Conflict check failed.');
  return data;
}

/** False if it couldn't be saved. The database limits who can write which drafts. */
export async function saveDraft(id: string, intake: Intake): Promise<boolean> {
  await requireStaff();
  const supabase = await createClient();
  const data = readIntake(intake);
  const row = { data, client_name: nameOf(data.client) };
  const updated = await supabase.from('intake_drafts').update(row).eq('id', id).select('id');
  const error = updated.error
    ?? (updated.data?.length ? null : (await supabase.from('intake_drafts').insert({ id, ...row })).error);
  if (error) console.error('Save draft failed:', error.code);
  return !error;
}

export async function discardDraft(id: string) {
  await requireStaff();
  const supabase = await createClient();
  const { error } = await supabase.from('intake_drafts').delete().eq('id', id);
  if (error) throw new Error(`Couldn't discard the draft: ${error.message}`);
  revalidatePath('/admin/dashboard');
}

/** Saves the whole case and closes its draft together, or changes nothing. */
export async function createCase(input: NewCase & { conflict_reviewed: boolean; draft_id: string }): Promise<
  { ok: true; id: string; caseNumber: string } | { ok: false; message: string }
> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_case', { p: input }).single<{ id: string; case_number: string }>();
  if (!error) return { ok: true, id: data.id, caseNumber: data.case_number };

  if (error.message.includes('CONFLICT_REVIEW_REQUIRED')) {
    return { ok: false, message: 'There is a possible conflict. An attorney must review it before this case is opened.' };
  }
  if (error.message.includes('CONFLICT_NEEDS_ATTORNEY')) {
    return { ok: false, message: 'There is a possible conflict, so an attorney or admin has to open this case.' };
  }
  console.error('Create case failed:', error.code);
  return { ok: false, message: "The case couldn't be saved. Nothing was created, so it's safe to try again." };
}
