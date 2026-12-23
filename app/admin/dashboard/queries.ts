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

export type DraftRow = {
  id: string;
  client_name: string;
  updated_at: string;
  created_by: string | null;
  profiles: { full_name: string | null } | null;
};

/** One page of the cases this user may see, totals across all of them, and unfinished intakes. */
export async function getDashboard(search = "", status = "", page = 0) {
  const supabase = await createClient();
  const [cases, stats, drafts] = await Promise.all([
    supabase.rpc("search_cases", {
      p_search: search, p_status: status, p_from: page * PAGE_SIZE, p_size: PAGE_SIZE,
    }),
    supabase.rpc("dashboard_stats").single(),
    supabase.from("intake_drafts").select("id, client_name, updated_at, created_by, profiles:created_by (full_name)")
      .order("updated_at", { ascending: false }).overrideTypes<DraftRow[], { merge: false }>(),
  ]);
  if (cases.error) throw cases.error;
  if (stats.error) throw stats.error;
  if (drafts.error) throw drafts.error;
  return {
    cases: cases.data as CaseRow[],
    drafts: drafts.data,
    stats: stats.data as { active: number; pending_service: number; urgent_deadlines: number; in_discovery: number },
  };
}
