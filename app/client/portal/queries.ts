import { createClient } from "@/lib/supabase/server";
import { isNotFound } from "@/lib/supabase/errors";

/** The database returns only this client's own cases, and only notes and documents shared with them. */
export async function getClientCases() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cases")
    .select("id, case_number, status, grounds, notes (id), documents (id), deadlines (title, due_date, completed)")
    .order("created_at", { ascending: false })
    .order("due_date", { referencedTable: "deadlines" });
  if (error) throw error;
  return data;
}

export async function getClientCase(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cases")
    .select(`id, case_number, status, grounds, date_filed,
      deadlines (id, title, due_date, completed),
      documents (id, file_name, file_path, category, created_at),
      notes (id, content, created_at)`)
    .eq("id", id)
    .order("due_date", { referencedTable: "deadlines" })
    .order("created_at", { referencedTable: "documents", ascending: false })
    .order("created_at", { referencedTable: "notes", ascending: false })
    .single();
  if (isNotFound(error)) return null;
  if (error) throw error;
  return data;
}
