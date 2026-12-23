'use server';

import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Everything but the count is null when the match is in a case this user can't open. */
export type ConflictMatch = {
  full_name: string | null;
  party_role: string | null;
  was_client: boolean | null;
  case_id: string | null;
  case_number: string | null;
};

type PartyInput = {
  first_name: string; last_name: string; email: string; phone: string;
  address_line_1: string; address_line_2: string; city: string; state: string; zip_code: string;
};

export type NewCase = {
  grounds: string;
  date_filed: string;
  conflict_reviewed: boolean;
  maintenance_guideline: number | null;
  child_support_guideline: number | null;
  custodial_income: number;
  non_custodial_income: number;
  children_count: number;
  client: PartyInput;
  spouse: PartyInput;
  assets: { asset_type: string; description: string; estimated_value: number }[];
};

/** Throws if the check couldn't run, so a failure never looks like "no conflict". */
export async function checkConflicts(name: string): Promise<ConflictMatch[]> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('check_for_conflict', { search_name: name });
  if (error) throw new Error('Conflict check failed.');
  return data;
}

/** Saves the case, both parties, assets and first assignment together, or nothing. */
export async function createCase(input: NewCase): Promise<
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
