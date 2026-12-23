import { notFound } from 'next/navigation';
import { cache } from 'react';
import { requireStaff } from '@/lib/auth';
import type { CaseRow } from '@/lib/case';
import { isNotFound } from '@/lib/supabase/errors';
import { createClient } from '@/lib/supabase/server';

export type CaseProps = { params: Promise<{ id: string }> };

/**
 * The case, its people and children. Shared by the header and the tab below it, so it's read
 * once. The database only returns it if the user is an admin or is assigned to it.
 */
export const getCase = cache(async (id: string) => {
  const user = await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.from('cases').select('*, parties (*), children (*)').eq('id', id)
    .order('dob', { referencedTable: 'children' }).order('id', { referencedTable: 'children' })
    .single<CaseRow>();
  if (isNotFound(error)) notFound();
  if (error) throw error;
  return { user, supabase, caseData: data };
});
