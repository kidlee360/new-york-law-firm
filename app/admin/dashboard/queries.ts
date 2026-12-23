import { createClient } from "@/lib/supabase/server";

export const PAGE_SIZE = 10;

export type CaseRow = {
  id: string;
  case_number: string | null;
  status: string;
  grounds: string;
  client_name: string | null;
  next_deadline_title: string | null;
  next_deadline_date: string | null;
  total_count: number;
};

/** One page of the cases this user may see, plus totals across all of them. */
export async function getDashboard(search = "", status = "", page = 0) {
  const supabase = await createClient();
  const [cases, stats] = await Promise.all([
    supabase.rpc("search_cases", {
      p_search: search, p_status: status, p_from: page * PAGE_SIZE, p_size: PAGE_SIZE,
    }),
    supabase.rpc("dashboard_stats").single(),
  ]);
  if (cases.error) throw cases.error;
  if (stats.error) throw stats.error;
  return {
    cases: cases.data as CaseRow[],
    stats: stats.data as { active: number; pending_service: number; urgent_deadlines: number; in_discovery: number },
  };
}
